#![cfg(target_arch = "wasm32")]

use exif::Reader;
use serde::Serialize;
use std::cmp::Reverse;
use std::collections::HashSet;
use std::io::Cursor;
use wasm_bindgen::prelude::*;

use crate::{
    attribution_core::{
        self, Attribution, AttributionScope, Evidence, EvidenceKind, EvidenceLevel, SignalView,
        DETAIL_C2PA_VALIDATION, DETAIL_PRODUCT_ALIAS,
    },
    audio_spectral_core::{self, SpectralHit},
    c2pa_core::{C2paHit, C2paHitKind},
    id3_metadata_core::{self, Id3Hit, Id3HitKind},
    known_tools,
    metadata_core::{self, ExifHit, XmpHit},
    mp4_metadata_core::{self, CoreConfidence, Mp4HitKind, Mp4MetadataHit},
    png_text_core::{self, PngTextChunk},
    watermark_core::{self, InvisibleWatermarkHit, VisibleWatermarkHit, WatermarkConfidence},
    wav_metadata_core::{self, WavHit},
    web_c2pa,
    web_c2pa_verify::{self, Provenance},
};

const IMAGE_PLATFORMS: &[&str] = &[
    "DALL-E / OpenAI",
    "Midjourney",
    "Stable Diffusion",
    "Adobe Firefly",
    "Imagen / Google AI / Gemini",
    "Flux",
    "Ideogram",
    "Leonardo.ai",
    "NovelAI",
    "Grok",
    "Jimeng / 即梦 / Dreamina",
    "Qwen / 通义万相",
    "Bing Image Creator",
    "Copilot Designer",
    "Microsoft Designer",
    "Canva AI",
    "DreamStudio",
    "NightCafe",
    "Craiyon",
    "DeepAI",
    "Meta AI",
    "Stability AI",
    "ComfyUI",
    "Automatic1111 / A1111",
    "InvokeAI",
    "Fooocus",
    "Seedream",
    "Recraft",
    "MiniMax",
];

const VIDEO_PLATFORMS: &[&str] = &[
    "Sora",
    "Google Veo",
    "Runway",
    "Pika",
    "Kling",
    "Vidu",
    "Luma",
    "Hailuo / 海螺",
    "Pixverse",
    "Genmo",
    "Haiper",
    "Wan",
];

const AUDIO_PLATFORMS: &[&str] = &[
    "Suno",
    "Udio",
    "ElevenLabs",
    "SoundRaw",
    "AIVA",
    "Boomy",
    "Mubert",
];

const SUPPORTED_IMAGE_FORMATS: &[&str] = &[
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/avif",
    "image/heif",
    "image/heic",
    "image/gif",
    "image/bmp",
    "image/tiff",
];

const SUPPORTED_DOCUMENT_FORMATS: &[&str] = &["application/pdf"];

const SUPPORTED_VIDEO_FORMATS: &[&str] = &[
    "video/mp4",
    "video/quicktime",
    "video/x-m4v",
    "video/webm",
    "video/x-msvideo",
];

const SUPPORTED_AUDIO_FORMATS: &[&str] = &[
    "audio/mpeg",
    "audio/wav",
    "audio/x-wav",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
];

/// Matched as whole words, so "taiwan", "sparkling" or "individual" do not hit
/// a short tool name. An "ai" suffix ("KlingAI") is always accepted; other
/// compounds in common use are listed.
const FILENAME_PATTERNS: &[(&str, &str)] = &[
    ("elevenlabs", "elevenlabs"),
    ("suno", "suno"),
    ("udio", "udio"),
    ("soundraw", "soundraw"),
    ("aiva", "aiva"),
    ("mubert", "mubert"),
    ("boomy", "boomy"),
    ("beatoven", "beatoven"),
    ("dall-e", "dall-e"),
    ("dalle", "dall-e"),
    ("midjourney", "midjourney"),
    ("midjourneyv", "midjourney"),
    ("comfyui", "comfyui"),
    ("stability_", "stable diffusion"),
    ("novelai", "novelai"),
    ("gemini", "gemini"),
    ("imagen", "imagen"),
    ("google-ai", "google ai"),
    ("google_ai", "google ai"),
    ("dreamina", "dreamina"),
    ("jimeng", "jimeng"),
    ("qwen", "qwen"),
    ("qwenimage", "qwen"),
    ("sora", "sora"),
    ("kling", "kling"),
    ("wan", "wan"),
    ("wanx", "wan"),
    ("wanvideo", "wan"),
    ("runway", "runway"),
    ("runwayml", "runway"),
    ("runwaygen", "runway"),
    ("pika", "pika"),
    ("pikalabs", "pika"),
    ("veo", "veo"),
    ("vidu", "vidu"),
    ("luma", "luma"),
    ("hailuo", "hailuo"),
    ("pixverse", "pixverse"),
];

const WEB_PARSER_VERSION: &str = concat!(env!("CARGO_PKG_VERSION"), "-wasm");

#[derive(Serialize, Clone)]
struct Detail {
    key: String,
    value: String,
}

#[derive(Serialize, Clone)]
struct BrowserSignal {
    source: String,
    confidence: String,
    description: String,
    tool: Option<String>,
    /// Same meaning as in the CLI's `Signal`.
    model: Option<String>,
    scope: Option<AttributionScope>,
    evidence_field: Option<String>,
    raw_value: Option<String>,
    evidence: EvidenceKind,
    details: Vec<Detail>,
}

impl BrowserSignal {
    fn view(&self) -> SignalView<'_> {
        let detail = |name: &str| {
            self.details
                .iter()
                .find(|detail| detail.key == name)
                .map(|detail| detail.value.as_str())
        };
        SignalView {
            kind: self.evidence,
            scope: self.scope,
            tool: self.tool.as_deref(),
            model: self.model.as_deref(),
            field: self.evidence_field.as_deref(),
            raw_value: self.raw_value.as_deref(),
            validation: detail(DETAIL_C2PA_VALIDATION),
            product_alias: detail(DETAIL_PRODUCT_ALIAS),
        }
    }
}

/// Signals in display order and the file-level results derived from them.
struct Findings {
    signals: Vec<BrowserSignal>,
    overall_confidence: String,
    evidence_level: EvidenceLevel,
    attribution: Option<Attribution>,
}

impl Findings {
    fn new(mut signals: Vec<BrowserSignal>) -> Self {
        dedupe_signals(&mut signals);
        // Attribution ties go to the first detector, so this runs before sorting.
        let (evidence_level, attribution) =
            attribution_core::summarize(signals.iter().map(BrowserSignal::view));
        signals.sort_by_key(|signal| Reverse(confidence_rank(&signal.confidence)));
        Findings {
            overall_confidence: overall_confidence(&signals),
            evidence_level,
            attribution,
            signals,
        }
    }
}

#[derive(Serialize)]
struct BrowserReport {
    mode: String,
    file_name: Option<String>,
    mime_type: String,
    media_type: String,
    supported: bool,
    ai_generated: bool,
    overall_confidence: String,
    /// `declared`, `heuristic` or `none`.
    evidence_level: EvidenceLevel,
    /// Finest-grained origin the file declares.
    attribution: Option<Attribution>,
    signals: Vec<BrowserSignal>,
    supported_platforms: Vec<String>,
    supported_formats: Vec<String>,
    supported_signal_types: Vec<String>,
    limitations: Vec<String>,
    provenance: Provenance,
}

#[derive(Serialize)]
struct BrowserCapabilities {
    supported_platforms: Vec<String>,
    supported_formats: Vec<String>,
    supported_signal_types: Vec<String>,
    disclaimer: String,
    media_types: Vec<String>,
    limitations: Vec<String>,
}

#[derive(Serialize, Clone)]
struct InspectorField {
    group: String,
    key: String,
    value: String,
    source: String,
    sensitive: bool,
    ai_related: bool,
}

#[derive(Serialize, Clone)]
struct InspectorBlob {
    title: String,
    kind: String,
    value: String,
    sensitive: bool,
    ai_related: bool,
}

#[derive(Serialize)]
struct InspectorReport {
    tool: String,
    parser_version: String,
    mime_type: String,
    media_type: String,
    supported: bool,
    summary: Vec<String>,
    warnings: Vec<String>,
    fields: Vec<InspectorField>,
    blobs: Vec<InspectorBlob>,
    signals: Vec<BrowserSignal>,
}

#[wasm_bindgen(start)]
pub fn start() {
    console_error_panic_hook::set_once();
}

#[wasm_bindgen(js_name = initPanicHook)]
pub fn init_panic_hook() {
    console_error_panic_hook::set_once();
}

#[wasm_bindgen(js_name = supportedImageCapabilities)]
pub fn supported_image_capabilities() -> Result<JsValue, JsValue> {
    supported_media_capabilities()
}

#[wasm_bindgen(js_name = supportedMediaCapabilities)]
pub fn supported_media_capabilities() -> Result<JsValue, JsValue> {
    let mut platforms: Vec<String> = IMAGE_PLATFORMS.iter().map(|s| s.to_string()).collect();
    platforms.extend(VIDEO_PLATFORMS.iter().map(|s| s.to_string()));
    platforms.extend(AUDIO_PLATFORMS.iter().map(|s| s.to_string()));
    platforms.sort();
    platforms.dedup();

    let mut formats: Vec<String> = SUPPORTED_IMAGE_FORMATS
        .iter()
        .map(|s| s.to_string())
        .collect();
    formats.extend(SUPPORTED_DOCUMENT_FORMATS.iter().map(|s| s.to_string()));
    formats.extend(SUPPORTED_VIDEO_FORMATS.iter().map(|s| s.to_string()));
    formats.extend(SUPPORTED_AUDIO_FORMATS.iter().map(|s| s.to_string()));

    let payload = BrowserCapabilities {
        supported_platforms: platforms,
        supported_formats: formats,
        supported_signal_types: supported_signal_types(),
        disclaimer: browser_disclaimer(),
        media_types: vec![
            "image".to_string(),
            "document".to_string(),
            "video".to_string(),
            "audio".to_string(),
        ],
        limitations: media_limitations("media"),
    };

    serde_wasm_bindgen::to_value(&payload).map_err(js_err)
}

#[wasm_bindgen(js_name = analyzeImage)]
pub fn analyze_image(bytes: &[u8], file_name: Option<String>) -> Result<JsValue, JsValue> {
    let report = analyze_image_report(bytes, file_name)?;
    serde_wasm_bindgen::to_value(&report).map_err(js_err)
}

#[wasm_bindgen(js_name = analyzeMedia)]
pub fn analyze_media(bytes: &[u8], file_name: Option<String>) -> Result<JsValue, JsValue> {
    let report = if detect_image_mime(bytes).is_some() {
        analyze_image_report(bytes, file_name)?
    } else if let Some(mime_type) = detect_document_mime(bytes) {
        analyze_document_report(bytes, file_name, mime_type)
    } else if let Some(mime_type) = detect_audio_mime(bytes, file_name.as_deref()) {
        analyze_audio_report(bytes, file_name, mime_type)
    } else if let Some(mime_type) = detect_video_mime(bytes, file_name.as_deref()) {
        analyze_video_report(bytes, file_name, mime_type)
    } else {
        return Err(JsValue::from_str(
            "当前浏览器版仅支持常见图片、PDF 文档、MP4 / MOV / M4V / WebM / AVI 视频和 MP3 / WAV / M4A 音频文件。",
        ));
    };
    serde_wasm_bindgen::to_value(&report).map_err(js_err)
}

#[wasm_bindgen(js_name = verifyC2pa)]
pub fn verify_c2pa(bytes: &[u8], mime: &str) -> Result<JsValue, JsValue> {
    // The declared type comes from the file name, so trust the content first: a
    // JPEG saved as `.png` would otherwise fail to parse.
    let mime = detect_image_mime(bytes)
        .or_else(|| detect_document_mime(bytes))
        .or_else(|| detect_audio_mime(bytes, None))
        .or_else(|| detect_video_mime(bytes, None))
        .unwrap_or(mime);
    let (provenance, _) = web_c2pa_verify::read(bytes, mime);
    serde_wasm_bindgen::to_value(&provenance).map_err(js_err)
}

#[wasm_bindgen(js_name = inspectExifXmp)]
pub fn inspect_exif_xmp(bytes: &[u8]) -> Result<JsValue, JsValue> {
    let report = inspect_exif_xmp_report(bytes)?;
    serde_wasm_bindgen::to_value(&report).map_err(js_err)
}

#[wasm_bindgen(js_name = inspectPngMetadata)]
pub fn inspect_png_metadata(bytes: &[u8]) -> Result<JsValue, JsValue> {
    let report = inspect_png_metadata_report(bytes)?;
    serde_wasm_bindgen::to_value(&report).map_err(js_err)
}

#[wasm_bindgen(js_name = inspectMp4Metadata)]
pub fn inspect_mp4_metadata(bytes: &[u8]) -> Result<JsValue, JsValue> {
    let report = inspect_mp4_metadata_report(bytes)?;
    serde_wasm_bindgen::to_value(&report).map_err(js_err)
}

#[wasm_bindgen(js_name = analyzeVideoFrameRgba)]
pub fn analyze_video_frame_rgba(
    rgba: &[u8],
    width: u32,
    height: u32,
    timestamp_seconds: f64,
) -> Result<JsValue, JsValue> {
    let mut signals = Vec::new();
    signals.extend(detect_invisible_watermark_rgba(
        rgba,
        width,
        height,
        Some(timestamp_seconds),
    ));
    signals.extend(detect_visible_watermark_rgba(
        rgba,
        width,
        height,
        Some(timestamp_seconds),
    ));
    let findings = Findings::new(signals);

    let report = BrowserReport {
        mode: "browser-video-frame".to_string(),
        file_name: None,
        mime_type: "video/frame-rgba".to_string(),
        media_type: "video-frame".to_string(),
        supported: true,
        ai_generated: findings.overall_confidence != "none",
        overall_confidence: findings.overall_confidence,
        evidence_level: findings.evidence_level,
        attribution: findings.attribution,
        signals: findings.signals,
        supported_platforms: VIDEO_PLATFORMS.iter().map(|s| s.to_string()).collect(),
        supported_formats: vec!["video/frame-rgba".to_string()],
        supported_signal_types: vec![
            "Invisible frame watermark".to_string(),
            "Visible frame watermark".to_string(),
        ],
        limitations: vec![
            "视频帧分析只检查抽样帧，不代表逐帧完整检测。".to_string(),
            "浏览器端帧分析可能受转码、缩放和抽帧质量影响。".to_string(),
        ],
        provenance: Default::default(),
    };

    serde_wasm_bindgen::to_value(&report).map_err(js_err)
}

fn analyze_image_report(bytes: &[u8], file_name: Option<String>) -> Result<BrowserReport, JsValue> {
    let Some(mime_type) = detect_image_mime(bytes) else {
        return Err(JsValue::from_str(
            "当前浏览器版仅支持 JPEG / PNG / WebP / AVIF / HEIC / HEIF / GIF / BMP / TIFF 图片。",
        ));
    };

    let (provenance, mut signals) = detect_c2pa(bytes, mime_type);
    signals.extend(detect_xmp(bytes));
    signals.extend(detect_exif(bytes));

    if mime_type == "image/png" {
        signals.extend(detect_png_text(bytes));
    }

    if let Some(name) = file_name.as_deref() {
        signals.extend(detect_filename(name));
    }
    let findings = Findings::new(signals);

    Ok(BrowserReport {
        mode: "browser-image-alpha".to_string(),
        file_name,
        mime_type: mime_type.to_string(),
        media_type: "image".to_string(),
        supported: true,
        ai_generated: findings.overall_confidence != "none",
        overall_confidence: findings.overall_confidence,
        evidence_level: findings.evidence_level,
        attribution: findings.attribution,
        signals: findings.signals,
        supported_platforms: IMAGE_PLATFORMS.iter().map(|s| s.to_string()).collect(),
        supported_formats: SUPPORTED_IMAGE_FORMATS
            .iter()
            .map(|s| s.to_string())
            .collect(),
        supported_signal_types: supported_signal_types(),
        limitations: media_limitations("image"),
        provenance,
    })
}

fn analyze_document_report(
    bytes: &[u8],
    file_name: Option<String>,
    mime_type: &'static str,
) -> BrowserReport {
    let (provenance, mut signals) = detect_c2pa(bytes, mime_type);
    signals.extend(detect_xmp(bytes));

    if let Some(name) = file_name.as_deref() {
        signals.extend(detect_filename(name));
    }
    let findings = Findings::new(signals);

    BrowserReport {
        mode: "browser-document-alpha".to_string(),
        file_name,
        mime_type: mime_type.to_string(),
        media_type: "document".to_string(),
        supported: true,
        ai_generated: findings.overall_confidence != "none",
        overall_confidence: findings.overall_confidence,
        evidence_level: findings.evidence_level,
        attribution: findings.attribution,
        signals: findings.signals,
        supported_platforms: IMAGE_PLATFORMS.iter().map(|s| s.to_string()).collect(),
        supported_formats: SUPPORTED_DOCUMENT_FORMATS
            .iter()
            .map(|s| s.to_string())
            .collect(),
        supported_signal_types: supported_signal_types(),
        limitations: media_limitations("document"),
        provenance,
    }
}

fn analyze_video_report(
    bytes: &[u8],
    file_name: Option<String>,
    mime_type: &'static str,
) -> BrowserReport {
    let (provenance, mut signals) = detect_c2pa(bytes, mime_type);
    signals.extend(detect_mp4_metadata(bytes));
    signals.extend(detect_xmp(bytes));

    if let Some(name) = file_name.as_deref() {
        signals.extend(detect_filename(name));
    }
    let findings = Findings::new(signals);

    BrowserReport {
        mode: "browser-video-alpha".to_string(),
        file_name,
        mime_type: mime_type.to_string(),
        media_type: "video".to_string(),
        supported: true,
        ai_generated: findings.overall_confidence != "none",
        overall_confidence: findings.overall_confidence,
        evidence_level: findings.evidence_level,
        attribution: findings.attribution,
        signals: findings.signals,
        supported_platforms: VIDEO_PLATFORMS.iter().map(|s| s.to_string()).collect(),
        supported_formats: SUPPORTED_VIDEO_FORMATS
            .iter()
            .map(|s| s.to_string())
            .collect(),
        supported_signal_types: supported_signal_types(),
        limitations: media_limitations("video"),
        provenance,
    }
}

fn analyze_audio_report(
    bytes: &[u8],
    file_name: Option<String>,
    mime_type: &'static str,
) -> BrowserReport {
    let (provenance, mut signals) = detect_c2pa(bytes, mime_type);

    match mime_type {
        "audio/mpeg" => {
            signals.extend(detect_id3_metadata(bytes));
        }
        "audio/wav" | "audio/x-wav" => {
            signals.extend(detect_wav_metadata(bytes));
            signals.extend(detect_audio_spectral(bytes));
        }
        "audio/mp4" | "audio/m4a" | "audio/x-m4a" => {
            signals.extend(detect_mp4_metadata(bytes));
        }
        _ => {}
    }

    signals.extend(detect_xmp(bytes));

    if let Some(name) = file_name.as_deref() {
        signals.extend(detect_filename(name));
    }
    let findings = Findings::new(signals);

    BrowserReport {
        mode: "browser-audio-alpha".to_string(),
        file_name,
        mime_type: mime_type.to_string(),
        media_type: "audio".to_string(),
        supported: true,
        ai_generated: findings.overall_confidence != "none",
        overall_confidence: findings.overall_confidence,
        evidence_level: findings.evidence_level,
        attribution: findings.attribution,
        signals: findings.signals,
        supported_platforms: AUDIO_PLATFORMS.iter().map(|s| s.to_string()).collect(),
        supported_formats: SUPPORTED_AUDIO_FORMATS
            .iter()
            .map(|s| s.to_string())
            .collect(),
        supported_signal_types: supported_signal_types(),
        limitations: media_limitations("audio"),
        provenance,
    }
}

fn inspect_exif_xmp_report(bytes: &[u8]) -> Result<InspectorReport, JsValue> {
    let Some(mime_type) = detect_image_mime(bytes) else {
        return Err(JsValue::from_str(
            "EXIF/XMP 阅读器当前仅支持 JPEG / PNG / WebP / AVIF / HEIC / HEIF / GIF / BMP / TIFF 图片。",
        ));
    };

    let mut fields = vec![
        inspector_field("基础", "mime_type", mime_type, "magic-bytes"),
        inspector_field(
            "基础",
            "byte_length",
            bytes.len().to_string(),
            "browser-file",
        ),
    ];
    let mut warnings = vec![
        "元数据字段可以被编辑或删除，不能单独作为法律级证明。".to_string(),
        "复制安全摘要会跳过 GPS、序列号、作者联系方式、提示词和嵌入缩略图等敏感字段。".to_string(),
    ];
    let mut blobs = Vec::new();

    match Reader::new().read_from_container(&mut Cursor::new(bytes)) {
        Ok(exif) => {
            let mut count = 0usize;
            for field in exif.fields() {
                count += 1;
                let key = field.tag.to_string();
                let value = metadata_core::decode_exif_field_text(field).replace('"', "");
                let group = classify_metadata_group("EXIF", &key, &value);
                let sensitive = is_sensitive_metadata(&key, &value);
                let ai_related = is_ai_related_metadata(&key, &value);
                fields.push(InspectorField {
                    group,
                    key,
                    value: metadata_core::truncate_chars(&value, 8000),
                    source: format!("EXIF::{:?}", field.ifd_num),
                    sensitive,
                    ai_related,
                });
            }
            if count == 0 {
                warnings.push("未读取到 EXIF 字段。".to_string());
            }
        }
        Err(_) => {
            warnings.push("未读取到 EXIF 字段；该格式可能不含 EXIF，或元数据已被移除。".to_string())
        }
    }

    if let Some(xml) = extract_xmp_xml_for_inspector(bytes) {
        let xmp_fields = extract_xmp_fields_for_inspector(&xml);
        if xmp_fields.is_empty() {
            warnings.push("发现 XMP 包，但未提取到简单字段；可查看原始 XMP XML。".to_string());
        }
        fields.extend(xmp_fields);
        blobs.push(InspectorBlob {
            title: "Raw XMP packet".to_string(),
            kind: "xml".to_string(),
            value: metadata_core::truncate_chars(&xml, 80_000),
            sensitive: true,
            ai_related: xml.to_lowercase().contains("ai")
                || known_tools::match_ai_tool(&xml).is_some(),
        });
    } else {
        warnings.push("未发现可读 XMP packet。".to_string());
    }

    let mut signals = Vec::new();
    signals.extend(detect_xmp(bytes));
    signals.extend(detect_exif(bytes));
    dedupe_signals(&mut signals);
    let ai_field_count = fields.iter().filter(|f| f.ai_related).count();
    let sensitive_count = fields.iter().filter(|f| f.sensitive).count();
    let summary = vec![
        format!("读取到 {} 个 EXIF/XMP/基础字段。", fields.len()),
        format!("{} 个字段被标记为 AI/生成工具相关。", ai_field_count),
        format!("{} 个字段被标记为敏感，复制摘要默认跳过。", sensitive_count),
    ];

    Ok(InspectorReport {
        tool: "exif-xmp-reader".to_string(),
        parser_version: WEB_PARSER_VERSION.to_string(),
        mime_type: mime_type.to_string(),
        media_type: "image".to_string(),
        supported: true,
        summary,
        warnings,
        fields,
        blobs,
        signals,
    })
}

fn inspect_png_metadata_report(bytes: &[u8]) -> Result<InspectorReport, JsValue> {
    if bytes.len() < 8 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" {
        return Err(JsValue::from_str(
            "PNG 参数提取器只支持 PNG 文件。请上传包含 tEXt / iTXt / zTXt 文本块的原始 PNG。",
        ));
    }

    let mut fields = vec![
        inspector_field("基础", "mime_type", "image/png", "magic-bytes"),
        inspector_field(
            "基础",
            "byte_length",
            bytes.len().to_string(),
            "browser-file",
        ),
    ];
    if let Some((width, height)) = png_dimensions(bytes) {
        fields.push(inspector_field("基础", "width", width.to_string(), "IHDR"));
        fields.push(inspector_field(
            "基础",
            "height",
            height.to_string(),
            "IHDR",
        ));
    }

    let (chunks, mut warnings) = png_text_core::parse_png_text_chunks(bytes);
    let mut blobs = Vec::new();
    let mut found_comfy = false;
    let mut found_a1111 = false;
    let mut found_novelai = false;

    for chunk in &chunks {
        let lower_key = chunk.keyword.to_lowercase();
        let lower_value = chunk.value.to_lowercase();
        let ai_related = is_png_ai_related(&chunk.keyword, &chunk.value);
        let group = if lower_key == "workflow" || lower_key == "prompt" {
            found_comfy = true;
            "ComfyUI 工作流"
        } else if lower_key == "parameters" {
            found_a1111 = true;
            "A1111 / Stable Diffusion 参数"
        } else if lower_value.contains("novelai") {
            found_novelai = true;
            "NovelAI 元数据"
        } else {
            "PNG 文本块"
        };
        let source = format!(
            "PNG::{}{}",
            chunk.chunk_type,
            if chunk.compressed { "::compressed" } else { "" }
        );
        let sensitive = is_sensitive_metadata(&chunk.keyword, &chunk.value);
        fields.push(InspectorField {
            group: group.to_string(),
            key: format!("{} ({})", chunk.keyword, chunk.chunk_type),
            value: metadata_core::truncate_chars(&chunk.value, 8000),
            source: source.clone(),
            sensitive,
            ai_related,
        });
        if let Some(lang) = &chunk.language_tag {
            fields.push(inspector_field(group, "language_tag", lang, source.clone()));
        }
        append_png_parameter_fields(chunk, &mut fields);
        blobs.push(InspectorBlob {
            title: format!("{} {}", chunk.chunk_type, chunk.keyword),
            kind: if looks_like_json(&chunk.value) {
                "json".to_string()
            } else {
                "text".to_string()
            },
            value: metadata_core::truncate_chars(&chunk.value, 120_000),
            sensitive,
            ai_related,
        });
    }

    if chunks.is_empty() {
        warnings.push("未发现 PNG tEXt / iTXt / zTXt 文本工作流；这不代表图片不是 AI 生成，只代表该文件没有保留可读文本参数。".to_string());
    }

    let mut signals = detect_png_text(bytes);
    dedupe_signals(&mut signals);
    let summary = vec![
        format!("发现 {} 个 PNG 文本块。", chunks.len()),
        if found_comfy {
            "发现 ComfyUI prompt/workflow 结构。".to_string()
        } else {
            "未发现 ComfyUI prompt/workflow 结构。".to_string()
        },
        if found_a1111 {
            "发现 AUTOMATIC1111 / Stable Diffusion parameters。".to_string()
        } else {
            "未发现 A1111 parameters 文本块。".to_string()
        },
        if found_novelai {
            "发现 NovelAI 相关元数据。".to_string()
        } else {
            "未发现 NovelAI 相关元数据。".to_string()
        },
    ];

    Ok(InspectorReport {
        tool: "png-parameter-extractor".to_string(),
        parser_version: WEB_PARSER_VERSION.to_string(),
        mime_type: "image/png".to_string(),
        media_type: "image".to_string(),
        supported: true,
        summary,
        warnings,
        fields,
        blobs,
        signals,
    })
}

fn inspect_mp4_metadata_report(bytes: &[u8]) -> Result<InspectorReport, JsValue> {
    let mime_type = detect_video_mime(bytes, None).unwrap_or("application/octet-stream");
    if !mp4_metadata_core::is_mp4_like(bytes) {
        return Ok(InspectorReport {
            tool: "mp4-metadata-inspector".to_string(),
            parser_version: WEB_PARSER_VERSION.to_string(),
            mime_type: mime_type.to_string(),
            media_type: "video".to_string(),
            supported: false,
            summary: vec!["未识别为 MP4/MOV/M4V 容器。".to_string()],
            warnings: vec![
                "当前专用检查器优先覆盖 MP4 / MOV / M4V 容器；WebM/AVI 可使用首页通用检测器做基础检查。".to_string(),
                "没有容器信号不代表视频不是 AI 生成。".to_string(),
            ],
            fields: vec![inspector_field("基础", "byte_length", bytes.len().to_string(), "browser-file")],
            blobs: Vec::new(),
            signals: Vec::new(),
        });
    }

    let inspection = mp4_metadata_core::inspect(bytes);
    let mut fields = vec![
        inspector_field("基础", "mime_type", mime_type, "container"),
        inspector_field(
            "基础",
            "byte_length",
            bytes.len().to_string(),
            "browser-file",
        ),
    ];
    if let Some(brand) = inspection.major_brand.as_deref() {
        fields.push(inspector_field("ftyp", "major_brand", brand, "ftyp"));
    }
    if let Some(version) = inspection.minor_version {
        fields.push(inspector_field(
            "ftyp",
            "minor_version",
            version.to_string(),
            "ftyp",
        ));
    }
    if !inspection.compatible_brands.is_empty() {
        fields.push(inspector_field(
            "ftyp",
            "compatible_brands",
            inspection.compatible_brands.join(", "),
            "ftyp",
        ));
    }
    fields.push(inspector_field(
        "C2PA / JUMBF",
        "has_c2pa_or_jumbf_text",
        inspection.has_c2pa_or_jumbf_text.to_string(),
        "container-scan",
    ));

    for (key, value) in &inspection.ilst_entries {
        let ai_related = is_ai_related_metadata(key, value);
        fields.push(InspectorField {
            group: "udta/meta/ilst".to_string(),
            key: key.clone(),
            value: metadata_core::truncate_chars(value, 8000),
            source: "MP4::udta/meta/ilst".to_string(),
            sensitive: is_sensitive_metadata(key, value),
            ai_related,
        });
    }

    let signals: Vec<BrowserSignal> = inspection
        .hits
        .clone()
        .into_iter()
        .map(browser_signal_from_mp4_hit)
        .collect();

    let mut box_tree = String::new();
    for item in &inspection.boxes {
        box_tree.push_str(&format!("{} @{} +{}\n", item.path, item.offset, item.size));
    }

    let mut warnings = vec![
        "容器检查不会一开始加载 ffmpeg.wasm；抽样帧水印仍由首页通用检测器按需执行。".to_string(),
        "未发现平台字段不代表视频不是 AI 生成，转码和剪辑导出常会移除来源字段。".to_string(),
    ];
    if inspection.boxes.len() >= 240 {
        warnings.push("box 树输出已截断到前 240 个节点，避免大文件阻塞页面。".to_string());
    }
    let summary = vec![
        format!("识别到 {} 个 MP4/MOV box 节点。", inspection.boxes.len()),
        format!(
            "读取到 {} 个 ilst 元数据字段。",
            inspection.ilst_entries.len()
        ),
        format!("发现 {} 条 AI 视频相关容器信号。", signals.len()),
    ];

    Ok(InspectorReport {
        tool: "mp4-metadata-inspector".to_string(),
        parser_version: WEB_PARSER_VERSION.to_string(),
        mime_type: mime_type.to_string(),
        media_type: "video".to_string(),
        supported: true,
        summary,
        warnings,
        fields,
        blobs: vec![InspectorBlob {
            title: "MP4/MOV box tree".to_string(),
            kind: "tree".to_string(),
            value: box_tree,
            sensitive: false,
            ai_related: false,
        }],
        signals,
    })
}

fn browser_disclaimer() -> String {
    "当前浏览器版检测图片、视频和音频里的 C2PA Content Credentials / EXIF / XMP / PNG 文本块 / MP4 元数据 / MP3 ID3 / WAV RIFF 与频谱 / 文件名 / 抽样视频帧水印等来源信号。它不是万能 AI 鉴定器，只能覆盖已知、且仍然保留在文件中的平台痕迹。".to_string()
}

fn supported_signal_types() -> Vec<String> {
    vec![
        "C2PA Content Credentials / JUMBF".to_string(),
        "EXIF metadata".to_string(),
        "XMP / IPTC metadata".to_string(),
        "PNG tEXt / iTXt chunks".to_string(),
        "MP4 / M4A container metadata / AIGC labels / SEI markers".to_string(),
        "MP3 ID3 tags & WAV RIFF INFO metadata".to_string(),
        "16-bit PCM WAV spectral FFT analysis".to_string(),
        "Sampled video frame watermark analysis".to_string(),
        "Filename heuristics".to_string(),
    ]
}

fn media_limitations(media_type: &str) -> Vec<String> {
    let mut limitations = vec![
        "这不是万能 AI 鉴定器，只基于元数据、水印和启发式信号判断。".to_string(),
        "如果文件经过平台压缩、截图、转存、转码或清洗元数据，很多信号会消失。".to_string(),
        "浏览器版会校验 C2PA 签名，但没有内置信任列表，无法确认签发者身份；声明内容由签发者自己填写。".to_string(),
        "未检测到 AI 信号，不等于文件一定不是 AI 生成。".to_string(),
        "当前仅支持检测上方列出的平台/工具相关来源信号，不应外推到所有生成模型。".to_string(),
    ];
    if media_type == "video" || media_type == "media" {
        limitations.push(
            "视频帧分析会抽样少量帧，结果可能受浏览器内转码、抽帧和文件大小影响。".to_string(),
        );
    }
    if media_type == "audio" || media_type == "media" {
        limitations.push(
            "音频频谱 FFT 分析仅适用于未压缩的 16-bit PCM WAV 文件，不适用于 MP3 或 M4A 压缩音频。"
                .to_string(),
        );
        limitations.push(
            "音频经过有损压缩、重新编码或平台转码后，C2PA、ID3、WAV RIFF 或 M4A 容器元数据可能会被移除。".to_string(),
        );
    }
    limitations
}

fn js_err<E: ToString>(error: E) -> JsValue {
    JsValue::from_str(&error.to_string())
}

fn confidence_rank(confidence: &str) -> usize {
    match confidence {
        "high" => 3,
        "medium" => 2,
        "low" => 1,
        _ => 0,
    }
}

fn overall_confidence(signals: &[BrowserSignal]) -> String {
    signals
        .iter()
        .map(|signal| signal.confidence.clone())
        .max_by_key(|confidence| confidence_rank(confidence))
        .unwrap_or_else(|| "none".to_string())
}

fn dedupe_signals(signals: &mut Vec<BrowserSignal>) {
    let mut seen = HashSet::new();
    signals.retain(|signal| {
        let key = format!(
            "{}|{}|{}|{}",
            signal.source,
            signal.confidence,
            signal.description,
            signal.tool.clone().unwrap_or_default()
        );
        seen.insert(key)
    });
}

fn detect_iso_bmff_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() < 12 || &bytes[4..8] != b"ftyp" {
        return None;
    }
    let major = &bytes[8..12];
    let box_size = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize;
    let box_end = if box_size >= 16 {
        box_size.min(bytes.len()).min(128)
    } else {
        bytes.len().min(128)
    };

    let has_compat_brand = |targets: &[&[u8; 4]]| {
        let mut offset = 16;
        while offset + 4 <= box_end {
            let brand = &bytes[offset..offset + 4];
            if targets.iter().any(|t| brand == *t) {
                return true;
            }
            offset += 4;
        }
        false
    };

    if matches!(major, b"avif" | b"avis") {
        return Some("image/avif");
    }
    if matches!(major, b"heic" | b"heix" | b"hevc" | b"hevx") {
        return Some("image/heif");
    }
    if matches!(major, b"mif1" | b"msf1") {
        if has_compat_brand(&[b"avif", b"avis"]) {
            return Some("image/avif");
        }
        return Some("image/heif");
    }

    // Fallback when major brand is generic (e.g. iso8) without video/audio major brand.
    let has_video_brand = matches!(
        major,
        b"mp41" | b"mp42" | b"isom" | b"avc1" | b"M4V " | b"qt  "
    ) || has_compat_brand(&[b"mp41", b"mp42", b"avc1", b"M4V ", b"qt  "]);
    if !has_video_brand {
        if has_compat_brand(&[b"avif", b"avis"]) {
            return Some("image/avif");
        }
        if has_compat_brand(&[b"heic", b"heix", b"hevc", b"hevx"]) {
            return Some("image/heif");
        }
    }

    None
}

fn detect_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("image/jpeg")
    } else if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("image/png")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("image/gif")
    } else if bytes.starts_with(b"BM") {
        Some("image/bmp")
    } else if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else if bytes.starts_with(&[0x49, 0x49, 0x2A, 0x00])
        || bytes.starts_with(&[0x4D, 0x4D, 0x00, 0x2A])
    {
        Some("image/tiff")
    } else {
        detect_iso_bmff_image_mime(bytes)
    }
}

fn detect_document_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(b"%PDF-") {
        Some("application/pdf")
    } else {
        None
    }
}

fn is_m4a_ftyp(bytes: &[u8]) -> bool {
    if bytes.len() < 12 || &bytes[4..8] != b"ftyp" {
        return false;
    }
    let major = &bytes[8..12];
    if matches!(major, b"M4A " | b"M4B " | b"M4P ") {
        return true;
    }
    let box_size = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize;
    let box_end = if box_size >= 16 {
        box_size.min(bytes.len()).min(64)
    } else {
        bytes.len().min(64)
    };
    let mut has_m4a = false;
    let mut has_video_brand = false;
    let mut offset = 16;
    while offset + 4 <= box_end {
        let brand = &bytes[offset..offset + 4];
        if matches!(brand, b"M4A " | b"M4B " | b"M4P ") {
            has_m4a = true;
        } else if matches!(brand, b"mp41" | b"avc1" | b"hev1" | b"M4V " | b"qt  ") {
            has_video_brand = true;
        }
        offset += 4;
    }
    has_m4a && !has_video_brand
}

fn is_mp3_frame_sync(bytes: &[u8]) -> bool {
    bytes.len() >= 2
        && bytes[0] == 0xFF
        && (bytes[1] & 0xE0) == 0xE0
        && (bytes[1] & 0x18) != 0x08
        && (bytes[1] & 0x06) != 0x00
}

fn detect_audio_mime(bytes: &[u8], file_name: Option<&str>) -> Option<&'static str> {
    let lower_name = file_name.unwrap_or_default().to_lowercase();
    if (mp4_metadata_core::is_mp4_like(bytes) && is_m4a_ftyp(bytes)) || lower_name.ends_with(".m4a")
    {
        Some("audio/mp4")
    } else if (bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WAVE")
        || lower_name.ends_with(".wav")
    {
        Some("audio/wav")
    } else if bytes.starts_with(b"ID3") || is_mp3_frame_sync(bytes) || lower_name.ends_with(".mp3")
    {
        Some("audio/mpeg")
    } else {
        None
    }
}

fn detect_video_mime(bytes: &[u8], file_name: Option<&str>) -> Option<&'static str> {
    let lower_name = file_name.unwrap_or_default().to_lowercase();
    if detect_image_mime(bytes).is_none() && mp4_metadata_core::is_mp4_like(bytes) {
        if lower_name.ends_with(".mov") {
            Some("video/quicktime")
        } else if lower_name.ends_with(".m4v") {
            Some("video/x-m4v")
        } else {
            Some("video/mp4")
        }
    } else if bytes.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) || lower_name.ends_with(".webm") {
        Some("video/webm")
    } else if bytes.starts_with(b"RIFF") && bytes.len() >= 12 && &bytes[8..12] == b"AVI " {
        Some("video/x-msvideo")
    } else if lower_name.ends_with(".mp4") {
        Some("video/mp4")
    } else if lower_name.ends_with(".mov") {
        Some("video/quicktime")
    } else if lower_name.ends_with(".m4v") {
        Some("video/x-m4v")
    } else if lower_name.ends_with(".avi") {
        Some("video/x-msvideo")
    } else {
        None
    }
}

fn inspector_field(
    group: impl Into<String>,
    key: impl Into<String>,
    value: impl Into<String>,
    source: impl Into<String>,
) -> InspectorField {
    let key = key.into();
    let value = value.into();
    InspectorField {
        group: group.into(),
        sensitive: is_sensitive_metadata(&key, &value),
        ai_related: is_ai_related_metadata(&key, &value),
        key,
        value,
        source: source.into(),
    }
}

fn classify_metadata_group(source: &str, key: &str, value: &str) -> String {
    let lower_key = key.to_lowercase();
    let lower_value = value.to_lowercase();
    if is_ai_related_metadata(key, value) {
        "AI / 生成工具".to_string()
    } else if lower_key.contains("gps") || lower_key.contains("location") {
        "位置".to_string()
    } else if lower_key.contains("software")
        || lower_key.contains("creator")
        || lower_key.contains("tool")
        || lower_key.contains("producer")
    {
        "软件".to_string()
    } else if lower_key.contains("date")
        || lower_key.contains("time")
        || lower_value.contains("utc")
    {
        "时间".to_string()
    } else if lower_key.contains("copyright")
        || lower_key.contains("rights")
        || lower_key.contains("artist")
        || lower_key.contains("author")
        || lower_key.contains("credit")
    {
        "版权 / 作者".to_string()
    } else if lower_key.contains("make")
        || lower_key.contains("model")
        || lower_key.contains("lens")
        || lower_key.contains("fnumber")
        || lower_key.contains("focallength")
        || lower_key.contains("exposure")
        || lower_key.contains("iso")
    {
        "相机".to_string()
    } else {
        source.to_string()
    }
}

fn is_sensitive_metadata(key: &str, value: &str) -> bool {
    let combined = format!("{} {}", key, value).to_lowercase();
    [
        "gps",
        "location",
        "latitude",
        "longitude",
        "serial",
        "owner",
        "artist",
        "author",
        "creator",
        "email",
        "phone",
        "address",
        "contact",
        "thumbnail",
        "usercomment",
        "prompt",
        "workflow",
        "parameters",
        "negative prompt",
    ]
    .iter()
    .any(|needle| combined.contains(needle))
}

fn is_ai_related_metadata(key: &str, value: &str) -> bool {
    let combined = format!("{} {}", key, value);
    let lower = combined.to_lowercase();
    lower.contains("aigc")
        || lower.contains("ai")
        || lower.contains("digital source")
        || lower.contains("trainedalgorithmic")
        || lower.contains("algorithmicmedia")
        || lower.contains("prompt")
        || lower.contains("workflow")
        || lower.contains("model")
        || known_tools::match_ai_tool(&combined).is_some()
}

fn detail(key: impl Into<String>, value: impl Into<String>) -> (String, String) {
    (key.into(), value.into())
}

fn make_signal(
    source: &str,
    confidence: &str,
    description: impl Into<String>,
    tool: Option<String>,
    details: Vec<(String, String)>,
    evidence: Evidence,
) -> BrowserSignal {
    BrowserSignal {
        source: source.to_string(),
        confidence: confidence.to_string(),
        description: description.into(),
        tool,
        model: evidence.model,
        scope: evidence.scope,
        evidence_field: evidence.field,
        raw_value: evidence.raw_value,
        evidence: evidence.kind,
        details: details
            .into_iter()
            .map(|(key, value)| Detail { key, value })
            .collect(),
    }
}

fn core_confidence_str(confidence: CoreConfidence) -> &'static str {
    match confidence {
        CoreConfidence::Low => "low",
        CoreConfidence::Medium => "medium",
        CoreConfidence::High => "high",
    }
}

fn detect_filename(file_name: &str) -> Vec<BrowserSignal> {
    let lower = file_name.to_lowercase();
    for &(pattern, tool_name) in FILENAME_PATTERNS {
        if known_tools::contains_word(&lower, pattern)
            || known_tools::contains_word(&lower, &format!("{pattern}ai"))
        {
            return vec![make_signal(
                "FILE",
                "low",
                format!("文件名命中已知 AI 工具模式：{pattern}"),
                Some(tool_name.to_string()),
                vec![detail("filename", file_name.to_string())],
                Evidence::heuristic(),
            )];
        }
    }
    Vec::new()
}

fn detect_c2pa(bytes: &[u8], mime_type: &str) -> (Provenance, Vec<BrowserSignal>) {
    let (provenance, hits) = web_c2pa_verify::read(bytes, mime_type);
    let mut signals: Vec<BrowserSignal> =
        hits.into_iter().map(browser_signal_from_c2pa_hit).collect();
    let unparsed = provenance.raw_json.is_none() && !provenance.validation_status.is_empty();
    if unparsed {
        signals.extend(web_c2pa::find_ai_source_type(bytes).map(|source_type| {
            make_signal(
                "C2PA",
                "medium",
                format!("C2PA 数据无法解析，但其中含有 AI 来源标记：{source_type}"),
                None,
                vec![detail("digitalSourceType", source_type)],
                Evidence::heuristic(),
            )
        }));
    }
    (provenance, signals)
}

fn browser_signal_from_c2pa_hit(hit: C2paHit) -> BrowserSignal {
    let description = match &hit.kind {
        C2paHitKind::ClaimGenerator { value } | C2paHitKind::ClaimGeneratorInfo { value } => {
            format!("C2PA manifest 命中已知 AI 工具：{value}")
        }
        C2paHitKind::DigitalSourceType { source_type, .. } => {
            format!("C2PA digitalSourceType 指向 AI 来源：{source_type}")
        }
        C2paHitKind::ModelDeclared {
            scope: AttributionScope::Provider,
            value,
        } => format!("C2PA manifest 声明的生成服务：{value}"),
        C2paHitKind::ModelDeclared { value, .. } => {
            format!("C2PA manifest 声明的模型或版本：{value}")
        }
    };
    make_signal(
        "C2PA",
        core_confidence_str(hit.confidence),
        description,
        hit.tool,
        hit.details,
        hit.evidence,
    )
}

fn detect_mp4_metadata(bytes: &[u8]) -> Vec<BrowserSignal> {
    mp4_metadata_core::detect(bytes)
        .into_iter()
        .map(browser_signal_from_mp4_hit)
        .collect()
}

fn browser_signal_from_mp4_hit(hit: Mp4MetadataHit) -> BrowserSignal {
    let description = match &hit.kind {
        Mp4HitKind::ToolMatch { label, value } => {
            format!("MP4 {label} 命中已知 AI 视频工具：{value}")
        }
        Mp4HitKind::AigcLabel {
            produce_id: Some(id),
        } => format!("MP4 AIGC 标签标记为 AI 生成，ProduceID：{id}"),
        Mp4HitKind::AigcLabel { produce_id: None } => "MP4 AIGC 标签标记为 AI 生成。".to_string(),
        Mp4HitKind::SeiMarker { marker } => {
            format!("MP4 SEI marker 命中已知 AI 视频工具：{marker}")
        }
        Mp4HitKind::RawMarker { marker } => {
            format!("MP4 媒体数据中出现字节标记 {marker}，但不在 SEI 内，无法确认来源。")
        }
    };
    make_signal(
        "MP4",
        core_confidence_str(hit.confidence),
        description,
        hit.tool,
        hit.details,
        hit.evidence,
    )
}

fn watermark_confidence_str(confidence: WatermarkConfidence) -> &'static str {
    match confidence {
        WatermarkConfidence::Medium => "medium",
        WatermarkConfidence::Low => "low",
    }
}

fn detect_invisible_watermark_rgba(
    rgba: &[u8],
    width: u32,
    height: u32,
    timestamp_seconds: Option<f64>,
) -> Vec<BrowserSignal> {
    let required_bytes = match (width as usize)
        .checked_mul(height as usize)
        .and_then(|n| n.checked_mul(4))
    {
        Some(n) => n,
        None => return Vec::new(),
    };
    if rgba.len() < required_bytes {
        return Vec::new();
    }

    let scaled;
    let (pixels, w, h) = if width > watermark_core::INVISIBLE_MAX_DIM
        || height > watermark_core::INVISIBLE_MAX_DIM
    {
        let (buf, sw, sh) =
            downscale_nearest_rgba(rgba, width, height, watermark_core::INVISIBLE_MAX_DIM);
        scaled = buf;
        (scaled.as_slice(), sw, sh)
    } else {
        (rgba, width, height)
    };

    watermark_core::detect_invisible_rgba(pixels, w, h)
        .into_iter()
        .map(|hit| browser_signal_from_invisible_watermark(hit, timestamp_seconds))
        .collect()
}

fn detect_visible_watermark_rgba(
    rgba: &[u8],
    width: u32,
    height: u32,
    timestamp_seconds: Option<f64>,
) -> Vec<BrowserSignal> {
    let required_bytes = match (width as usize)
        .checked_mul(height as usize)
        .and_then(|n| n.checked_mul(4))
    {
        Some(n) => n,
        None => return Vec::new(),
    };
    if rgba.len() < required_bytes
        || width < watermark_core::VISIBLE_MIN_DIM
        || height < watermark_core::VISIBLE_MIN_DIM
    {
        return Vec::new();
    }

    let gray = rgba_to_gray(rgba, width as usize, height as usize);
    watermark_core::detect_visible_gray(&gray, width, height)
        .into_iter()
        .map(|hit| browser_signal_from_visible_watermark(hit, timestamp_seconds))
        .collect()
}

fn browser_signal_from_invisible_watermark(
    hit: InvisibleWatermarkHit,
    timestamp_seconds: Option<f64>,
) -> BrowserSignal {
    let mut details = hit.details;
    if let Some(ts) = timestamp_seconds {
        details.push(detail("frame_timestamp", format!("{:.1}s", ts)));
    }
    let description = if let Some(ts) = timestamp_seconds {
        format!("视频帧 {:.1}s 命中隐形水印信号。", ts)
    } else {
        "发现疑似隐形水印信号。".to_string()
    };

    make_signal(
        "WATERMARK",
        watermark_confidence_str(hit.confidence),
        description,
        None,
        details,
        Evidence::heuristic(),
    )
}

fn browser_signal_from_visible_watermark(
    hit: VisibleWatermarkHit,
    timestamp_seconds: Option<f64>,
) -> BrowserSignal {
    let mut details = vec![
        detail("corner", hit.corner.name()),
        detail(
            "region_mean_luminance",
            format!("{:.1}", hit.region_mean_luminance),
        ),
        detail(
            "bright_pixel_ratio",
            format!("{:.3}", hit.bright_pixel_ratio),
        ),
        detail("text_row_fraction", format!("{:.3}", hit.text_row_fraction)),
        detail("indicator_count", hit.indicator_count.to_string()),
        detail("indicators", hit.indicators.join("; ")),
    ];
    if let Some(ts) = timestamp_seconds {
        details.push(detail("frame_timestamp", format!("{:.1}s", ts)));
    }
    make_signal(
        "WATERMARK",
        watermark_confidence_str(hit.confidence),
        format!("视频帧角落发现疑似可见 AI 水印：{}。", hit.corner.name()),
        None,
        details,
        Evidence::heuristic(),
    )
}

fn downscale_nearest_rgba(
    rgba: &[u8],
    width: u32,
    height: u32,
    max_dim: u32,
) -> (Vec<u8>, u32, u32) {
    let scale = (max_dim as f64 / width.max(height) as f64).min(1.0);
    let sw = ((width as f64 * scale).round() as u32).max(1);
    let sh = ((height as f64 * scale).round() as u32).max(1);
    let mut out = vec![0u8; sw as usize * sh as usize * 4];
    for y in 0..sh {
        for x in 0..sw {
            let src_x = ((x as f64 / scale).floor() as u32).min(width - 1);
            let src_y = ((y as f64 / scale).floor() as u32).min(height - 1);
            let src = ((src_y * width + src_x) * 4) as usize;
            let dst = ((y * sw + x) * 4) as usize;
            out[dst..dst + 4].copy_from_slice(&rgba[src..src + 4]);
        }
    }
    (out, sw, sh)
}

fn rgba_to_gray(rgba: &[u8], w: usize, h: usize) -> Vec<u8> {
    rgba.chunks_exact(4)
        .take(w * h)
        .map(|px| {
            (0.299 * px[0] as f64 + 0.587 * px[1] as f64 + 0.114 * px[2] as f64).round() as u8
        })
        .collect()
}

fn detect_xmp(bytes: &[u8]) -> Vec<BrowserSignal> {
    metadata_core::detect_xmp(bytes)
        .into_iter()
        .map(browser_signal_from_xmp_hit)
        .collect()
}

fn browser_signal_from_xmp_hit(hit: XmpHit) -> BrowserSignal {
    let evidence = hit.evidence();
    match hit {
        XmpHit::AigcLabel {
            value,
            produce_id,
            attribution,
        } => make_signal(
            "XMP",
            "medium",
            match produce_id {
                Some(id) => format!("XMP TC260 AIGC 标签标记为 AI 生成，ProduceID：{id}"),
                None => "XMP TC260 AIGC 标签标记为 AI 生成。".to_string(),
            },
            attribution.tool.map(str::to_string),
            vec![detail(
                "TC260 AIGC",
                metadata_core::truncate_chars(&value, 240),
            )],
            evidence,
        ),
        XmpHit::DigitalSourceType { source_type, value } => make_signal(
            "XMP",
            "medium",
            format!("XMP DigitalSourceType 指向 AI 来源：{source_type}"),
            None,
            vec![detail("DigitalSourceType", value)],
            evidence,
        ),
        XmpHit::AiSystemUsed { value, tool } => make_signal(
            "XMP",
            "medium",
            format!("XMP AISystemUsed 记录了生成系统：{value}"),
            tool,
            vec![detail("AISystemUsed", value)],
            evidence,
        ),
        XmpHit::AiPromptInformation { value } => make_signal(
            "XMP",
            "medium",
            "XMP 中发现 AIPromptInformation。".to_string(),
            None,
            vec![detail(
                "AIPromptInformation",
                metadata_core::truncate_chars(&value, 240),
            )],
            evidence,
        ),
        XmpHit::CreatorTool { value, tool } => make_signal(
            "XMP",
            "medium",
            format!("XMP CreatorTool 命中已知 AI 工具：{value}"),
            Some(tool),
            vec![detail("CreatorTool", value)],
            evidence,
        ),
        XmpHit::Credit { value, tool } => make_signal(
            "XMP",
            "medium",
            format!("XMP Credit 命中已知 AI 平台：{value}"),
            Some(tool),
            vec![detail("Credit", value)],
            evidence,
        ),
    }
}

fn detect_exif(bytes: &[u8]) -> Vec<BrowserSignal> {
    metadata_core::detect_exif(bytes)
        .into_iter()
        .map(browser_signal_from_exif_hit)
        .collect()
}

fn browser_signal_from_exif_hit(hit: ExifHit) -> BrowserSignal {
    let evidence = hit.evidence();
    match hit {
        ExifHit::Software { value, tool } => make_signal(
            "EXIF",
            "low",
            format!("EXIF Software 命中已知 AI 工具：{value}"),
            Some(tool),
            vec![detail("Software", value)],
            evidence,
        ),
        ExifHit::MakeOrModel { tag, value, tool } => make_signal(
            "EXIF",
            "low",
            format!("EXIF {tag} 字段命中 AI 工具：{value}"),
            Some(tool),
            vec![detail(tag, value)],
            evidence,
        ),
        ExifHit::TextReferencesAi { tag, value, tool } => make_signal(
            "EXIF",
            "low",
            format!("EXIF {tag} 字段引用了 AI 工具。"),
            Some(tool),
            vec![detail(tag, metadata_core::truncate_chars(&value, 240))],
            evidence,
        ),
        ExifHit::AigcLabel {
            tag,
            value,
            attribution,
        } => make_signal(
            "EXIF",
            "medium",
            format!("EXIF {tag} 中发现 AIGC 标签。"),
            attribution.tool.map(str::to_string),
            vec![detail(tag, metadata_core::truncate_chars(&value, 240))],
            evidence,
        ),
        ExifHit::ArtistHash { value } => make_signal(
            "EXIF",
            "low",
            "EXIF Artist 字段看起来像生成链路留下的哈希值。".to_string(),
            None,
            vec![detail("Artist", value)],
            evidence,
        ),
        ExifHit::NoCameraTags => make_signal(
            "EXIF",
            "low",
            "EXIF 中缺少典型相机字段，和 AI 输出更一致。".to_string(),
            None,
            vec![detail("camera_tags_present", "0")],
            evidence,
        ),
    }
}

fn detect_id3_metadata(bytes: &[u8]) -> Vec<BrowserSignal> {
    id3_metadata_core::detect_bytes(bytes)
        .into_iter()
        .map(browser_signal_from_id3_hit)
        .collect()
}

fn browser_signal_from_id3_hit(hit: Id3Hit) -> BrowserSignal {
    match hit.kind {
        Id3HitKind::Comment { text } => make_signal(
            "ID3",
            "medium",
            format!("ID3 COMM 注释命中已知 AI 工具：{text}"),
            Some(hit.tool),
            vec![detail("COMM", text)],
            Evidence::unattributed(),
        ),
        Id3HitKind::Url { frame_id, url } => make_signal(
            "ID3",
            "medium",
            format!("ID3 {frame_id} URL 命中已知 AI 平台：{url}"),
            Some(hit.tool),
            vec![detail(frame_id, url)],
            Evidence::unattributed(),
        ),
        Id3HitKind::TextFrame { frame_id, text } => make_signal(
            "ID3",
            "medium",
            format!("ID3 {frame_id} 字段命中已知 AI 工具：{text}"),
            Some(hit.tool),
            vec![detail(frame_id, text)],
            Evidence::unattributed(),
        ),
        Id3HitKind::ExtendedText { description, value } => make_signal(
            "ID3",
            "medium",
            format!("ID3 TXXX {description} 命中已知 AI 工具：{value}"),
            Some(hit.tool),
            vec![
                detail("TXXX description", description),
                detail("TXXX value", value),
            ],
            Evidence::unattributed(),
        ),
    }
}

fn detect_wav_metadata(bytes: &[u8]) -> Vec<BrowserSignal> {
    wav_metadata_core::detect_bytes(bytes)
        .into_iter()
        .map(browser_signal_from_wav_hit)
        .collect()
}

fn browser_signal_from_wav_hit(hit: WavHit) -> BrowserSignal {
    match hit {
        WavHit::InfoTool { key, value, tool } => make_signal(
            "WAV",
            "medium",
            format!("WAV INFO {key} 字段命中已知 AI 工具：{value}"),
            Some(tool),
            vec![detail(key, value)],
            Evidence::unattributed(),
        ),
        WavHit::TtsSampleRate {
            channels,
            sample_rate,
            bits_per_sample,
        } => make_signal(
            "WAV",
            "low",
            format!("WAV 单声道 {sample_rate}Hz / {bits_per_sample}-bit 采样参数与常见 AI 语音合成输出一致。"),
            None,
            vec![
                detail("channels", channels.to_string()),
                detail("sample_rate", format!("{sample_rate}Hz")),
                detail("bits_per_sample", bits_per_sample.to_string()),
            ],
            Evidence::heuristic(),
        ),
    }
}

fn detect_audio_spectral(bytes: &[u8]) -> Vec<BrowserSignal> {
    audio_spectral_core::detect_bytes(bytes)
        .into_iter()
        .map(browser_signal_from_spectral_hit)
        .collect()
}

fn browser_signal_from_spectral_hit(hit: SpectralHit) -> BrowserSignal {
    match hit {
        SpectralHit::BandwidthCutoff {
            cutoff_freq,
            nyquist,
            bandwidth_ratio,
        } => make_signal(
            "SPEC",
            "low",
            format!(
                "音频频谱在 {:.0}Hz 处存在陡峭带宽截断（占奈奎斯特频率 {:.0}Hz 的 {:.0}%）。",
                cutoff_freq,
                nyquist,
                bandwidth_ratio * 100.0
            ),
            None,
            vec![
                detail("cutoff_frequency", format!("{:.0}Hz", cutoff_freq)),
                detail("nyquist", format!("{:.0}Hz", nyquist)),
                detail("bandwidth_used", format!("{:.1}%", bandwidth_ratio * 100.0)),
            ],
            Evidence::heuristic(),
        ),
        SpectralHit::LowFlatness { flatness } => make_signal(
            "SPEC",
            "low",
            format!(
                "低采样率单声道音频频谱平坦度偏低（{flatness:.4}），与部分 AI 语音合成特征一致。"
            ),
            None,
            vec![detail("spectral_flatness", format!("{flatness:.4}"))],
            Evidence::heuristic(),
        ),
    }
}

fn detect_png_text(bytes: &[u8]) -> Vec<BrowserSignal> {
    metadata_core::detect_png_text(bytes)
        .into_iter()
        .map(|hit| {
            make_signal(
                "PNG",
                "low",
                format!("PNG 文本块 {} 命中 AI 工具。", hit.keyword),
                Some(hit.tool),
                vec![detail(
                    hit.keyword,
                    metadata_core::truncate_chars(&hit.value, 240),
                )],
                Evidence::unattributed(),
            )
        })
        .collect()
}

fn png_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() < 24 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" || &bytes[12..16] != b"IHDR" {
        return None;
    }
    let width = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
    let height = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
    Some((width, height))
}

fn is_png_ai_related(keyword: &str, value: &str) -> bool {
    let lower_key = keyword.to_lowercase();
    lower_key == "parameters"
        || lower_key == "prompt"
        || lower_key == "workflow"
        || lower_key == "comment"
        || is_ai_related_metadata(keyword, value)
}

fn looks_like_json(value: &str) -> bool {
    let trimmed = value.trim_start();
    trimmed.starts_with('{') || trimmed.starts_with('[')
}

fn extract_json_field(json: &str, field: &str) -> Option<String> {
    let (_, after) = json.split_once(&format!("\"{field}\""))?;
    let after = after.trim_start().strip_prefix(':')?;
    let value = after.trim_start().strip_prefix('"')?;
    value.split_once('"').map(|(value, _)| value.to_string())
}

fn append_png_parameter_fields(chunk: &PngTextChunk, fields: &mut Vec<InspectorField>) {
    let lower_key = chunk.keyword.to_lowercase();
    if lower_key == "parameters" {
        append_a1111_parameter_fields(&chunk.value, fields);
    } else if lower_key == "workflow" || lower_key == "prompt" {
        let node_count = chunk.value.matches("\"class_type\"").count();
        if node_count > 0 {
            fields.push(InspectorField {
                group: "ComfyUI 工作流".to_string(),
                key: "node_count".to_string(),
                value: node_count.to_string(),
                source: format!("PNG::{}", chunk.keyword),
                sensitive: false,
                ai_related: true,
            });
        }
        if let Some(first_node) = extract_json_field(&chunk.value, "class_type") {
            fields.push(InspectorField {
                group: "ComfyUI 工作流".to_string(),
                key: "first_class_type".to_string(),
                value: first_node,
                source: format!("PNG::{}", chunk.keyword),
                sensitive: false,
                ai_related: true,
            });
        }
    } else if chunk.value.to_lowercase().contains("novelai") {
        fields.push(InspectorField {
            group: "NovelAI 元数据".to_string(),
            key: "platform_hint".to_string(),
            value: "NovelAI".to_string(),
            source: format!("PNG::{}", chunk.keyword),
            sensitive: false,
            ai_related: true,
        });
    }
}

fn append_a1111_parameter_fields(value: &str, fields: &mut Vec<InspectorField>) {
    let source = "PNG::parameters";
    let (prompt, rest) = if let Some(pos) = value.find("Negative prompt:") {
        (&value[..pos], &value[pos + "Negative prompt:".len()..])
    } else {
        (value, "")
    };
    let prompt = prompt.trim();
    if !prompt.is_empty() {
        fields.push(InspectorField {
            group: "A1111 / Stable Diffusion 参数".to_string(),
            key: "positive_prompt".to_string(),
            value: metadata_core::truncate_chars(prompt, 8000),
            source: source.to_string(),
            sensitive: true,
            ai_related: true,
        });
    }
    let (negative_prompt, param_text) = if let Some(pos) = rest.find("\nSteps:") {
        (&rest[..pos], &rest[pos + 1..])
    } else if rest.trim_start().starts_with("Steps:") {
        ("", rest.trim_start())
    } else {
        ("", rest)
    };
    if !negative_prompt.trim().is_empty() {
        fields.push(InspectorField {
            group: "A1111 / Stable Diffusion 参数".to_string(),
            key: "negative_prompt".to_string(),
            value: metadata_core::truncate_chars(negative_prompt.trim(), 8000),
            source: source.to_string(),
            sensitive: true,
            ai_related: true,
        });
    }
    for part in param_text.split(',') {
        let Some((key, val)) = part.split_once(':') else {
            continue;
        };
        let key = key.trim();
        let val = val.trim();
        if key.is_empty() || val.is_empty() {
            continue;
        }
        let wanted = [
            "Steps",
            "Sampler",
            "Schedule type",
            "CFG scale",
            "Seed",
            "Size",
            "Model hash",
            "Model",
            "Denoising strength",
            "Clip skip",
        ]
        .iter()
        .any(|candidate| key.eq_ignore_ascii_case(candidate));
        if wanted {
            fields.push(InspectorField {
                group: "A1111 / Stable Diffusion 参数".to_string(),
                key: key.to_string(),
                value: val.to_string(),
                source: source.to_string(),
                sensitive: false,
                ai_related: true,
            });
        }
    }
}

fn extract_xmp_xml_for_inspector(data: &[u8]) -> Option<String> {
    let search_data = if data.len() > 20 * 1_048_576 {
        &data[..20 * 1_048_576]
    } else {
        data
    };
    metadata_core::extract_xmp_xml(search_data)
}

fn extract_xmp_fields_for_inspector(xml: &str) -> Vec<InspectorField> {
    let mut fields = Vec::new();
    let mut seen = HashSet::new();

    if let Some(value) = metadata_core::extract_tc260_aigc(xml) {
        push_xmp_field("TC260:AIGC", &value, &mut seen, &mut fields);
    }
    for prop_name in metadata_core::XMP_AI_PROPERTIES {
        if let Some(value) = metadata_core::extract_xmp_property(xml, prop_name) {
            push_xmp_field(prop_name, &value, &mut seen, &mut fields);
        }
    }

    for tag in xml.split('<').skip(1) {
        let Some(tag_end) = tag.find('>') else {
            continue;
        };
        let tag_head = &tag[..tag_end];
        if tag_head.starts_with('/')
            || tag_head.starts_with('?')
            || tag_head.starts_with('!')
            || tag_head.starts_with("x:xmpmeta")
            || tag_head.starts_with("rdf:RDF")
        {
            continue;
        }
        for (key, value) in extract_xml_attributes(tag_head) {
            if key.starts_with("xmlns") || value.is_empty() {
                continue;
            }
            push_xmp_field(&key, &value, &mut seen, &mut fields);
            if fields.len() >= 220 {
                return fields;
            }
        }
    }

    for prop_name in [
        "CreateDate",
        "ModifyDate",
        "MetadataDate",
        "CreatorTool",
        "Producer",
        "Software",
        "Description",
        "title",
        "creator",
        "rights",
        "DigitalSourceType",
        "AIPromptInformation",
        "AISystemUsed",
    ] {
        if let Some(value) = metadata_core::extract_xmp_property(xml, prop_name) {
            push_xmp_field(prop_name, &value, &mut seen, &mut fields);
        }
    }

    fields
}

fn extract_xml_attributes(tag_head: &str) -> Vec<(String, String)> {
    let mut attrs = Vec::new();
    let bytes = tag_head.as_bytes();
    let mut pos = 0usize;
    while pos < bytes.len() {
        let Some(eq_rel) = tag_head[pos..].find('=') else {
            break;
        };
        let eq = pos + eq_rel;
        let key_start = tag_head[..eq]
            .char_indices()
            .rev()
            .find(|&(_, c)| c.is_whitespace() || c == '<')
            .map(|(idx, c)| idx + c.len_utf8())
            .unwrap_or(0);
        let key = tag_head[key_start..eq].trim();
        let quote_pos = eq + 1;
        if quote_pos >= bytes.len() {
            break;
        }
        let quote = bytes[quote_pos];
        if quote != b'"' && quote != b'\'' {
            pos = eq + 1;
            continue;
        }
        let value_start = quote_pos + 1;
        let Some(value_end_rel) = bytes[value_start..].iter().position(|&b| b == quote) else {
            break;
        };
        let value_end = value_start + value_end_rel;
        if !key.is_empty() {
            attrs.push((
                key.to_string(),
                tag_head[value_start..value_end].to_string(),
            ));
        }
        pos = value_end + 1;
    }
    attrs
}

fn push_xmp_field(
    key: &str,
    value: &str,
    seen: &mut HashSet<String>,
    fields: &mut Vec<InspectorField>,
) {
    let value = normalize_xml_text(value);
    if value.trim().is_empty() {
        return;
    }
    let dedupe_key = format!("{key}\0{value}");
    if !seen.insert(dedupe_key) {
        return;
    }
    let group = classify_metadata_group("XMP", key, &value);
    let sensitive = is_sensitive_metadata(key, &value);
    let ai_related = is_ai_related_metadata(key, &value);
    fields.push(InspectorField {
        group,
        key: key.to_string(),
        value: metadata_core::truncate_chars(&value, 8000),
        source: "XMP".to_string(),
        sensitive,
        ai_related,
    });
}

fn normalize_xml_text(value: &str) -> String {
    value
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .trim()
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use id3::TagLike;
    use wasm_bindgen_test::*;

    fn build_xmp_jpeg(xml: &str) -> Vec<u8> {
        let mut payload = b"http://ns.adobe.com/xap/1.0/\0".to_vec();
        payload.extend_from_slice(xml.as_bytes());
        let app1_len = (payload.len() + 2) as u16;

        let mut jpeg = vec![0xFF, 0xD8, 0xFF, 0xE1];
        jpeg.extend_from_slice(&app1_len.to_be_bytes());
        jpeg.extend_from_slice(&payload);
        jpeg.extend_from_slice(&[0xFF, 0xD9]);
        jpeg
    }

    #[wasm_bindgen_test]
    fn extract_xml_attributes_handles_multibyte_unicode_whitespace() {
        let nbsp = "rdf:Description\u{00A0}x=\"1\"/";
        assert_eq!(
            extract_xml_attributes(nbsp),
            vec![("x".to_string(), "1".to_string())]
        );

        let ideographic = "rdf:Description\u{3000}xmp:CreatorTool=\"TestTool\"/";
        assert_eq!(
            extract_xml_attributes(ideographic),
            vec![("xmp:CreatorTool".to_string(), "TestTool".to_string())]
        );

        let mixed = "rdf:Description \t\u{00A0}\u{3000}a=\"1\"\u{00A0}b='2'/";
        assert_eq!(
            extract_xml_attributes(mixed),
            vec![
                ("a".to_string(), "1".to_string()),
                ("b".to_string(), "2".to_string()),
            ]
        );
    }

    #[wasm_bindgen_test]
    fn extract_xml_attributes_handles_edge_delimiters() {
        // Multi-byte whitespace directly before '=' yields an empty key that is skipped.
        let empty_key = "rdf:Description\u{00A0}=\"ignored\"\u{3000}valid=\"ok\"/";
        assert_eq!(
            extract_xml_attributes(empty_key),
            vec![("valid".to_string(), "ok".to_string())]
        );

        // '<' immediately preceding an attribute name (1-byte delimiter).
        let angle_delim = "<attr=\"val\"/";
        assert_eq!(
            extract_xml_attributes(angle_delim),
            vec![("attr".to_string(), "val".to_string())]
        );

        // Standard ASCII-delimited attributes continue to parse identically.
        let ascii = "rdf:Description xmp:CreatorTool=\"Adobe Photoshop\" dc:format=\"image/jpeg\"/";
        assert_eq!(
            extract_xml_attributes(ascii),
            vec![
                ("xmp:CreatorTool".to_string(), "Adobe Photoshop".to_string()),
                ("dc:format".to_string(), "image/jpeg".to_string()),
            ]
        );
    }

    #[wasm_bindgen_test]
    fn inspect_exif_xmp_report_handles_unicode_whitespace_in_xmp() {
        let xml = "<x:xmpmeta xmlns:x=\"adobe:ns:meta/\"><rdf:RDF xmlns:rdf=\"http://www.w3.org/1999/02/22-rdf-syntax-ns#\"><rdf:Description\u{00A0}x=\"1\"\u{3000}xmp:CreatorTool=\"UnicodeSpaceTest\"/></rdf:RDF></x:xmpmeta>";
        let jpeg = build_xmp_jpeg(xml);
        let report = inspect_exif_xmp_report(&jpeg).expect("should parse XMP without panicking");

        assert!(
            report
                .fields
                .iter()
                .any(|f| f.source == "XMP" && f.key == "x" && f.value == "1"),
            "expected XMP attribute 'x' to be extracted"
        );
        assert!(
            report.fields.iter().any(|f| f.source == "XMP"
                && f.key == "xmp:CreatorTool"
                && f.value == "UnicodeSpaceTest"),
            "expected XMP attribute 'xmp:CreatorTool' to be extracted"
        );
    }

    fn build_wav_bytes(
        channels: u16,
        sample_rate: u32,
        bits_per_sample: u16,
        info_chunks: &[(&str, &str)],
        pcm_samples: &[i16],
    ) -> Vec<u8> {
        let byte_rate = sample_rate * channels as u32 * bits_per_sample as u32 / 8;
        let block_align = channels * bits_per_sample / 8;
        let data_size = (pcm_samples.len() * 2) as u32;
        let mut info_buf = Vec::new();
        if !info_chunks.is_empty() {
            info_buf.extend_from_slice(b"INFO");
            for &(key, value) in info_chunks {
                let val_bytes = value.as_bytes();
                let padded_len = ((val_bytes.len() + 2) & !1) as u32;
                info_buf.extend_from_slice(key.as_bytes());
                info_buf.extend_from_slice(&padded_len.to_le_bytes());
                info_buf.extend_from_slice(val_bytes);
                info_buf.push(0);
                if (val_bytes.len() + 1) % 2 != 0 {
                    info_buf.push(0);
                }
            }
        }
        let list_chunk_size = if info_buf.is_empty() {
            0
        } else {
            8 + info_buf.len() as u32
        };
        let riff_size = 4 + (8 + 16) + list_chunk_size + (8 + data_size);
        let mut buf = Vec::with_capacity((riff_size + 8) as usize);
        buf.extend_from_slice(b"RIFF");
        buf.extend_from_slice(&riff_size.to_le_bytes());
        buf.extend_from_slice(b"WAVE");
        buf.extend_from_slice(b"fmt ");
        buf.extend_from_slice(&16u32.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&channels.to_le_bytes());
        buf.extend_from_slice(&sample_rate.to_le_bytes());
        buf.extend_from_slice(&byte_rate.to_le_bytes());
        buf.extend_from_slice(&block_align.to_le_bytes());
        buf.extend_from_slice(&bits_per_sample.to_le_bytes());
        if !info_buf.is_empty() {
            buf.extend_from_slice(b"LIST");
            buf.extend_from_slice(&(info_buf.len() as u32).to_le_bytes());
            buf.extend_from_slice(&info_buf);
        }
        buf.extend_from_slice(b"data");
        buf.extend_from_slice(&data_size.to_le_bytes());
        for &s in pcm_samples {
            buf.extend_from_slice(&s.to_le_bytes());
        }
        buf
    }

    fn build_mp4_box(box_type: &[u8; 4], payload: &[u8]) -> Vec<u8> {
        let size = (8 + payload.len()) as u32;
        let mut out = Vec::with_capacity(size as usize);
        out.extend_from_slice(&size.to_be_bytes());
        out.extend_from_slice(box_type);
        out.extend_from_slice(payload);
        out
    }

    fn build_m4a_with_ilst_tool(tool_value: &str) -> Vec<u8> {
        let mut ftyp_payload = Vec::new();
        ftyp_payload.extend_from_slice(b"M4A ");
        ftyp_payload.extend_from_slice(&0u32.to_be_bytes());
        ftyp_payload.extend_from_slice(b"M4A ");
        ftyp_payload.extend_from_slice(b"isom");
        let ftyp = build_mp4_box(b"ftyp", &ftyp_payload);

        let mut data_payload = Vec::new();
        data_payload.extend_from_slice(&1u32.to_be_bytes()); // UTF-8 type
        data_payload.extend_from_slice(&0u32.to_be_bytes()); // locale
        data_payload.extend_from_slice(tool_value.as_bytes());
        let data_box = build_mp4_box(b"data", &data_payload);
        let too_box = build_mp4_box(b"\xa9too", &data_box);
        let ilst = build_mp4_box(b"ilst", &too_box);
        let mut meta_payload = vec![0u8; 4]; // FullBox version+flags
        meta_payload.extend_from_slice(&ilst);
        let meta = build_mp4_box(b"meta", &meta_payload);
        let udta = build_mp4_box(b"udta", &meta);
        let moov = build_mp4_box(b"moov", &udta);

        let mut out = Vec::new();
        out.extend_from_slice(&ftyp);
        out.extend_from_slice(&moov);
        out
    }

    #[wasm_bindgen_test]
    fn analyze_audio_detects_suno_id3_mp3() {
        let mut tag = id3::Tag::new();
        tag.add_frame(id3::frame::Comment {
            lang: "eng".into(),
            description: String::new(),
            text: "made with suno".into(),
        });
        let mut mp3 = Vec::new();
        tag.write_to(&mut mp3, id3::Version::Id3v24).unwrap();
        mp3.extend_from_slice(&[0xFF, 0xFB, 0x90, 0x00, 0x00, 0x00]);

        assert_eq!(
            detect_audio_mime(&mp3, Some("track.mp3")),
            Some("audio/mpeg")
        );
        let report = analyze_audio_report(&mp3, Some("track.mp3".to_string()), "audio/mpeg");
        assert_eq!(report.media_type, "audio");
        assert_eq!(report.mime_type, "audio/mpeg");
        assert!(report.ai_generated);
        assert!(report
            .signals
            .iter()
            .any(|s| s.source == "ID3" && s.tool.as_deref() == Some("suno")));
    }

    #[wasm_bindgen_test]
    fn analyze_audio_detects_wav_info_tts_and_spectral_cutoff() {
        let sample_rate = 24_000u32;
        let samples: Vec<i16> = (0..8192)
            .map(|i| {
                let t = i as f64 / sample_rate as f64;
                (16000.0 * (2.0 * std::f64::consts::PI * 1000.0 * t).sin()) as i16
            })
            .collect();
        let wav = build_wav_bytes(1, sample_rate, 16, &[("ISFT", "ElevenLabs TTS")], &samples);

        assert_eq!(
            detect_audio_mime(&wav, Some("voice.wav")),
            Some("audio/wav")
        );
        let report = analyze_audio_report(&wav, Some("voice.wav".to_string()), "audio/wav");
        assert_eq!(report.media_type, "audio");
        assert_eq!(report.mime_type, "audio/wav");
        assert!(report.ai_generated);
        assert!(report
            .signals
            .iter()
            .any(|s| s.source == "WAV" && s.tool.as_deref() == Some("elevenlabs")));
        assert!(report
            .signals
            .iter()
            .any(|s| s.source == "WAV" && s.confidence == "low"));
        assert!(report.signals.iter().any(|s| s.source == "SPEC"));
    }

    #[wasm_bindgen_test]
    fn m4a_routes_as_audio_before_video_mime_detection() {
        let m4a = build_m4a_with_ilst_tool("Suno AI");
        assert_eq!(detect_audio_mime(&m4a, Some("song.m4a")), Some("audio/mp4"));
        assert_eq!(detect_audio_mime(&m4a, None), Some("audio/mp4"));

        let report = analyze_audio_report(&m4a, Some("song.m4a".to_string()), "audio/mp4");
        assert_eq!(report.media_type, "audio");
        assert_eq!(report.mime_type, "audio/mp4");
        assert!(report.ai_generated);
        assert!(report
            .signals
            .iter()
            .any(|s| s.source == "MP4" && s.tool.as_deref() == Some("suno")));

        // Standard MP4 video header must not be misclassified as audio.
        let mut mp4_ftyp = Vec::new();
        mp4_ftyp.extend_from_slice(b"isom");
        mp4_ftyp.extend_from_slice(&0u32.to_be_bytes());
        mp4_ftyp.extend_from_slice(b"isom");
        mp4_ftyp.extend_from_slice(b"avc1");
        let mp4 = build_mp4_box(b"ftyp", &mp4_ftyp);
        assert_eq!(detect_audio_mime(&mp4, Some("clip.mp4")), None);
        assert_eq!(detect_video_mime(&mp4, Some("clip.mp4")), Some("video/mp4"));
    }

    #[wasm_bindgen_test]
    fn visible_watermark_signal_records_frame_timestamp() {
        let hit = VisibleWatermarkHit {
            corner: watermark_core::Corner::BottomRight,
            confidence: watermark_core::WatermarkConfidence::Medium,
            region_mean_luminance: 185.4,
            bright_pixel_ratio: 0.412,
            text_row_fraction: 0.55,
            indicator_count: 3,
            indicators: vec!["bright-corner".to_string()],
            is_known_ai_badge: false,
        };

        let with_ts = browser_signal_from_visible_watermark(hit.clone(), Some(2.5));
        assert!(with_ts
            .details
            .iter()
            .any(|d| d.key == "frame_timestamp" && d.value == "2.5s"));

        let without_ts = browser_signal_from_visible_watermark(hit, None);
        assert!(!without_ts
            .details
            .iter()
            .any(|d| d.key == "frame_timestamp"));
    }

    fn build_ftyp_box(major: &[u8; 4], compat: &[&[u8; 4]]) -> Vec<u8> {
        let mut payload = Vec::new();
        payload.extend_from_slice(major);
        payload.extend_from_slice(&0u32.to_be_bytes());
        for brand in compat {
            payload.extend_from_slice(*brand);
        }
        build_mp4_box(b"ftyp", &payload)
    }

    #[wasm_bindgen_test]
    fn detect_image_mime_sniffs_avif_and_heif_without_routing_to_video() {
        for avif in [
            build_ftyp_box(b"avif", &[b"mif1", b"miaf"]),
            build_ftyp_box(b"avis", &[b"avif", b"mif1"]),
            build_ftyp_box(b"mif1", &[b"avif", b"miaf"]),
        ] {
            assert_eq!(detect_image_mime(&avif), Some("image/avif"));
            assert_eq!(detect_video_mime(&avif, Some("photo.avif")), None);
            assert_eq!(detect_video_mime(&avif, None), None);
        }

        for heif in [
            build_ftyp_box(b"heic", &[b"mif1", b"heic"]),
            build_ftyp_box(b"heix", &[b"mif1", b"heix"]),
            build_ftyp_box(b"hevc", &[b"msf1", b"hevc"]),
            build_ftyp_box(b"hevx", &[b"msf1", b"hevx"]),
            build_ftyp_box(b"mif1", &[b"heic"]),
            build_ftyp_box(b"msf1", &[b"hevc"]),
        ] {
            assert_eq!(detect_image_mime(&heif), Some("image/heif"));
            assert_eq!(detect_video_mime(&heif, Some("photo.heic")), None);
            assert_eq!(detect_video_mime(&heif, None), None);
        }

        let mp4 = build_ftyp_box(b"isom", &[b"isom", b"avc1"]);
        assert_eq!(detect_image_mime(&mp4), None);
        assert_eq!(detect_video_mime(&mp4, Some("clip.mp4")), Some("video/mp4"));
    }

    #[wasm_bindgen_test]
    fn analyze_avif_and_heif_extract_xmp_and_c2pa_signals() {
        const MP4_C2PA_UUID: [u8; 16] = [
            0xD8, 0xFE, 0xC3, 0xD6, 0x1B, 0x0E, 0x48, 0x3C, 0x92, 0x97, 0x58, 0x28, 0x87, 0x7E,
            0xC4, 0x81,
        ];
        let xmp = br#"<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmp:CreatorTool="Adobe Firefly" iptcExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta>"#;

        let mut avif = build_ftyp_box(b"avif", &[b"avif", b"mif1"]);
        let mut uuid_payload = MP4_C2PA_UUID.to_vec();
        uuid_payload.extend_from_slice(
            b"digitalSourceType http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia",
        );
        avif.extend_from_slice(&build_mp4_box(b"uuid", &uuid_payload));
        avif.extend_from_slice(&build_mp4_box(b"free", xmp));

        let avif_report =
            analyze_image_report(&avif, Some("firefly.avif".to_string())).expect("avif report");
        assert_eq!(avif_report.media_type, "image");
        assert_eq!(avif_report.mime_type, "image/avif");
        assert!(avif_report.ai_generated);
        assert!(avif_report.signals.iter().any(|s| s.source == "XMP"));
        assert!(avif_report.signals.iter().any(|s| s.source == "C2PA"));

        let mut heic = build_ftyp_box(b"heic", &[b"mif1", b"heic"]);
        heic.extend_from_slice(&build_mp4_box(b"free", xmp));

        let heic_report =
            analyze_image_report(&heic, Some("iphone.heic".to_string())).expect("heic report");
        assert_eq!(heic_report.media_type, "image");
        assert_eq!(heic_report.mime_type, "image/heif");
        assert!(heic_report.ai_generated);
        assert!(heic_report.signals.iter().any(|s| s.source == "XMP"));
        assert!(verify_c2pa(&heic, "image/heic").is_ok());
    }

    fn build_minimal_pdf_with_xmp(xmp: &[u8]) -> Vec<u8> {
        let mut pdf = b"%PDF-1.7\n".to_vec();
        let off1 = pdf.len();
        pdf.extend_from_slice(
            b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Metadata 3 0 R >>\nendobj\n",
        );
        let off2 = pdf.len();
        pdf.extend_from_slice(b"2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n");
        let off3 = pdf.len();
        pdf.extend_from_slice(
            format!(
                "3 0 obj\n<< /Type /Metadata /Subtype /XML /Length {} >>\nstream\n",
                xmp.len()
            )
            .as_bytes(),
        );
        pdf.extend_from_slice(xmp);
        pdf.extend_from_slice(b"\nendstream\nendobj\n");
        let xref_offset = pdf.len();
        pdf.extend_from_slice(b"xref\n0 4\n0000000000 65535 f \n");
        pdf.extend_from_slice(format!("{off1:010} 00000 n \n").as_bytes());
        pdf.extend_from_slice(format!("{off2:010} 00000 n \n").as_bytes());
        pdf.extend_from_slice(format!("{off3:010} 00000 n \n").as_bytes());
        pdf.extend_from_slice(
            format!("trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n")
                .as_bytes(),
        );
        pdf
    }

    #[wasm_bindgen_test]
    fn analyze_pdf_document_extracts_xmp_and_filename_signals() {
        let xmp = br#"<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmp:CreatorTool="Adobe Firefly" iptcExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta>"#;
        let pdf = build_minimal_pdf_with_xmp(xmp);

        assert_eq!(detect_document_mime(&pdf), Some("application/pdf"));
        assert_eq!(detect_image_mime(&pdf), None);
        assert_eq!(detect_video_mime(&pdf, Some("doc.pdf")), None);

        let report = analyze_document_report(
            &pdf,
            Some("midjourney_deck.pdf".to_string()),
            "application/pdf",
        );
        assert_eq!(report.media_type, "document");
        assert_eq!(report.mime_type, "application/pdf");
        assert!(report.ai_generated);
        assert_eq!(report.provenance.state, "unsigned");
        assert!(report.signals.iter().any(|s| s.source == "XMP"));
        assert!(report
            .signals
            .iter()
            .any(|s| s.source == "FILE" && s.tool.as_deref() == Some("midjourney")));
        assert!(verify_c2pa(&pdf, "application/pdf").is_ok());
    }
}
