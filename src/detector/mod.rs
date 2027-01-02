pub mod audio_spectral;
pub mod c2pa_detector;
pub mod exif;
pub mod filename;
pub mod id3_metadata;
pub mod mp4_metadata;
pub mod png_text;
pub mod visible_watermark;
pub mod watermark;
pub mod wav_metadata;
pub mod xmp;

use serde::Serialize;
use std::path::{Path, PathBuf};

use crate::attribution_core::{
    self, Evidence, SignalView, DETAIL_C2PA_VALIDATION, DETAIL_PRODUCT_ALIAS,
};
pub use crate::attribution_core::{Attribution, AttributionScope, EvidenceKind, EvidenceLevel};
use crate::i18n;
use crate::mp4_metadata_core::CoreConfidence;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Confidence {
    None,
    Low,
    Medium,
    High,
}

impl Confidence {
    /// Localized display string for human output.
    pub fn localized(&self) -> String {
        match self {
            Confidence::None => i18n::t("confidence_none", &[]),
            Confidence::Low => i18n::t("confidence_low", &[]),
            Confidence::Medium => i18n::t("confidence_medium", &[]),
            Confidence::High => i18n::t("confidence_high", &[]),
        }
    }
}

impl From<CoreConfidence> for Confidence {
    fn from(confidence: CoreConfidence) -> Self {
        match confidence {
            CoreConfidence::Low => Confidence::Low,
            CoreConfidence::Medium => Confidence::Medium,
            CoreConfidence::High => Confidence::High,
        }
    }
}

impl std::fmt::Display for Confidence {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.localized())
    }
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SignalSource {
    C2pa,
    Xmp,
    Exif,
    Watermark,
    AudioSpectral,
    Filename,
    Id3Metadata,
    Mp4Metadata,
    PngText,
    WavMetadata,
}

impl SignalSource {
    /// Pixel statistics, spectral analysis and file names are heuristics;
    /// everything else reads declared metadata.
    fn default_evidence(self) -> Evidence {
        match self {
            SignalSource::Watermark | SignalSource::AudioSpectral | SignalSource::Filename => {
                Evidence::heuristic()
            }
            _ => Evidence::unattributed(),
        }
    }
}

impl std::fmt::Display for SignalSource {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SignalSource::C2pa => write!(f, "C2PA"),
            SignalSource::Xmp => write!(f, "XMP"),
            SignalSource::Exif => write!(f, "EXIF"),
            SignalSource::Watermark => write!(f, "WATERMARK"),
            SignalSource::AudioSpectral => write!(f, "SPEC"),
            SignalSource::Filename => write!(f, "FILE"),
            SignalSource::Id3Metadata => write!(f, "ID3"),
            SignalSource::Mp4Metadata => write!(f, "MP4"),
            SignalSource::PngText => write!(f, "PNG"),
            SignalSource::WavMetadata => write!(f, "WAV"),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct Signal {
    pub source: SignalSource,
    pub confidence: Confidence,
    /// Always English — used for JSON serialization.
    pub description: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool: Option<String>,
    /// Specific model / version / series value declared by the file.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    /// Attribution granularity supported by this signal.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scope: Option<AttributionScope>,
    /// Where the evidence was read from (e.g. `c2pa.created.parameters.model_name`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub evidence_field: Option<String>,
    /// The raw value of `evidence_field`, unmodified.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub raw_value: Option<String>,
    /// Declaration vs heuristic.
    pub evidence: EvidenceKind,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub details: Vec<(String, String)>,
    /// Translation key for localized output.
    #[serde(skip)]
    pub msg_key: String,
    /// Translation parameters for localized output.
    #[serde(skip)]
    pub msg_params: Vec<(String, String)>,
}

impl Signal {
    /// Render the localized description for human output.
    pub fn localized_description(&self) -> String {
        if self.msg_key.is_empty() {
            return self.description.clone();
        }
        let params: Vec<(&str, &str)> = self
            .msg_params
            .iter()
            .map(|(k, v)| (k.as_str(), v.as_str()))
            .collect();
        i18n::t(&self.msg_key, &params)
    }

    fn view(&self) -> SignalView<'_> {
        let detail = |name: &str| {
            self.details
                .iter()
                .find(|(key, _)| key == name)
                .map(|(_, value)| value.as_str())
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

/// Builder for creating Signal with both English description and i18n key.
pub struct SignalBuilder {
    source: SignalSource,
    confidence: Confidence,
    msg_key: String,
    msg_params: Vec<(String, String)>,
    tool: Option<String>,
    evidence: Evidence,
    details: Vec<(String, String)>,
}

impl SignalBuilder {
    pub fn new(source: SignalSource, confidence: Confidence, key: &str) -> Self {
        Self {
            source,
            confidence,
            msg_key: key.to_string(),
            msg_params: Vec::new(),
            tool: None,
            evidence: source.default_evidence(),
            details: Vec::new(),
        }
    }

    /// Record what this signal proves and where it was read from.
    pub(crate) fn evidence(mut self, evidence: Evidence) -> Self {
        self.evidence = evidence;
        self
    }

    /// Mark this signal as a heuristic (not a structured declaration).
    pub fn heuristic(self) -> Self {
        self.evidence(Evidence::heuristic())
    }

    pub fn param(mut self, name: &str, value: impl Into<String>) -> Self {
        self.msg_params.push((name.to_string(), value.into()));
        self
    }

    pub fn tool(mut self, tool: impl Into<String>) -> Self {
        self.tool = Some(tool.into());
        self
    }

    pub fn tool_opt(mut self, tool: Option<String>) -> Self {
        self.tool = tool;
        self
    }

    pub fn details(mut self, details: Vec<(String, String)>) -> Self {
        self.details = details;
        self
    }

    pub fn detail(mut self, key: impl Into<String>, value: impl Into<String>) -> Self {
        self.details.push((key.into(), value.into()));
        self
    }

    pub fn build(self) -> Signal {
        let params: Vec<(&str, &str)> = self
            .msg_params
            .iter()
            .map(|(k, v)| (k.as_str(), v.as_str()))
            .collect();
        let description = i18n::t_en(&self.msg_key, &params);
        Signal {
            source: self.source,
            confidence: self.confidence,
            description,
            tool: self.tool,
            model: self.evidence.model,
            scope: self.evidence.scope,
            evidence_field: self.evidence.field,
            raw_value: self.evidence.raw_value,
            evidence: self.evidence.kind,
            details: self.details,
            msg_key: self.msg_key,
            msg_params: self.msg_params,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct FileReport {
    pub path: PathBuf,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mime_type: Option<String>,
    pub signals: Vec<Signal>,
    pub overall_confidence: Confidence,
    /// True when any signal is present. Use `evidence_level` to tell structured
    /// declarations from heuristics.
    pub ai_generated: bool,
    /// Strongest kind of evidence: `declared`, `heuristic` or `none`.
    pub evidence_level: EvidenceLevel,
    /// Finest-grained attribution declared by the file, if any.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attribution: Option<Attribution>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    /// Detected creation software (informational, not AI-related).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub software_info: Vec<(String, String)>,
}

impl FileReport {
    pub fn from_signals(path: PathBuf, mime_type: Option<String>, signals: Vec<Signal>) -> Self {
        let mut report = FileReport {
            path,
            mime_type,
            signals,
            overall_confidence: Confidence::None,
            ai_generated: false,
            evidence_level: EvidenceLevel::None,
            attribution: None,
            error: None,
            software_info: Vec::new(),
        };
        report.recompute();
        report
    }

    /// Recompute the derived fields from `signals` (call after filtering).
    pub fn recompute(&mut self) {
        self.overall_confidence = self
            .signals
            .iter()
            .map(|s| s.confidence)
            .max()
            .unwrap_or(Confidence::None);
        self.ai_generated = self.overall_confidence > Confidence::None;
        (self.evidence_level, self.attribution) =
            attribution_core::summarize(self.signals.iter().map(Signal::view));
    }

    #[deprecated(note = "use `FileReport::new` instead")]
    pub fn from_error(path: PathBuf, error: String) -> Self {
        FileReport {
            path,
            mime_type: None,
            signals: vec![],
            overall_confidence: Confidence::None,
            ai_generated: false,
            evidence_level: EvidenceLevel::None,
            attribution: None,
            error: Some(error),
            software_info: Vec::new(),
        }
    }
}

fn is_isobmff_mime(mime: Option<&str>) -> bool {
    matches!(
        mime,
        Some(
            "video/mp4"
                | "video/quicktime"
                | "audio/mp4"
                | "audio/m4a"
                | "audio/x-m4a"
                | "video/x-m4v"
        )
    )
}

fn is_id3_mime(mime: Option<&str>) -> bool {
    matches!(
        mime,
        Some("audio/mpeg" | "audio/mp3" | "audio/aiff" | "audio/x-aiff")
    )
}

fn is_wav_mime(mime: Option<&str>) -> bool {
    matches!(mime, Some("audio/vnd.wave" | "audio/wav" | "audio/x-wav"))
}

fn is_video_mime(mime: Option<&str>) -> bool {
    mime.map(|m| m.starts_with("video/")).unwrap_or(false)
}

fn is_image_mime(mime: Option<&str>) -> bool {
    mime.map(|m| m.starts_with("image/")).unwrap_or(false)
}

#[cfg(test)]
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
struct DetectorCallCounts {
    mp4: usize,
    id3: usize,
    wav: usize,
    xmp_raw: usize,
    exif: usize,
    audio_spectral: usize,
    image_open: usize,
}

#[cfg(test)]
thread_local! {
    static LAST_CALL_COUNTS: std::cell::Cell<DetectorCallCounts> =
        std::cell::Cell::new(DetectorCallCounts::default());
}

#[cfg(test)]
fn record_call(update: impl FnOnce(&mut DetectorCallCounts)) {
    LAST_CALL_COUNTS.with(|cell| {
        let mut counts = cell.get();
        update(&mut counts);
        cell.set(counts);
    });
}

#[cfg(test)]
fn reset_call_counts() {
    LAST_CALL_COUNTS.with(|cell| cell.set(DetectorCallCounts::default()));
}

#[cfg(test)]
fn last_call_counts() -> DetectorCallCounts {
    LAST_CALL_COUNTS.with(|cell| cell.get())
}

/// Run all detectors on a file and return a combined report.
/// When `deep` is true, also runs pixel-level watermark analysis.
pub fn run_all_detectors(path: &Path, deep: bool) -> FileReport {
    #[cfg(test)]
    reset_call_counts();

    let mime_type = infer::get_from_path(path)
        .ok()
        .flatten()
        .map(|t| t.mime_type().to_string());
    let mime = mime_type.as_deref();

    let mut signals = Vec::new();
    let mut mp4_software = Vec::new();
    let mut container_xmp: Option<(String, crate::aigc_core::MediaKind)> = None;

    // C2PA detector — highest confidence
    match c2pa_detector::detect(path) {
        Ok(sigs) => signals.extend(sigs),
        Err(e) => {
            if std::env::var("AIC_DEBUG").is_ok() {
                eprintln!("  [debug] C2PA: {}", e);
            }
        }
    }

    // MP4 metadata detector (ilst atoms, AIGC labels, SEI watermarks, container XMP + informational software)
    let is_mp4 = is_isobmff_mime(mime) || (mime.is_none() && mp4_metadata::has_ftyp_header(path));
    if is_mp4 {
        #[cfg(test)]
        record_call(|c| c.mp4 += 1);
        match mp4_metadata::detect_with_software(path) {
            Ok(result) => {
                signals.extend(result.signals);
                mp4_software.extend(result.software_info);
                if let Some(xml) = result.xmp_xml {
                    container_xmp = Some((xml, result.media_kind));
                }
            }
            Err(e) => {
                if std::env::var("AIC_DEBUG").is_ok() {
                    eprintln!("  [debug] MP4 Metadata: {}", e);
                }
            }
        }
    }

    // ID3 metadata detector (audio files: MP3/AIFF ID3v2 tags)
    if is_id3_mime(mime) {
        #[cfg(test)]
        record_call(|c| c.id3 += 1);
        match id3_metadata::detect(path) {
            Ok(sigs) => signals.extend(sigs),
            Err(e) => {
                if std::env::var("AIC_DEBUG").is_ok() {
                    eprintln!("  [debug] ID3 Metadata: {}", e);
                }
            }
        }
    }

    // WAV metadata detector (RIFF INFO chunks, _PMX XMP + audio heuristics)
    let is_wav = is_wav_mime(mime);
    if is_wav {
        #[cfg(test)]
        record_call(|c| c.wav += 1);
        match wav_metadata::detect_with_xmp(path) {
            Ok(result) => {
                signals.extend(result.signals);
                if let Some(xml) = result.xmp_xml {
                    container_xmp = Some((xml, crate::aigc_core::MediaKind::Image));
                }
            }
            Err(e) => {
                if std::env::var("AIC_DEBUG").is_ok() {
                    eprintln!("  [debug] WAV Metadata: {}", e);
                }
            }
        }
    }

    // XMP detector (container-aware for ISOBMFF/WAV; raw bounded prefix scan otherwise)
    if is_mp4 || is_wav {
        if let Some((xml, media_kind)) = container_xmp {
            signals.extend(xmp::detect_xml(&xml, media_kind));
        }
    } else {
        #[cfg(test)]
        record_call(|c| c.xmp_raw += 1);
        match xmp::detect(path) {
            Ok(sigs) => signals.extend(sigs),
            Err(e) => {
                if std::env::var("AIC_DEBUG").is_ok() {
                    eprintln!("  [debug] XMP: {}", e);
                }
            }
        }
    }

    // PNG text chunk detector
    if mime == Some("image/png") {
        match png_text::detect(path) {
            Ok(sigs) => signals.extend(sigs),
            Err(e) => {
                if std::env::var("AIC_DEBUG").is_ok() {
                    eprintln!("  [debug] PNG text: {}", e);
                }
            }
        }
    }

    // EXIF detector (images or unknown non-MP4 MIME types)
    let is_image = is_image_mime(mime);
    if !is_mp4 && (is_image || mime.is_none()) {
        #[cfg(test)]
        record_call(|c| c.exif += 1);
        match exif::detect(path) {
            Ok(sigs) => signals.extend(sigs),
            Err(e) => {
                if std::env::var("AIC_DEBUG").is_ok() {
                    eprintln!("  [debug] EXIF: {}", e);
                }
            }
        }
    }

    // Filename pattern detector
    match filename::detect(path) {
        Ok(sigs) => signals.extend(sigs),
        Err(e) => {
            if std::env::var("AIC_DEBUG").is_ok() {
                eprintln!("  [debug] Filename: {}", e);
            }
        }
    }

    // Audio spectral analysis (WAV files — frequency cutoff, spectral flatness)
    if is_wav && (deep || signals.is_empty()) {
        #[cfg(test)]
        record_call(|c| c.audio_spectral += 1);
        match audio_spectral::detect(path) {
            Ok(sigs) => signals.extend(sigs),
            Err(e) => {
                if std::env::var("AIC_DEBUG").is_ok() {
                    eprintln!("  [debug] Audio Spectral: {}", e);
                }
            }
        }
    }

    // Watermark detector — pixel-level analysis
    let is_video = is_video_mime(mime);

    if deep || signals.is_empty() {
        if is_video {
            // Video: extract frames and analyze
            match watermark::detect_video(path) {
                Ok(sigs) => signals.extend(sigs),
                Err(e) => {
                    if std::env::var("AIC_DEBUG").is_ok() {
                        eprintln!("  [debug] Watermark (video): {}", e);
                    }
                }
            }
        } else if is_image {
            // Image: decode once and share between invisible and visible watermark detectors
            #[cfg(test)]
            record_call(|c| c.image_open += 1);
            match image::open(path) {
                Ok(img) => {
                    match watermark::detect_image(&img) {
                        Ok(sigs) => signals.extend(sigs),
                        Err(e) => {
                            if std::env::var("AIC_DEBUG").is_ok() {
                                eprintln!("  [debug] Watermark: {}", e);
                            }
                        }
                    }
                    match visible_watermark::detect_image(&img) {
                        Ok(sigs) => signals.extend(sigs),
                        Err(e) => {
                            if std::env::var("AIC_DEBUG").is_ok() {
                                eprintln!("  [debug] Visible watermark: {}", e);
                            }
                        }
                    }
                }
                Err(e) => {
                    if std::env::var("AIC_DEBUG").is_ok() {
                        eprintln!("  [debug] Watermark image open: {}", e);
                    }
                }
            }
        }
    }

    let mut report = FileReport::from_signals(path.to_path_buf(), mime_type, signals);

    // Attach informational software metadata collected during MP4 pass
    report.software_info.extend(mp4_software);

    report
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgb, RgbImage};

    #[test]
    fn test_mime_gating_on_png_and_jpeg_skips_non_image_detectors_and_decodes_once() {
        let dir = tempfile::tempdir().unwrap();
        let img = RgbImage::from_pixel(256, 256, Rgb([120, 130, 140]));

        let png_path = dir.path().join("sample.png");
        img.save(&png_path).unwrap();
        let report = run_all_detectors(&png_path, true);
        assert_eq!(report.mime_type.as_deref(), Some("image/png"));
        assert_eq!(
            last_call_counts(),
            DetectorCallCounts {
                mp4: 0,
                id3: 0,
                wav: 0,
                xmp_raw: 1,
                exif: 1,
                audio_spectral: 0,
                image_open: 1,
            }
        );

        let jpg_path = dir.path().join("sample.jpg");
        img.save(&jpg_path).unwrap();
        let report = run_all_detectors(&jpg_path, true);
        assert_eq!(report.mime_type.as_deref(), Some("image/jpeg"));
        assert_eq!(
            last_call_counts(),
            DetectorCallCounts {
                mp4: 0,
                id3: 0,
                wav: 0,
                xmp_raw: 1,
                exif: 1,
                audio_spectral: 0,
                image_open: 1,
            }
        );
    }

    #[test]
    fn test_minimal_ftyp_mp4_matches_via_fallback_and_parses_once() {
        let dir = tempfile::tempdir().unwrap();
        let mp4_path = dir.path().join("minimal.bin");

        let mut data = Vec::new();
        // Minimal ftyp box with custom brand so infer may return None or video/mp4
        let ftyp_payload = b"test\0\0\0\0test";
        data.extend_from_slice(&((8 + ftyp_payload.len()) as u32).to_be_bytes());
        data.extend_from_slice(b"ftyp");
        data.extend_from_slice(ftyp_payload);
        let mdat_payload = b"prefix kling-ai suffix";
        data.extend_from_slice(&((8 + mdat_payload.len()) as u32).to_be_bytes());
        data.extend_from_slice(b"mdat");
        data.extend_from_slice(mdat_payload);
        std::fs::write(&mp4_path, &data).unwrap();

        let report = run_all_detectors(&mp4_path, false);
        assert!(report.ai_generated);
        assert!(report
            .signals
            .iter()
            .any(|s| s.tool.as_deref() == Some("kling")));
        assert_eq!(
            last_call_counts(),
            DetectorCallCounts {
                mp4: 1,
                id3: 0,
                wav: 0,
                xmp_raw: 0,
                exif: 0,
                audio_spectral: 0,
                image_open: 0,
            }
        );
    }

    #[test]
    fn test_isobmff_mime_types() {
        for mime in [
            "video/mp4",
            "video/quicktime",
            "audio/mp4",
            "audio/m4a",
            "audio/x-m4a",
            "video/x-m4v",
        ] {
            assert!(is_isobmff_mime(Some(mime)), "expected ISOBMFF: {}", mime);
        }
        assert!(!is_isobmff_mime(Some("image/jpeg")));
        assert!(!is_isobmff_mime(Some("image/png")));
        assert!(!is_isobmff_mime(None));
    }

    #[test]
    fn test_non_image_containers_skip_exif_and_raw_xmp() {
        let dir = tempfile::tempdir().unwrap();

        // 1. MP4 with trailing XMP uuid box: detects XMP via container parser, skips exif and raw xmp::detect
        let mp4_path = dir.path().join("clip.mp4");
        let xmp_xml = r#"<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description xmp:CreatorTool="Runway Gen-3"/></rdf:RDF></x:xmpmeta>"#;
        let xmp_uuid: [u8; 16] = [
            0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3,
            0xaf, 0xac,
        ];
        let mut mp4 = Vec::new();
        let ftyp_payload = b"isom\0\0\0\0isommp42";
        mp4.extend_from_slice(&((8 + ftyp_payload.len()) as u32).to_be_bytes());
        mp4.extend_from_slice(b"ftyp");
        mp4.extend_from_slice(ftyp_payload);
        let mut uuid_payload = xmp_uuid.to_vec();
        uuid_payload.extend_from_slice(xmp_xml.as_bytes());
        mp4.extend_from_slice(&((8 + uuid_payload.len()) as u32).to_be_bytes());
        mp4.extend_from_slice(b"uuid");
        mp4.extend_from_slice(&uuid_payload);
        std::fs::write(&mp4_path, &mp4).unwrap();

        let mp4_report = run_all_detectors(&mp4_path, false);
        assert_eq!(mp4_report.mime_type.as_deref(), Some("video/mp4"));
        assert!(mp4_report
            .signals
            .iter()
            .any(|s| matches!(s.source, SignalSource::Xmp) && s.tool.as_deref() == Some("runway")));
        assert_eq!(
            last_call_counts(),
            DetectorCallCounts {
                mp4: 1,
                id3: 0,
                wav: 0,
                xmp_raw: 0,
                exif: 0,
                audio_spectral: 0,
                image_open: 0,
            }
        );

        // 2. WAV with _PMX XMP chunk: detects XMP via container parser, skips exif and raw xmp::detect
        let wav_path = dir.path().join("voice.wav");
        let wav_xmp = r#"<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description xmp:CreatorTool="Suno AI"/></rdf:RDF></x:xmpmeta>"#;
        let wav_xmp_bytes = wav_xmp.as_bytes();
        let data_size = 64u32;
        let pmx_padded = ((wav_xmp_bytes.len() + 1) & !1) as u32;
        let riff_size = 4 + (8 + 16) + (8 + data_size) + (8 + pmx_padded);
        let mut wav = Vec::new();
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&riff_size.to_le_bytes());
        wav.extend_from_slice(b"WAVE");
        wav.extend_from_slice(b"fmt ");
        wav.extend_from_slice(&16u32.to_le_bytes());
        wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
        wav.extend_from_slice(&2u16.to_le_bytes()); // stereo
        wav.extend_from_slice(&44100u32.to_le_bytes());
        wav.extend_from_slice(&(44100u32 * 4).to_le_bytes());
        wav.extend_from_slice(&4u16.to_le_bytes());
        wav.extend_from_slice(&16u16.to_le_bytes());
        wav.extend_from_slice(b"data");
        wav.extend_from_slice(&data_size.to_le_bytes());
        wav.resize(wav.len() + data_size as usize, 0);
        wav.extend_from_slice(b"_PMX");
        wav.extend_from_slice(&(wav_xmp_bytes.len() as u32).to_le_bytes());
        wav.extend_from_slice(wav_xmp_bytes);
        if wav_xmp_bytes.len() % 2 != 0 {
            wav.push(0);
        }
        std::fs::write(&wav_path, &wav).unwrap();

        let wav_report = run_all_detectors(&wav_path, false);
        assert_eq!(wav_report.mime_type.as_deref(), Some("audio/x-wav"));
        assert!(wav_report
            .signals
            .iter()
            .any(|s| matches!(s.source, SignalSource::Xmp) && s.tool.as_deref() == Some("suno")));
        assert_eq!(
            last_call_counts(),
            DetectorCallCounts {
                mp4: 0,
                id3: 0,
                wav: 1,
                xmp_raw: 0,
                exif: 0,
                audio_spectral: 0,
                image_open: 0,
            }
        );

        // 3. Unknown MIME (non-ftyp): still runs exif::detect and raw xmp::detect
        let unknown_path = dir.path().join("unknown.dat");
        std::fs::write(&unknown_path, b"plain arbitrary bytes").unwrap();
        let unknown_report = run_all_detectors(&unknown_path, false);
        assert_eq!(unknown_report.mime_type, None);
        assert_eq!(
            last_call_counts(),
            DetectorCallCounts {
                mp4: 0,
                id3: 0,
                wav: 0,
                xmp_raw: 1,
                exif: 1,
                audio_spectral: 0,
                image_open: 0,
            }
        );
    }
}
