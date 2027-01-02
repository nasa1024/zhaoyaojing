use exif::{In, Reader, Tag, Value};
use std::io::{BufRead, Cursor, Seek};

use crate::{
    aigc_core::{self, AigcLabel, LabelAttribution, MediaKind},
    attribution_core::{AttributionScope, Evidence},
    known_tools, png_text_core,
};

pub(crate) const MAX_XMP_SCAN_BYTES: usize = 10 * 1_048_576;
const XMP_SCAN_LIMIT: usize = MAX_XMP_SCAN_BYTES;

/// IPTC DigitalSourceType URIs/names that indicate AI generation.
pub(crate) const AI_SOURCE_TYPES: &[(&str, &str)] = &[
    ("trainedAlgorithmicMedia", "trainedAlgorithmicMedia"),
    (
        "compositeWithTrainedAlgorithmicMedia",
        "compositeWithTrainedAlgorithmicMedia",
    ),
    ("algorithmicMedia", "algorithmicMedia"),
    ("compositeSynthetic", "compositeSynthetic"),
    ("dataDrivenMedia", "dataDrivenMedia"),
    ("trainedAlgorithmicData", "trainedAlgorithmicData"),
];

/// XMP property names we search for in the raw XML.
pub(crate) const XMP_AI_PROPERTIES: &[&str] = &[
    "DigitalSourceType",
    "AISystemUsed",
    "AISystemVersionUsed",
    "AIPromptInformation",
    "CreatorTool",
    "Credit",
];

/// TC260 AIGC implicit-label namespace (GB 45438-2025).
const TC260_AIGC_NS: &str = "http://www.tc260.org.cn/ns/AIGC/1.0/";

/// Camera-specific EXIF tags that real photos typically have.
pub(crate) const CAMERA_TAGS: &[Tag] = &[
    Tag::Make,
    Tag::Model,
    Tag::LensModel,
    Tag::FocalLength,
    Tag::FNumber,
    Tag::ExposureTime,
    Tag::PhotographicSensitivity,
    Tag::Flash,
    Tag::MeteringMode,
    Tag::WhiteBalance,
];

/// PNG text chunk keywords inspected for AI tool references.
pub(crate) const PNG_RELEVANT_KEYWORDS: &[&str] = &[
    "Software",
    "Comment",
    "Description",
    "Source",
    "Author",
    "parameters",
    "prompt",
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum XmpHit {
    AigcLabel {
        value: String,
        produce_id: Option<String>,
        attribution: LabelAttribution,
    },
    DigitalSourceType {
        source_type: &'static str,
        value: String,
    },
    AiSystemUsed {
        value: String,
        tool: Option<String>,
    },
    AiPromptInformation {
        value: String,
    },
    CreatorTool {
        value: String,
        tool: String,
    },
    Credit {
        value: String,
        tool: String,
    },
}

impl XmpHit {
    pub(crate) fn evidence(&self) -> Evidence {
        let provider =
            |field: &str, value: &str| Evidence::declared(AttributionScope::Provider, field, value);
        match self {
            XmpHit::AigcLabel { attribution, .. } => attribution.evidence("XMP.TC260.AIGC"),
            XmpHit::DigitalSourceType { value, .. } => {
                Evidence::declared(AttributionScope::AiOnly, "XMP.DigitalSourceType", value)
            }
            XmpHit::AiSystemUsed { value, tool } => Evidence {
                scope: tool.as_ref().map(|_| AttributionScope::Provider),
                ..provider("XMP.AISystemUsed", value)
            },
            XmpHit::AiPromptInformation { .. } => Evidence::unattributed(),
            XmpHit::CreatorTool { value, .. } => provider("XMP.CreatorTool", value),
            XmpHit::Credit { value, .. } => provider("XMP.Credit", value),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum ExifHit {
    Software {
        value: String,
        tool: String,
    },
    MakeOrModel {
        tag: String,
        value: String,
        tool: String,
    },
    TextReferencesAi {
        tag: String,
        value: String,
        tool: String,
    },
    AigcLabel {
        tag: String,
        value: String,
        attribution: LabelAttribution,
    },
    ArtistHash {
        value: String,
    },
    NoCameraTags,
}

impl ExifHit {
    pub(crate) fn evidence(&self) -> Evidence {
        match self {
            ExifHit::Software { value, .. } => {
                Evidence::declared(AttributionScope::Provider, "EXIF.Software", value)
            }
            ExifHit::MakeOrModel { tag, value, .. } => {
                Evidence::declared(AttributionScope::Provider, format!("EXIF.{tag}"), value)
            }
            // Free text may mention a tool without having been made by it.
            ExifHit::TextReferencesAi { .. } => Evidence::unattributed(),
            ExifHit::AigcLabel {
                tag, attribution, ..
            } => attribution.evidence(&format!("EXIF.{tag}.AIGC")),
            ExifHit::ArtistHash { .. } | ExifHit::NoCameraTags => Evidence::heuristic(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct PngTextHit {
    pub keyword: String,
    pub value: String,
    pub tool: String,
}

pub(crate) fn find_subsequence(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() {
        return Some(0);
    }
    memchr::memmem::find(haystack, needle)
}

pub(crate) fn truncate_chars(text: &str, max: usize) -> String {
    let mut chars = text.chars();
    let truncated: String = chars.by_ref().take(max).collect();
    if chars.next().is_none() {
        text.to_string()
    } else {
        format!("{}...", truncated)
    }
}

const XMP_PATTERNS: [(&[u8], &[u8]); 3] = [
    (b"<x:xmpmeta", b"</x:xmpmeta>"),
    (b"<xmpmeta", b"</xmpmeta>"),
    (b"<rdf:RDF", b"</rdf:RDF>"),
];

fn slice_valid_xmp(data: &[u8], start: usize, end_tag: &[u8]) -> Option<String> {
    let relative_end = find_subsequence(&data[start..], end_tag)?;
    let xml_end = start + relative_end + end_tag.len();
    std::str::from_utf8(&data[start..xml_end])
        .ok()
        .map(str::to_string)
}

/// Extract raw XMP XML from a file's bytes.
pub(crate) fn extract_xmp_xml(data: &[u8]) -> Option<String> {
    for (start_tag, end_tag) in XMP_PATTERNS {
        if let Some(start) = memchr::memmem::find(data, start_tag) {
            if let Some(xml) = slice_valid_xmp(data, start, end_tag) {
                return Some(xml);
            }
        }
    }

    None
}

pub(crate) fn extract_xmp_property(xml: &str, prop_name: &str) -> Option<String> {
    for prefix in ["Iptc4xmpExt:", "xmp:", "dc:", "photoshop:", ""] {
        let open_tag = format!("<{}{}", prefix, prop_name);
        if let Some(start) = xml.find(&open_tag) {
            let after_tag = &xml[start + open_tag.len()..];
            if let Some(gt_pos) = after_tag.find('>') {
                let content_start = gt_pos + 1;
                let close_tag = format!("</{}{}>", prefix, prop_name);
                if let Some(end_pos) = after_tag.find(&close_tag) {
                    if end_pos > content_start {
                        let value = after_tag[content_start..end_pos].trim();
                        if !value.is_empty() {
                            return Some(value.to_string());
                        }
                    }
                }
            }
        }
    }

    for prefix in ["Iptc4xmpExt:", "xmp:", "dc:", "photoshop:", ""] {
        let attr = format!("{}{}=\"", prefix, prop_name);
        if let Some(start) = xml.find(&attr) {
            let value_start = start + attr.len();
            if let Some(end) = xml[value_start..].find('"') {
                let value = &xml[value_start..value_start + end];
                if !value.is_empty() {
                    return Some(value.to_string());
                }
            }
        }
    }

    None
}

/// Prefixes bound to `namespace` through `xmlns:prefix="namespace"`.
fn namespace_prefixes<'a>(xml: &'a str, namespace: &str) -> Vec<&'a str> {
    let mut prefixes = Vec::new();
    for declaration in xml.split("xmlns:").skip(1) {
        let Some((prefix, value)) = declaration.split_once('=') else {
            continue;
        };
        let (prefix, value) = (prefix.trim(), value.trim_start());
        let bound = value.strip_prefix(['"', '\'']).is_some_and(|rest| {
            rest.strip_prefix(namespace)
                .is_some_and(|end| end.starts_with(&value[..1]))
        });
        if bound && !prefix.is_empty() && !prefixes.contains(&prefix) {
            prefixes.push(prefix);
            // Real packets bind it once.
            if prefixes.len() == 4 {
                break;
            }
        }
    }
    prefixes
}

/// Read the TC260 `AIGC` property, as element text or attribute, for any prefix
/// bound to the TC260 namespace.
pub(crate) fn extract_tc260_aigc(xml: &str) -> Option<String> {
    namespace_prefixes(xml, TC260_AIGC_NS)
        .into_iter()
        .find_map(|prefix| {
            let element = xml_element_text(xml, &format!("{prefix}:AIGC"));
            let attribute = || {
                ['"', '\''].into_iter().find_map(|quote| {
                    let (_, value) = xml.split_once(&format!("{prefix}:AIGC={quote}"))?;
                    value.split_once(quote).map(|(value, _)| value)
                })
            };
            element.or_else(attribute)
        })
        .map(unescape_xml)
}

/// Text of the first non-empty `<name>` element.
fn xml_element_text<'a>(xml: &'a str, name: &str) -> Option<&'a str> {
    let (open, close) = (format!("<{name}"), format!("</{name}>"));
    let mut rest = xml;
    while let Some((_, after)) = rest.split_once(&open) {
        if after.starts_with(|c: char| c == '>' || c.is_whitespace()) {
            let (_, content) = after.split_once('>')?;
            let (text, _) = content.split_once(&close)?;
            if !text.trim().is_empty() {
                return Some(text.trim());
            }
        }
        rest = after;
    }
    None
}

/// Decode XML character references and the five predefined entities.
fn unescape_xml(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some((before, after)) = rest.split_once('&') {
        out.push_str(before);
        // The longest valid reference is `#x10FFFF;`.
        let reference = after
            .char_indices()
            .take(9)
            .find(|(_, c)| *c == ';')
            .and_then(|(end, _)| Some((decode_xml_reference(&after[..end])?, end + 1)));
        match reference {
            Some((c, len)) => {
                out.push(c);
                rest = &after[len..];
            }
            None => {
                out.push('&');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

fn decode_xml_reference(name: &str) -> Option<char> {
    Some(match name {
        "quot" => '"',
        "apos" => '\'',
        "amp" => '&',
        "lt" => '<',
        "gt" => '>',
        _ => {
            let digits = name.strip_prefix('#')?;
            let code = match digits.strip_prefix(['x', 'X']) {
                Some(hex) => u32::from_str_radix(hex, 16),
                None => digits.parse(),
            };
            char::from_u32(code.ok()?)?
        }
    })
}

/// Detect AI signals from an already-extracted XMP XML packet.
pub(crate) fn detect_xmp_xml(xml: &str, media_kind: MediaKind) -> Vec<XmpHit> {
    let mut hits = Vec::new();

    if let Some(value) = extract_tc260_aigc(xml) {
        if let Some(label) = aigc_core::parse(&value).filter(AigcLabel::is_ai) {
            hits.push(XmpHit::AigcLabel {
                value,
                attribution: aigc_core::attribute(&label, media_kind),
                produce_id: label.produce_id,
            });
        }
    }

    if let Some(value) = extract_xmp_property(xml, "DigitalSourceType") {
        for &(name, pattern) in AI_SOURCE_TYPES {
            if value.contains(pattern) {
                hits.push(XmpHit::DigitalSourceType {
                    source_type: name,
                    value,
                });
                break;
            }
        }
    }

    if let Some(value) = extract_xmp_property(xml, "AISystemUsed") {
        let tool = known_tools::match_ai_tool(&value).map(|s| s.to_string());
        hits.push(XmpHit::AiSystemUsed { value, tool });
    }

    if let Some(value) = extract_xmp_property(xml, "AIPromptInformation") {
        hits.push(XmpHit::AiPromptInformation { value });
    }

    if let Some(value) = extract_xmp_property(xml, "CreatorTool") {
        if let Some(tool_name) = known_tools::match_ai_tool(&value) {
            hits.push(XmpHit::CreatorTool {
                value,
                tool: tool_name.to_string(),
            });
        }
    }

    if let Some(value) = extract_xmp_property(xml, "Credit") {
        if let Some(tool_name) = known_tools::match_ai_tool(&value) {
            hits.push(XmpHit::Credit {
                value,
                tool: tool_name.to_string(),
            });
        }
    }

    hits
}

/// Detect AI signals from XMP/IPTC metadata embedded in raw bytes.
pub(crate) fn detect_xmp(data: &[u8]) -> Vec<XmpHit> {
    let search_data = if data.len() > XMP_SCAN_LIMIT {
        &data[..XMP_SCAN_LIMIT]
    } else {
        data
    };

    let Some(xml) = extract_xmp_xml(search_data) else {
        return Vec::new();
    };

    detect_xmp_xml(&xml, MediaKind::sniff(data))
}

/// Dump known XMP AI properties from raw bytes.
#[allow(dead_code)]
pub(crate) fn dump_xmp_properties(data: &[u8]) -> Vec<(String, String)> {
    let search_data = if data.len() > XMP_SCAN_LIMIT {
        &data[..XMP_SCAN_LIMIT]
    } else {
        data
    };

    let Some(xml) = extract_xmp_xml(search_data) else {
        return Vec::new();
    };

    let mut props = Vec::new();
    if let Some(value) = extract_tc260_aigc(&xml) {
        props.push(("TC260 AIGC".to_string(), value));
    }
    for &prop_name in XMP_AI_PROPERTIES {
        if let Some(value) = extract_xmp_property(&xml, prop_name) {
            props.push((prop_name.to_string(), value));
        }
    }
    props
}

/// Decode an EXIF field to text. ASCII values are decoded here because their
/// display form escapes quotes and non-ASCII bytes, which breaks JSON labels
/// and Chinese tool names. For UserComment (Undefined type), the first 8 bytes
/// are a character code identifier and are skipped.
pub(crate) fn decode_exif_field_text(field: &exif::Field) -> String {
    let bytes = match field.value {
        Value::Ascii(ref parts) => parts.join(b", ".as_slice()),
        Value::Undefined(ref bytes, _) if bytes.len() > 8 => bytes[8..].to_vec(),
        _ => return field.display_value().to_string(),
    };
    match String::from_utf8(bytes) {
        Ok(text) => text.trim_end_matches('\0').to_string(),
        Err(_) => field.display_value().to_string(),
    }
}

/// Detect AI signals from EXIF metadata in raw bytes.
#[allow(dead_code)]
pub(crate) fn detect_exif(data: &[u8]) -> Vec<ExifHit> {
    let mut cursor = Cursor::new(data);
    detect_exif_from_reader(&mut cursor)
}

/// Detect AI signals from an already-parsed `exif::Exif` container.
pub(crate) fn detect_exif_parsed(exif: &exif::Exif) -> Vec<ExifHit> {
    let mut hits = Vec::new();
    let mut software_matched = false;

    if let Some(field) = exif.get_field(Tag::Software, In::PRIMARY) {
        let value = decode_exif_field_text(field);
        if let Some(tool_name) = known_tools::match_ai_tool(&value) {
            hits.push(ExifHit::Software {
                value,
                tool: tool_name.to_string(),
            });
            software_matched = true;
        }
    }

    for tag in [Tag::Make, Tag::Model] {
        if let Some(field) = exif.get_field(tag, In::PRIMARY) {
            let value = decode_exif_field_text(field);
            if let Some(tool_name) = known_tools::match_ai_tool(&value) {
                hits.push(ExifHit::MakeOrModel {
                    tag: tag.to_string(),
                    value,
                    tool: tool_name.to_string(),
                });
                software_matched = true;
            }
        }
    }

    for tag in [Tag::ImageDescription, Tag::UserComment] {
        if let Some(field) = exif.get_field(tag, In::PRIMARY) {
            let raw_val = decode_exif_field_text(field);
            let value = raw_val.replace('"', "");
            // Labels first: they are structured, and a producer or ID in them
            // may contain a tool name.
            if let Some(label) = aigc_core::parse(&raw_val).filter(AigcLabel::is_ai) {
                hits.push(ExifHit::AigcLabel {
                    tag: tag.to_string(),
                    value,
                    attribution: aigc_core::attribute(&label, MediaKind::Image),
                });
                software_matched = true;
            } else if let Some(tool_name) = known_tools::match_ai_tool(&value) {
                hits.push(ExifHit::TextReferencesAi {
                    tag: tag.to_string(),
                    value,
                    tool: tool_name.to_string(),
                });
                software_matched = true;
            }
        }
    }

    if let Some(field) = exif.get_field(Tag::Artist, In::PRIMARY) {
        let value = decode_exif_field_text(field);
        let is_hex_hash =
            value.len() >= 32 && value.chars().all(|c| c.is_ascii_hexdigit() || c == '-');
        if is_hex_hash {
            hits.push(ExifHit::ArtistHash { value });
            software_matched = true;
        }
    }

    if software_matched {
        let camera_tag_count = CAMERA_TAGS
            .iter()
            .filter(|&&tag| exif.get_field(tag, In::PRIMARY).is_some())
            .count();
        if camera_tag_count == 0 {
            hits.push(ExifHit::NoCameraTags);
        }
    }

    hits
}

/// Detect AI signals from EXIF metadata read from a buffered seekable stream.
pub(crate) fn detect_exif_from_reader<R: BufRead + Seek>(reader: &mut R) -> Vec<ExifHit> {
    let exif = match Reader::new().read_from_container(reader) {
        Ok(exif) => exif,
        Err(_) => return Vec::new(),
    };

    detect_exif_parsed(&exif)
}

/// Detect AI tool references in already-parsed PNG text chunks (`tEXt`, `zTXt`, `iTXt`).
pub(crate) fn detect_png_text_chunks(chunks: &[png_text_core::PngTextChunk]) -> Vec<PngTextHit> {
    let mut hits = Vec::new();
    for chunk in chunks {
        let is_relevant = PNG_RELEVANT_KEYWORDS
            .iter()
            .any(|entry| chunk.keyword.eq_ignore_ascii_case(entry));
        if !is_relevant {
            continue;
        }
        if let Some(tool_name) = known_tools::match_ai_tool(&chunk.value) {
            hits.push(PngTextHit {
                keyword: chunk.keyword.clone(),
                value: chunk.value.clone(),
                tool: tool_name.to_string(),
            });
        }
    }
    hits
}

/// Detect AI tool references in PNG text chunks (`tEXt`, `zTXt`, `iTXt`).
pub(crate) fn detect_png_text(bytes: &[u8]) -> Vec<PngTextHit> {
    if bytes.len() < 8 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" {
        return Vec::new();
    }
    let (chunks, _) = png_text_core::parse_png_text_chunks(bytes);
    detect_png_text_chunks(&chunks)
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::{write::ZlibEncoder, Compression};
    use std::io::Write;

    fn png_chunk(chunk_type: &[u8; 4], data: &[u8]) -> Vec<u8> {
        let mut out = Vec::new();
        out.extend_from_slice(&(data.len() as u32).to_be_bytes());
        out.extend_from_slice(chunk_type);
        out.extend_from_slice(data);
        out.extend_from_slice(&[0, 0, 0, 0]); // CRC placeholder
        out
    }

    fn build_png(chunks: &[(&[u8; 4], Vec<u8>)]) -> Vec<u8> {
        let mut out = b"\x89PNG\r\n\x1a\n".to_vec();
        for (chunk_type, data) in chunks {
            out.extend_from_slice(&png_chunk(chunk_type, data));
        }
        out.extend_from_slice(&png_chunk(b"IEND", &[]));
        out
    }

    fn zlib_compress(text: &str) -> Vec<u8> {
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(text.as_bytes()).unwrap();
        encoder.finish().unwrap()
    }

    /// JPEG with one ASCII ImageDescription in IFD0.
    fn build_minimal_jpeg_with_image_description(text: &str) -> Vec<u8> {
        let mut tiff = b"II".to_vec();
        tiff.extend_from_slice(&42u16.to_le_bytes());
        tiff.extend_from_slice(&8u32.to_le_bytes()); // IFD0 offset
        tiff.extend_from_slice(&1u16.to_le_bytes());
        tiff.extend_from_slice(&0x010Eu16.to_le_bytes()); // ImageDescription
        tiff.extend_from_slice(&2u16.to_le_bytes()); // ASCII
        tiff.extend_from_slice(&(text.len() as u32 + 1).to_le_bytes());
        tiff.extend_from_slice(&26u32.to_le_bytes()); // value offset
        tiff.extend_from_slice(&0u32.to_le_bytes()); // next IFD
        tiff.extend_from_slice(text.as_bytes());
        tiff.push(0);
        jpeg_with_tiff(&tiff)
    }

    fn jpeg_with_tiff(tiff: &[u8]) -> Vec<u8> {
        let mut app1_body = b"Exif\0\0".to_vec();
        app1_body.extend_from_slice(tiff);
        let mut jpeg = vec![0xFF, 0xD8, 0xFF, 0xE1];
        jpeg.extend_from_slice(&((app1_body.len() + 2) as u16).to_be_bytes());
        jpeg.extend_from_slice(&app1_body);
        jpeg.extend_from_slice(&[0xFF, 0xD9]);
        jpeg
    }

    fn build_minimal_jpeg_with_exif_user_comment(comment_payload: &[u8]) -> Vec<u8> {
        // Build a minimal TIFF little-endian structure inside JPEG APP1 Exif segment:
        // IFD0: 1 entry (ExifIFDPointer = 0x8769) -> offset 26
        // ExifIFD: 1 entry (UserComment = 0x9286, UNDEFINED) -> offset 44
        let mut tiff = Vec::new();
        tiff.extend_from_slice(b"II"); // little-endian
        tiff.extend_from_slice(&42u16.to_le_bytes());
        tiff.extend_from_slice(&8u32.to_le_bytes()); // IFD0 offset

        // IFD0 at offset 8 (2 + 12 + 4 = 18 bytes -> ends at 26)
        tiff.extend_from_slice(&1u16.to_le_bytes());
        tiff.extend_from_slice(&0x8769u16.to_le_bytes()); // ExifIFDPointer
        tiff.extend_from_slice(&4u16.to_le_bytes()); // LONG
        tiff.extend_from_slice(&1u32.to_le_bytes());
        tiff.extend_from_slice(&26u32.to_le_bytes()); // ExifIFD offset
        tiff.extend_from_slice(&0u32.to_le_bytes()); // next IFD

        // ExifIFD at offset 26 (2 + 12 + 4 = 18 bytes -> ends at 44)
        tiff.extend_from_slice(&1u16.to_le_bytes());
        tiff.extend_from_slice(&0x9286u16.to_le_bytes()); // UserComment
        tiff.extend_from_slice(&7u16.to_le_bytes()); // UNDEFINED
        tiff.extend_from_slice(&(comment_payload.len() as u32).to_le_bytes());
        tiff.extend_from_slice(&44u32.to_le_bytes()); // value offset
        tiff.extend_from_slice(&0u32.to_le_bytes()); // next IFD

        // UserComment bytes at offset 44
        tiff.extend_from_slice(comment_payload);
        jpeg_with_tiff(&tiff)
    }

    #[test]
    fn test_extract_xmp_and_detect() {
        let xml = concat!(
            r#"<x:xmpmeta xmlns:x="adobe:ns:meta/">"#,
            r#"<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">"#,
            r#"<rdf:Description Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" "#,
            r#"xmp:CreatorTool="Adobe Firefly" photoshop:Credit="Made with Google AI">"#,
            r#"<Iptc4xmpExt:AISystemUsed>Midjourney v6</Iptc4xmpExt:AISystemUsed>"#,
            r#"<Iptc4xmpExt:AIPromptInformation>A sunset over mountains</Iptc4xmpExt:AIPromptInformation>"#,
            r#"</rdf:Description></rdf:RDF></x:xmpmeta>"#
        );
        let mut bytes = b"leading binary\x00\xff".to_vec();
        bytes.extend_from_slice(xml.as_bytes());
        bytes.extend_from_slice(b"trailing");

        assert_eq!(extract_xmp_xml(&bytes).as_deref(), Some(xml));

        let props = dump_xmp_properties(&bytes);
        assert_eq!(props.len(), 5);
        assert_eq!(props[0].0, "DigitalSourceType");
        assert_eq!(props[1].0, "AISystemUsed");
        assert_eq!(props[2].0, "AIPromptInformation");
        assert_eq!(props[3].0, "CreatorTool");
        assert_eq!(props[4].0, "Credit");

        let hits = detect_xmp(&bytes);
        assert_eq!(hits.len(), 5);
        assert!(matches!(
            &hits[0],
            XmpHit::DigitalSourceType {
                source_type: "trainedAlgorithmicMedia",
                ..
            }
        ));
        assert!(matches!(
            &hits[1],
            XmpHit::AiSystemUsed {
                value,
                tool: Some(tool),
            } if value == "Midjourney v6" && tool == "midjourney"
        ));
        assert!(matches!(
            &hits[2],
            XmpHit::AiPromptInformation { value } if value == "A sunset over mountains"
        ));
        assert!(matches!(
            &hits[3],
            XmpHit::CreatorTool { tool, .. } if tool == "adobe firefly"
        ));
        assert!(matches!(
            &hits[4],
            XmpHit::Credit { tool, .. } if tool == "google ai"
        ));
    }

    #[test]
    fn test_exif_aigc_label() {
        let json = r#"{"AIGC":{"Label":"1","ContentProducer":"001191110000802100433B999","ProduceID":"kling-abc"}}"#;
        let mut payload = b"ASCII\0\0\0".to_vec();
        payload.extend_from_slice(json.as_bytes());

        // The label wins over the tool name inside its ProduceID, and is read
        // from the ASCII ImageDescription as well.
        for (tag, jpeg) in [
            (
                "UserComment",
                build_minimal_jpeg_with_exif_user_comment(&payload),
            ),
            (
                "ImageDescription",
                build_minimal_jpeg_with_image_description(json),
            ),
        ] {
            let hits = detect_exif(&jpeg);
            assert_eq!(hits.len(), 2, "{tag}");
            assert!(matches!(
                &hits[0],
                ExifHit::AigcLabel { attribution, .. } if attribution.tool == Some("qwen")
            ));
            let evidence = hits[0].evidence();
            assert_eq!(
                evidence.field,
                Some(format!("EXIF.{tag}.AIGC.ContentProducer"))
            );
            assert_eq!(evidence.scope, Some(AttributionScope::Provider));
            assert_eq!(hits[1], ExifHit::NoCameraTags);
            assert_eq!(hits[1].evidence(), Evidence::heuristic());
        }
    }

    const QWEN_LIKE: &str = r#"<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:TC260="http://www.tc260.org.cn/ns/AIGC/1.0/"><TC260:AIGC>{&quot;Label&quot;:&quot;1&quot;,&quot;ContentProducer&quot;:&quot;001191330106MA2CFLDG4R10001&quot;,&quot;ProduceID&quot;:&quot;p1&quot;}</TC260:AIGC></rdf:Description></rdf:RDF></x:xmpmeta>"#;

    #[test]
    fn tc260_label_tool_depends_on_the_media_kind() {
        let image = [b"\x89PNG\r\n\x1a\n".as_slice(), QWEN_LIKE.as_bytes()].concat();
        let video = [
            b"\0\0\0\x10ftypisom\0\0\0\0".as_slice(),
            QWEN_LIKE.as_bytes(),
        ]
        .concat();
        let avif = [
            b"\0\0\0\x10ftypavif\0\0\0\0".as_slice(),
            QWEN_LIKE.as_bytes(),
        ]
        .concat();
        for (bytes, expected) in [(image, "qwen/wan"), (video, "wan"), (avif, "qwen/wan")] {
            let hits = detect_xmp(&bytes);
            assert_eq!(hits.len(), 1);
            assert!(matches!(
                &hits[0],
                XmpHit::AigcLabel { produce_id: Some(id), attribution, .. }
                    if id == "p1" && attribution.tool == Some(expected)
            ));
            assert_eq!(
                hits[0].evidence().field.as_deref(),
                Some("XMP.TC260.AIGC.ContentProducer")
            );
        }
    }

    #[test]
    fn tc260_attribute_form_with_other_prefix() {
        let xml = r#"<rdf:RDF><rdf:Description xmlns:aigc='http://www.tc260.org.cn/ns/AIGC/1.0/' aigc:AIGC="{&#34;Label&#x22;: &quot;1&quot;}"/></rdf:RDF>"#;
        let value = extract_tc260_aigc(xml).unwrap();
        assert!(aigc_core::parse(&value).unwrap().is_ai());
    }

    #[test]
    fn tc260_requires_namespace() {
        let xml = r#"<rdf:RDF><rdf:Description xmlns:TC260="http://example.com/other/"><TC260:AIGC>{"Label":"1"}</TC260:AIGC></rdf:Description></rdf:RDF>"#;
        assert!(extract_tc260_aigc(xml).is_none());
    }

    #[test]
    fn unescape_xml_keeps_unknown_references() {
        assert_eq!(
            unescape_xml("a &amp;lt; b & c &nope; &#xZZ;"),
            "a &lt; b & c &nope; &#xZZ;"
        );
    }

    #[test]
    fn test_png_text_ztxt_and_compressed_itxt() {
        let mut text_chunk = b"Software\0".to_vec();
        text_chunk.extend_from_slice(b"ComfyUI workflow");

        let mut ztxt_chunk = b"parameters\0".to_vec();
        ztxt_chunk.push(0); // zlib compression method
        ztxt_chunk.extend_from_slice(&zlib_compress("Generated by Stable Diffusion XL"));

        let mut itxt_chunk = b"Comment\0".to_vec();
        itxt_chunk.push(1); // compressed = true
        itxt_chunk.push(0); // zlib compression method
        itxt_chunk.extend_from_slice(b"zh-CN\0");
        itxt_chunk.extend_from_slice(b"\0");
        itxt_chunk.extend_from_slice(&zlib_compress("由 Midjourney 生成的测试图片"));

        let png = build_png(&[
            (b"tEXt", text_chunk),
            (b"zTXt", ztxt_chunk),
            (b"iTXt", itxt_chunk),
        ]);

        let (chunks, warnings) = png_text_core::parse_png_text_chunks(&png);
        assert!(warnings.is_empty());
        assert_eq!(chunks.len(), 3);
        assert_eq!(chunks[0].chunk_type, "tEXt");
        assert!(!chunks[0].compressed);
        assert_eq!(chunks[1].chunk_type, "zTXt");
        assert!(chunks[1].compressed);
        assert_eq!(chunks[2].chunk_type, "iTXt");
        assert!(chunks[2].compressed);
        assert_eq!(chunks[2].language_tag.as_deref(), Some("zh-CN"));

        let hits = detect_png_text(&png);
        assert_eq!(hits.len(), 3);
        assert_eq!(hits[0].keyword, "Software");
        assert_eq!(hits[0].tool, "comfyui");
        assert_eq!(hits[1].keyword, "parameters");
        assert_eq!(hits[1].tool, "stable diffusion");
        assert_eq!(hits[2].keyword, "Comment");
        assert_eq!(hits[2].tool, "midjourney");
    }

    #[test]
    fn test_truncate_chars_multibyte_utf8() {
        let text = "你好世界🌍测试文本";
        assert_eq!(truncate_chars(text, 5), "你好世界🌍...");
        assert_eq!(truncate_chars(text, 9), text);
        assert_eq!(truncate_chars(text, 20), text);
        assert_eq!(truncate_chars("abcdef", 3), "abc...");
    }

    #[test]
    fn test_find_subsequence_edge_cases() {
        assert_eq!(find_subsequence(b"", b""), Some(0));
        assert_eq!(find_subsequence(b"abc", b""), Some(0));
        assert_eq!(find_subsequence(b"", b"a"), None);
        assert_eq!(find_subsequence(b"ab", b"abc"), None);
        assert_eq!(find_subsequence(b"abcdef", b"abc"), Some(0));
        assert_eq!(find_subsequence(b"abcdef", b"cde"), Some(2));
        assert_eq!(find_subsequence(b"abcdef", b"def"), Some(3));
        assert_eq!(find_subsequence(b"ababa", b"aba"), Some(0));
        assert_eq!(find_subsequence(b"abcdef", b"xyz"), None);
    }

    #[test]
    fn test_extract_xmp_xml_missing_and_unclosed() {
        assert_eq!(extract_xmp_xml(b""), None);
        assert_eq!(extract_xmp_xml(b"no xmp metadata here <tag>"), None);
        assert_eq!(extract_xmp_xml(b"<x:xmpmeta>unclosed"), None);
        assert_eq!(extract_xmp_xml(b"<xmpmeta>unclosed"), None);
        assert_eq!(extract_xmp_xml(b"<rdf:RDF>unclosed"), None);
    }

    #[test]
    fn test_extract_xmp_xml_invalid_utf8_falls_back() {
        let mut invalid_only = b"<x:xmpmeta>bad".to_vec();
        invalid_only.extend_from_slice(&[0xFF, 0xFE]);
        invalid_only.extend_from_slice(b"</x:xmpmeta>");
        assert_eq!(extract_xmp_xml(&invalid_only), None);

        // Invalid UTF-8 in first <x:xmpmeta> falls back to lower-priority <rdf:RDF>,
        // matching the original per-pattern first-occurrence behavior.
        let mut fallback = invalid_only;
        fallback.extend_from_slice(b"<x:xmpmeta>later</x:xmpmeta>");
        fallback.extend_from_slice(b"<rdf:RDF><ok/></rdf:RDF>");
        assert_eq!(
            extract_xmp_xml(&fallback).as_deref(),
            Some("<rdf:RDF><ok/></rdf:RDF>")
        );
    }

    #[test]
    fn test_extract_xmp_xml_tag_precedence() {
        let rdf_before_x_xmpmeta = b"<rdf:RDF>lower</rdf:RDF>padding<x:xmpmeta>higher</x:xmpmeta>";
        assert_eq!(
            extract_xmp_xml(rdf_before_x_xmpmeta).as_deref(),
            Some("<x:xmpmeta>higher</x:xmpmeta>")
        );

        let xmpmeta_before_x_xmpmeta =
            b"<xmpmeta>mid</xmpmeta>padding<x:xmpmeta>higher</x:xmpmeta>";
        assert_eq!(
            extract_xmp_xml(xmpmeta_before_x_xmpmeta).as_deref(),
            Some("<x:xmpmeta>higher</x:xmpmeta>")
        );

        let rdf_before_xmpmeta = b"<rdf:RDF>lower</rdf:RDF>padding<xmpmeta>mid</xmpmeta>";
        assert_eq!(
            extract_xmp_xml(rdf_before_xmpmeta).as_deref(),
            Some("<xmpmeta>mid</xmpmeta>")
        );
    }

    #[test]
    fn test_parsed_helpers_match_raw_detectors() {
        let xml = concat!(
            r#"<x:xmpmeta xmlns:x="adobe:ns:meta/">"#,
            r#"<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">"#,
            r#"<rdf:Description xmp:CreatorTool="Adobe Firefly"/>"#,
            r#"</rdf:RDF></x:xmpmeta>"#
        );
        let raw_xmp = [b"\x89PNG\r\n\x1a\n".as_slice(), xml.as_bytes()].concat();
        assert_eq!(
            detect_xmp_xml(xml, MediaKind::sniff(&raw_xmp)),
            detect_xmp(&raw_xmp)
        );

        let jpeg = build_minimal_jpeg_with_image_description(
            r#"{"AIGC":{"Label":"1","ContentProducer":"001191110000802100433B999"}}"#,
        );
        let parsed_exif = Reader::new()
            .read_from_container(&mut Cursor::new(&jpeg))
            .unwrap();
        assert_eq!(detect_exif_parsed(&parsed_exif), detect_exif(&jpeg));

        let mut ztxt_chunk = b"parameters\0".to_vec();
        ztxt_chunk.push(0);
        ztxt_chunk.extend_from_slice(&zlib_compress("Generated by Stable Diffusion XL"));
        let png = build_png(&[(b"zTXt", ztxt_chunk)]);
        let (chunks, warnings) = png_text_core::parse_png_text_chunks(&png);
        assert!(warnings.is_empty());
        assert_eq!(detect_png_text_chunks(&chunks), detect_png_text(&png));
    }
}
