use exif::{In, Reader, Tag, Value};
use flate2::read::ZlibDecoder;
use std::io::{BufRead, Cursor, Read, Seek};

use crate::known_tools;

const XMP_SCAN_LIMIT: usize = 10 * 1_048_576;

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

/// AIGC ContentProducer ID prefixes mapped to tool names (from EXIF UserComment).
/// These are empirically observed enterprise registration numbers.
pub(crate) const EXIF_AIGC_PRODUCER_PREFIXES: &[(&str, &str)] =
    &[("001191110000802100433B", "qwen")];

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
        tool: Option<String>,
    },
    ArtistHash {
        value: String,
    },
    NoCameraTags,
}

#[derive(Debug, Clone, PartialEq, Eq)]
#[allow(dead_code)]
pub(crate) struct PngTextChunk {
    pub chunk_type: String,
    pub keyword: String,
    pub value: String,
    pub compressed: bool,
    pub language_tag: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
#[allow(dead_code)]
pub(crate) enum PngParseWarning {
    ChunkLengthOutOfBounds,
    MissingKeywordSeparator {
        chunk_type: &'static str,
    },
    InvalidKeywordUtf8 {
        chunk_type: &'static str,
    },
    InvalidValueUtf8 {
        chunk_type: &'static str,
    },
    MissingCompressionMethod {
        keyword: String,
    },
    UnknownCompressionMethod {
        chunk_type: &'static str,
        keyword: String,
        method: u8,
    },
    DecompressionFailed {
        chunk_type: &'static str,
        keyword: String,
        error: String,
    },
    MissingCompressionFlag {
        keyword: String,
    },
    MissingLanguageTag {
        keyword: String,
    },
    MissingTranslatedKeyword {
        keyword: String,
    },
    InvalidItxtTextUtf8 {
        keyword: String,
    },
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
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

pub(crate) fn extract_json_field(json: &str, field: &str) -> Option<String> {
    let pattern = format!("\"{}\"", field);
    let idx = json.find(&pattern)?;
    let after = &json[idx + pattern.len()..];
    let after = after.trim_start();
    let after = after.strip_prefix(':')?;
    let after = after.trim_start();
    let after = after.strip_prefix('"')?;
    let end = after.find('"')?;
    Some(after[..end].to_string())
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

/// Extract raw XMP XML from a file's bytes.
pub(crate) fn extract_xmp_xml(data: &[u8]) -> Option<String> {
    let patterns = [
        (b"<x:xmpmeta".as_slice(), b"</x:xmpmeta>".as_slice()),
        (b"<xmpmeta".as_slice(), b"</xmpmeta>".as_slice()),
        (b"<rdf:RDF".as_slice(), b"</rdf:RDF>".as_slice()),
    ];

    for (begin, end) in patterns {
        if let Some(start) = find_subsequence(data, begin) {
            if let Some(relative_end) = find_subsequence(&data[start..], end) {
                let xml_end = start + relative_end + end.len();
                if let Ok(xml) = std::str::from_utf8(&data[start..xml_end]) {
                    return Some(xml.to_string());
                }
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

    let mut hits = Vec::new();

    if let Some(value) = extract_xmp_property(&xml, "DigitalSourceType") {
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

    if let Some(value) = extract_xmp_property(&xml, "AISystemUsed") {
        let tool = known_tools::match_ai_tool(&value).map(|s| s.to_string());
        hits.push(XmpHit::AiSystemUsed { value, tool });
    }

    if let Some(value) = extract_xmp_property(&xml, "AIPromptInformation") {
        hits.push(XmpHit::AiPromptInformation { value });
    }

    if let Some(value) = extract_xmp_property(&xml, "CreatorTool") {
        if let Some(tool_name) = known_tools::match_ai_tool(&value) {
            hits.push(XmpHit::CreatorTool {
                value,
                tool: tool_name.to_string(),
            });
        }
    }

    if let Some(value) = extract_xmp_property(&xml, "Credit") {
        if let Some(tool_name) = known_tools::match_ai_tool(&value) {
            hits.push(XmpHit::Credit {
                value,
                tool: tool_name.to_string(),
            });
        }
    }

    hits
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
    for &prop_name in XMP_AI_PROPERTIES {
        if let Some(value) = extract_xmp_property(&xml, prop_name) {
            props.push((prop_name.to_string(), value));
        }
    }
    props
}

/// Decode an EXIF field to text. For UserComment (Undefined type),
/// the first 8 bytes are a character code identifier; skip them and
/// decode the remainder as UTF-8.
pub(crate) fn decode_exif_field_text(field: &exif::Field) -> String {
    if let Value::Undefined(ref bytes, _) = field.value {
        if bytes.len() > 8 {
            if let Ok(text) = std::str::from_utf8(&bytes[8..]) {
                return text.trim_end_matches('\0').to_string();
            }
        }
    }
    field.display_value().to_string()
}

/// Detect AI signals from EXIF metadata in raw bytes.
#[allow(dead_code)]
pub(crate) fn detect_exif(data: &[u8]) -> Vec<ExifHit> {
    let mut cursor = Cursor::new(data);
    detect_exif_from_reader(&mut cursor)
}

/// Detect AI signals from EXIF metadata read from a buffered seekable stream.
pub(crate) fn detect_exif_from_reader<R: BufRead + Seek>(reader: &mut R) -> Vec<ExifHit> {
    let exif = match Reader::new().read_from_container(reader) {
        Ok(exif) => exif,
        Err(_) => return Vec::new(),
    };

    let mut hits = Vec::new();
    let mut software_matched = false;

    if let Some(field) = exif.get_field(Tag::Software, In::PRIMARY) {
        let value = field.display_value().to_string().replace('"', "");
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
            let value = field.display_value().to_string().replace('"', "");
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
            if let Some(tool_name) = known_tools::match_ai_tool(&value) {
                hits.push(ExifHit::TextReferencesAi {
                    tag: tag.to_string(),
                    value,
                    tool: tool_name.to_string(),
                });
                software_matched = true;
            } else if raw_val.contains("\"AIGC\"")
                && (raw_val.contains("\"Label\":\"1\"") || raw_val.contains("\"Label\": \"1\""))
            {
                let tool = extract_json_field(&raw_val, "ContentProducer").and_then(|cp| {
                    EXIF_AIGC_PRODUCER_PREFIXES
                        .iter()
                        .find(|(prefix, _)| cp.starts_with(prefix))
                        .map(|(_, tool)| tool.to_string())
                });
                hits.push(ExifHit::AigcLabel {
                    tag: tag.to_string(),
                    value,
                    tool,
                });
                software_matched = true;
            }
        }
    }

    if let Some(field) = exif.get_field(Tag::Artist, In::PRIMARY) {
        let value = field.display_value().to_string().replace('"', "");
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

/// Parse PNG `tEXt`, `zTXt`, and `iTXt` chunks from PNG bytes.
pub(crate) fn parse_png_text_chunks(bytes: &[u8]) -> (Vec<PngTextChunk>, Vec<PngParseWarning>) {
    if bytes.len() < 8 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" {
        return (Vec::new(), Vec::new());
    }

    let mut chunks = Vec::new();
    let mut warnings = Vec::new();
    let mut pos = 8usize;

    while pos + 12 <= bytes.len() {
        let length =
            u32::from_be_bytes([bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]])
                as usize;
        let chunk_type = &bytes[pos + 4..pos + 8];
        let Some(chunk_data_end) = pos.checked_add(8).and_then(|p| p.checked_add(length)) else {
            warnings.push(PngParseWarning::ChunkLengthOutOfBounds);
            break;
        };
        if chunk_data_end > bytes.len() {
            warnings.push(PngParseWarning::ChunkLengthOutOfBounds);
            break;
        }
        let chunk_data = &bytes[pos + 8..chunk_data_end];

        match chunk_type {
            b"tEXt" => parse_png_text_chunk(chunk_data, "tEXt", false, &mut chunks, &mut warnings),
            b"zTXt" => parse_png_ztxt_chunk(chunk_data, &mut chunks, &mut warnings),
            b"iTXt" => parse_png_itxt_chunk(chunk_data, &mut chunks, &mut warnings),
            b"IEND" => break,
            _ => {}
        }

        let Some(next_pos) = chunk_data_end.checked_add(4) else {
            break;
        };
        pos = next_pos;
    }

    (chunks, warnings)
}

fn parse_png_text_chunk(
    chunk_data: &[u8],
    chunk_type: &'static str,
    compressed: bool,
    chunks: &mut Vec<PngTextChunk>,
    warnings: &mut Vec<PngParseWarning>,
) {
    let Some(null_pos) = chunk_data.iter().position(|&b| b == 0) else {
        warnings.push(PngParseWarning::MissingKeywordSeparator { chunk_type });
        return;
    };
    let Ok(keyword) = std::str::from_utf8(&chunk_data[..null_pos]) else {
        warnings.push(PngParseWarning::InvalidKeywordUtf8 { chunk_type });
        return;
    };
    let Ok(value) = std::str::from_utf8(&chunk_data[null_pos + 1..]) else {
        warnings.push(PngParseWarning::InvalidValueUtf8 { chunk_type });
        return;
    };
    chunks.push(PngTextChunk {
        chunk_type: chunk_type.to_string(),
        keyword: keyword.to_string(),
        value: value.to_string(),
        compressed,
        language_tag: None,
    });
}

fn parse_png_ztxt_chunk(
    chunk_data: &[u8],
    chunks: &mut Vec<PngTextChunk>,
    warnings: &mut Vec<PngParseWarning>,
) {
    let Some(null_pos) = chunk_data.iter().position(|&b| b == 0) else {
        warnings.push(PngParseWarning::MissingKeywordSeparator { chunk_type: "zTXt" });
        return;
    };
    let Ok(keyword) = std::str::from_utf8(&chunk_data[..null_pos]) else {
        warnings.push(PngParseWarning::InvalidKeywordUtf8 { chunk_type: "zTXt" });
        return;
    };
    if null_pos + 2 > chunk_data.len() {
        warnings.push(PngParseWarning::MissingCompressionMethod {
            keyword: keyword.to_string(),
        });
        return;
    }
    let compression_method = chunk_data[null_pos + 1];
    if compression_method != 0 {
        warnings.push(PngParseWarning::UnknownCompressionMethod {
            chunk_type: "zTXt",
            keyword: keyword.to_string(),
            method: compression_method,
        });
        return;
    }
    match inflate_zlib_text(&chunk_data[null_pos + 2..]) {
        Ok(value) => chunks.push(PngTextChunk {
            chunk_type: "zTXt".to_string(),
            keyword: keyword.to_string(),
            value,
            compressed: true,
            language_tag: None,
        }),
        Err(error) => warnings.push(PngParseWarning::DecompressionFailed {
            chunk_type: "zTXt",
            keyword: keyword.to_string(),
            error,
        }),
    }
}

fn parse_png_itxt_chunk(
    chunk_data: &[u8],
    chunks: &mut Vec<PngTextChunk>,
    warnings: &mut Vec<PngParseWarning>,
) {
    let Some(keyword_end) = chunk_data.iter().position(|&b| b == 0) else {
        warnings.push(PngParseWarning::MissingKeywordSeparator { chunk_type: "iTXt" });
        return;
    };
    let Ok(keyword) = std::str::from_utf8(&chunk_data[..keyword_end]) else {
        warnings.push(PngParseWarning::InvalidKeywordUtf8 { chunk_type: "iTXt" });
        return;
    };
    if keyword_end + 3 > chunk_data.len() {
        warnings.push(PngParseWarning::MissingCompressionFlag {
            keyword: keyword.to_string(),
        });
        return;
    }
    let compressed = chunk_data[keyword_end + 1] == 1;
    let compression_method = chunk_data[keyword_end + 2];
    let mut cursor = keyword_end + 3;
    let Some(lang_end_rel) = chunk_data[cursor..].iter().position(|&b| b == 0) else {
        warnings.push(PngParseWarning::MissingLanguageTag {
            keyword: keyword.to_string(),
        });
        return;
    };
    let lang_end = cursor + lang_end_rel;
    let language_tag = std::str::from_utf8(&chunk_data[cursor..lang_end])
        .ok()
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());
    cursor = lang_end + 1;
    let Some(translated_end_rel) = chunk_data[cursor..].iter().position(|&b| b == 0) else {
        warnings.push(PngParseWarning::MissingTranslatedKeyword {
            keyword: keyword.to_string(),
        });
        return;
    };
    cursor += translated_end_rel + 1;
    let text_bytes = &chunk_data[cursor..];
    let value = if compressed {
        if compression_method != 0 {
            warnings.push(PngParseWarning::UnknownCompressionMethod {
                chunk_type: "iTXt",
                keyword: keyword.to_string(),
                method: compression_method,
            });
            return;
        }
        match inflate_zlib_text(text_bytes) {
            Ok(value) => value,
            Err(error) => {
                warnings.push(PngParseWarning::DecompressionFailed {
                    chunk_type: "iTXt",
                    keyword: keyword.to_string(),
                    error,
                });
                return;
            }
        }
    } else {
        match std::str::from_utf8(text_bytes) {
            Ok(value) => value.to_string(),
            Err(_) => {
                warnings.push(PngParseWarning::InvalidItxtTextUtf8 {
                    keyword: keyword.to_string(),
                });
                return;
            }
        }
    };
    chunks.push(PngTextChunk {
        chunk_type: "iTXt".to_string(),
        keyword: keyword.to_string(),
        value,
        compressed,
        language_tag,
    });
}

fn inflate_zlib_text(data: &[u8]) -> Result<String, String> {
    let mut decoder = ZlibDecoder::new(data);
    let mut out = String::new();
    decoder
        .read_to_string(&mut out)
        .map_err(|err| err.to_string())?;
    Ok(out)
}

/// Detect AI tool references in PNG text chunks (`tEXt`, `zTXt`, `iTXt`).
pub(crate) fn detect_png_text(bytes: &[u8]) -> Vec<PngTextHit> {
    let (chunks, _) = parse_png_text_chunks(bytes);
    let mut hits = Vec::new();
    for chunk in chunks {
        let keyword_lower = chunk.keyword.to_lowercase();
        let is_relevant = PNG_RELEVANT_KEYWORDS
            .iter()
            .any(|entry| keyword_lower == entry.to_lowercase());
        if !is_relevant {
            continue;
        }
        if let Some(tool_name) = known_tools::match_ai_tool(&chunk.value) {
            hits.push(PngTextHit {
                keyword: chunk.keyword,
                value: chunk.value,
                tool: tool_name.to_string(),
            });
        }
    }
    hits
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

        let mut app1_body = b"Exif\0\0".to_vec();
        app1_body.extend_from_slice(&tiff);
        let seg_len = (app1_body.len() + 2) as u16;

        let mut jpeg = vec![0xFF, 0xD8, 0xFF, 0xE1];
        jpeg.extend_from_slice(&seg_len.to_be_bytes());
        jpeg.extend_from_slice(&app1_body);
        jpeg.extend_from_slice(&[0xFF, 0xD9]);
        jpeg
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
    fn test_extract_json_field_and_exif_aigc() {
        let json = r#"{"AIGC":{"Label":"1","ContentProducer":"001191110000802100433B999","ProduceID":"abc-123"}}"#;
        assert_eq!(extract_json_field(json, "Label"), Some("1".to_string()));
        assert_eq!(
            extract_json_field(json, "ContentProducer"),
            Some("001191110000802100433B999".to_string())
        );
        assert_eq!(extract_json_field(json, "Missing"), None);

        let mut payload = b"ASCII\0\0\0".to_vec();
        payload.extend_from_slice(json.as_bytes());
        let jpeg = build_minimal_jpeg_with_exif_user_comment(&payload);

        let hits = detect_exif(&jpeg);
        assert_eq!(hits.len(), 2);
        assert!(matches!(
            &hits[0],
            ExifHit::AigcLabel {
                tag,
                tool: Some(tool),
                ..
            } if tag == "UserComment" && tool == "qwen"
        ));
        assert_eq!(hits[1], ExifHit::NoCameraTags);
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

        let (chunks, warnings) = parse_png_text_chunks(&png);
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
}
