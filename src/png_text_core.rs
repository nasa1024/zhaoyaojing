use flate2::read::ZlibDecoder;
use std::io::Read;

#[allow(dead_code)]
pub(crate) const MAX_PNG_TEXT_DECOMPRESSED_CHUNK_BYTES: usize = 1024 * 1024;

#[allow(dead_code)]
pub(crate) const MAX_PNG_TEXT_DECOMPRESSED_TOTAL_BYTES: usize = 4 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq)]
#[allow(dead_code)]
pub(crate) struct PngTextChunk {
    pub chunk_type: String,
    pub keyword: String,
    pub value: String,
    pub compressed: bool,
    pub language_tag: Option<String>,
}

struct DecompressionBudget {
    max_chunk_bytes: usize,
    remaining_total_bytes: usize,
    exhausted_warning_emitted: bool,
}

impl DecompressionBudget {
    fn new(max_chunk_bytes: usize, max_total_bytes: usize) -> Self {
        Self {
            max_chunk_bytes,
            remaining_total_bytes: max_total_bytes,
            exhausted_warning_emitted: false,
        }
    }

    fn inflate_chunk(
        &mut self,
        chunk_type: &str,
        keyword: &str,
        compressed_bytes: &[u8],
        warnings: &mut Vec<String>,
    ) -> Option<String> {
        if self.remaining_total_bytes == 0 {
            if !self.exhausted_warning_emitted {
                warnings
                    .push("PNG 压缩文本累计解压大小已达到上限，已跳过后续压缩文本块。".to_string());
                self.exhausted_warning_emitted = true;
            }
            return None;
        }

        let chunk_limit = self.max_chunk_bytes.min(self.remaining_total_bytes);
        let (result, bytes_read) = inflate_zlib_text(compressed_bytes, chunk_limit);
        self.remaining_total_bytes = self.remaining_total_bytes.saturating_sub(bytes_read);

        match result {
            Ok(value) => Some(value),
            Err(err) => {
                warnings.push(format!("{chunk_type} {keyword} 解压失败：{err}"));
                if self.remaining_total_bytes == 0 && !self.exhausted_warning_emitted {
                    warnings.push(
                        "PNG 压缩文本累计解压大小已达到上限，已跳过后续压缩文本块。".to_string(),
                    );
                    self.exhausted_warning_emitted = true;
                }
                None
            }
        }
    }
}

#[allow(dead_code)]
pub(crate) fn parse_png_text_chunks(bytes: &[u8]) -> (Vec<PngTextChunk>, Vec<String>) {
    parse_png_text_chunks_with_limits(
        bytes,
        MAX_PNG_TEXT_DECOMPRESSED_CHUNK_BYTES,
        MAX_PNG_TEXT_DECOMPRESSED_TOTAL_BYTES,
    )
}

pub(crate) fn parse_png_text_chunks_with_limits(
    bytes: &[u8],
    max_chunk_bytes: usize,
    max_total_bytes: usize,
) -> (Vec<PngTextChunk>, Vec<String>) {
    if bytes.len() < 8 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" {
        return (Vec::new(), Vec::new());
    }

    let mut chunks = Vec::new();
    let mut warnings = Vec::new();
    let mut budget = DecompressionBudget::new(max_chunk_bytes, max_total_bytes);
    let mut pos = 8usize;

    while bytes.len().saturating_sub(pos) >= 12 {
        let length =
            u32::from_be_bytes([bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]])
                as usize;
        let chunk_type = &bytes[pos + 4..pos + 8];
        let Some(chunk_data_start) = pos.checked_add(8) else {
            warnings.push("PNG chunk length 超出文件边界，后续文本块可能被截断。".to_string());
            break;
        };
        let Some(chunk_data_end) = chunk_data_start.checked_add(length) else {
            warnings.push("PNG chunk length 超出文件边界，后续文本块可能被截断。".to_string());
            break;
        };
        if chunk_data_end > bytes.len() {
            warnings.push("PNG chunk length 超出文件边界，后续文本块可能被截断。".to_string());
            break;
        }
        let chunk_data = &bytes[chunk_data_start..chunk_data_end];

        match chunk_type {
            b"tEXt" => parse_png_text_chunk(chunk_data, "tEXt", false, &mut chunks, &mut warnings),
            b"zTXt" => parse_png_ztxt_chunk(chunk_data, &mut budget, &mut chunks, &mut warnings),
            b"iTXt" => parse_png_itxt_chunk(chunk_data, &mut budget, &mut chunks, &mut warnings),
            b"IEND" => break,
            _ => {}
        }

        let Some(next_pos) = chunk_data_end.checked_add(4) else {
            warnings.push("PNG chunk length 超出文件边界，后续文本块可能被截断。".to_string());
            break;
        };
        pos = next_pos;
    }

    (chunks, warnings)
}

fn parse_png_text_chunk(
    chunk_data: &[u8],
    chunk_type: &str,
    compressed: bool,
    chunks: &mut Vec<PngTextChunk>,
    warnings: &mut Vec<String>,
) {
    let Some(null_pos) = chunk_data.iter().position(|&b| b == 0) else {
        warnings.push(format!("{chunk_type} 文本块缺少 keyword 分隔符。"));
        return;
    };
    let Ok(keyword) = std::str::from_utf8(&chunk_data[..null_pos]) else {
        warnings.push(format!("{chunk_type} keyword 不是 UTF-8。"));
        return;
    };
    let Ok(value) = std::str::from_utf8(&chunk_data[null_pos + 1..]) else {
        warnings.push(format!("{chunk_type} value 不是 UTF-8。"));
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
    budget: &mut DecompressionBudget,
    chunks: &mut Vec<PngTextChunk>,
    warnings: &mut Vec<String>,
) {
    let Some(null_pos) = chunk_data.iter().position(|&b| b == 0) else {
        warnings.push("zTXt 文本块缺少 keyword 分隔符。".to_string());
        return;
    };
    let Ok(keyword) = std::str::from_utf8(&chunk_data[..null_pos]) else {
        warnings.push("zTXt keyword 不是 UTF-8。".to_string());
        return;
    };
    if null_pos + 2 > chunk_data.len() {
        warnings.push(format!("zTXt {keyword} 缺少压缩方法字段。"));
        return;
    }
    let compression_method = chunk_data[null_pos + 1];
    if compression_method != 0 {
        warnings.push(format!(
            "zTXt {keyword} 使用未知压缩方法 {compression_method}。"
        ));
        return;
    }
    if let Some(value) =
        budget.inflate_chunk("zTXt", keyword, &chunk_data[null_pos + 2..], warnings)
    {
        chunks.push(PngTextChunk {
            chunk_type: "zTXt".to_string(),
            keyword: keyword.to_string(),
            value,
            compressed: true,
            language_tag: None,
        });
    }
}

fn parse_png_itxt_chunk(
    chunk_data: &[u8],
    budget: &mut DecompressionBudget,
    chunks: &mut Vec<PngTextChunk>,
    warnings: &mut Vec<String>,
) {
    let Some(keyword_end) = chunk_data.iter().position(|&b| b == 0) else {
        warnings.push("iTXt 文本块缺少 keyword 分隔符。".to_string());
        return;
    };
    let Ok(keyword) = std::str::from_utf8(&chunk_data[..keyword_end]) else {
        warnings.push("iTXt keyword 不是 UTF-8。".to_string());
        return;
    };
    if keyword_end + 3 > chunk_data.len() {
        warnings.push(format!("iTXt {keyword} 缺少压缩标记。"));
        return;
    }
    let compressed = chunk_data[keyword_end + 1] == 1;
    let compression_method = chunk_data[keyword_end + 2];
    let mut cursor = keyword_end + 3;
    let Some(lang_end_rel) = chunk_data[cursor..].iter().position(|&b| b == 0) else {
        warnings.push(format!("iTXt {keyword} 缺少 language tag。"));
        return;
    };
    let lang_end = cursor + lang_end_rel;
    let language_tag = std::str::from_utf8(&chunk_data[cursor..lang_end])
        .ok()
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());
    cursor = lang_end + 1;
    let Some(translated_end_rel) = chunk_data[cursor..].iter().position(|&b| b == 0) else {
        warnings.push(format!("iTXt {keyword} 缺少 translated keyword。"));
        return;
    };
    cursor += translated_end_rel + 1;
    let text_bytes = &chunk_data[cursor..];
    let value = if compressed {
        if compression_method != 0 {
            warnings.push(format!(
                "iTXt {keyword} 使用未知压缩方法 {compression_method}。"
            ));
            return;
        }
        let Some(value) = budget.inflate_chunk("iTXt", keyword, text_bytes, warnings) else {
            return;
        };
        value
    } else {
        match std::str::from_utf8(text_bytes) {
            Ok(value) => value.to_string(),
            Err(_) => {
                warnings.push(format!("iTXt {keyword} 文本不是 UTF-8。"));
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

fn inflate_zlib_text(data: &[u8], max_bytes: usize) -> (Result<String, String>, usize) {
    let decoder = ZlibDecoder::new(data);
    let mut limited = decoder.take((max_bytes as u64).saturating_add(1));
    let mut out = Vec::new();
    if let Err(err) = limited.read_to_end(&mut out) {
        let bytes_read = out.len();
        return (Err(err.to_string()), bytes_read);
    }
    let bytes_read = out.len();
    if bytes_read > max_bytes {
        return (
            Err(format!("解压后大小超过限制（最多 {max_bytes} 字节）。")),
            bytes_read,
        );
    }
    let result = String::from_utf8(out).map_err(|_| "解压后的文本不是有效的 UTF-8。".to_string());
    (result, bytes_read)
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::{write::ZlibEncoder, Compression};
    use std::io::Write;

    const PNG_SIGNATURE: &[u8; 8] = b"\x89PNG\r\n\x1a\n";

    fn compress_zlib(text: &str) -> Vec<u8> {
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(text.as_bytes()).unwrap();
        encoder.finish().unwrap()
    }

    fn append_chunk(png: &mut Vec<u8>, chunk_type: &[u8; 4], data: &[u8]) {
        png.extend_from_slice(&(data.len() as u32).to_be_bytes());
        png.extend_from_slice(chunk_type);
        png.extend_from_slice(data);
        png.extend_from_slice(&0u32.to_be_bytes());
    }

    fn build_png(chunks: &[(&[u8; 4], Vec<u8>)]) -> Vec<u8> {
        let mut png = Vec::new();
        png.extend_from_slice(PNG_SIGNATURE);
        append_chunk(&mut png, b"IHDR", &[0; 13]);
        for (chunk_type, data) in chunks {
            append_chunk(&mut png, chunk_type, data);
        }
        append_chunk(&mut png, b"IEND", &[]);
        png
    }

    fn text_chunk_data(keyword: &str, value: &str) -> Vec<u8> {
        let mut data = Vec::new();
        data.extend_from_slice(keyword.as_bytes());
        data.push(0);
        data.extend_from_slice(value.as_bytes());
        data
    }

    fn ztxt_chunk_data(keyword: &str, value: &str) -> Vec<u8> {
        let mut data = Vec::new();
        data.extend_from_slice(keyword.as_bytes());
        data.push(0);
        data.push(0); // zlib/deflate compression method
        data.extend_from_slice(&compress_zlib(value));
        data
    }

    fn itxt_chunk_data(keyword: &str, lang: &str, value: &str, compressed: bool) -> Vec<u8> {
        let mut data = Vec::new();
        data.extend_from_slice(keyword.as_bytes());
        data.push(0);
        data.push(if compressed { 1 } else { 0 });
        data.push(0); // compression method
        data.extend_from_slice(lang.as_bytes());
        data.push(0);
        data.push(0); // empty translated keyword
        if compressed {
            data.extend_from_slice(&compress_zlib(value));
        } else {
            data.extend_from_slice(value.as_bytes());
        }
        data
    }

    #[test]
    fn parses_valid_compressed_ztxt_and_itxt_chunks_within_limits() {
        let ztxt_value = "a scenic mountain\nSteps: 20, Sampler: Euler";
        let itxt_value = r#"{"1":{"class_type":"KSampler","prompt":"中文测试"}}"#;
        let png = build_png(&[
            (b"zTXt", ztxt_chunk_data("parameters", ztxt_value)),
            (
                b"iTXt",
                itxt_chunk_data("prompt", "zh-CN", itxt_value, true),
            ),
        ]);

        let (chunks, warnings) = parse_png_text_chunks(&png);
        assert!(warnings.is_empty(), "unexpected warnings: {warnings:?}");
        assert_eq!(chunks.len(), 2);
        assert_eq!(chunks[0].chunk_type, "zTXt");
        assert_eq!(chunks[0].keyword, "parameters");
        assert_eq!(chunks[0].value, ztxt_value);
        assert!(chunks[0].compressed);

        assert_eq!(chunks[1].chunk_type, "iTXt");
        assert_eq!(chunks[1].keyword, "prompt");
        assert_eq!(chunks[1].value, itxt_value);
        assert!(chunks[1].compressed);
        assert_eq!(chunks[1].language_tag.as_deref(), Some("zh-CN"));
    }

    #[test]
    fn accepts_compressed_chunk_at_exact_limit_and_rejects_oversized_chunk() {
        let exact_payload = "a".repeat(MAX_PNG_TEXT_DECOMPRESSED_CHUNK_BYTES);
        let oversized_payload = "b".repeat(MAX_PNG_TEXT_DECOMPRESSED_CHUNK_BYTES + 1);
        let safe_text = "safe metadata after oversized chunk";

        let png = build_png(&[
            (b"zTXt", ztxt_chunk_data("exact", &exact_payload)),
            (b"zTXt", ztxt_chunk_data("bomb", &oversized_payload)),
            (b"tEXt", text_chunk_data("Comment", safe_text)),
        ]);

        let (chunks, warnings) = parse_png_text_chunks(&png);
        assert_eq!(chunks.len(), 2);
        assert_eq!(chunks[0].keyword, "exact");
        assert_eq!(chunks[0].value.len(), MAX_PNG_TEXT_DECOMPRESSED_CHUNK_BYTES);
        assert_eq!(chunks[1].keyword, "Comment");
        assert_eq!(chunks[1].value, safe_text);

        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("zTXt bomb 解压失败"));
        assert!(warnings[0].contains("超过限制"));
    }

    #[test]
    fn rejects_oversized_multibyte_utf8_without_utf8_split_error() {
        // Each '中' is 3 bytes in UTF-8; 20 * 3 = 60 bytes, so a 32-byte cap lands mid-character.
        let utf8_payload = "中".repeat(20);
        let png = build_png(&[(
            b"iTXt",
            itxt_chunk_data("workflow", "zh", &utf8_payload, true),
        )]);

        let (chunks, warnings) = parse_png_text_chunks_with_limits(&png, 32, 128);
        assert!(chunks.is_empty());
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("iTXt workflow 解压失败"));
        assert!(warnings[0].contains("超过限制"));
        assert!(!warnings[0].contains("UTF-8"));
    }

    #[test]
    fn enforces_cumulative_decompression_budget_across_chunks() {
        let chunk_payload = "x".repeat(MAX_PNG_TEXT_DECOMPRESSED_CHUNK_BYTES);
        let safe_text = "uncompressed metadata still parsed";
        let png = build_png(&[
            (b"zTXt", ztxt_chunk_data("chunk1", &chunk_payload)),
            (b"zTXt", ztxt_chunk_data("chunk2", &chunk_payload)),
            (b"iTXt", itxt_chunk_data("chunk3", "", &chunk_payload, true)),
            (b"iTXt", itxt_chunk_data("chunk4", "", &chunk_payload, true)),
            (b"zTXt", ztxt_chunk_data("chunk5", "small compressed")),
            (
                b"iTXt",
                itxt_chunk_data("chunk6", "", "another compressed", true),
            ),
            (b"tEXt", text_chunk_data("Software", safe_text)),
        ]);

        let (chunks, warnings) = parse_png_text_chunks(&png);
        assert_eq!(chunks.len(), 5);
        assert_eq!(chunks[0].keyword, "chunk1");
        assert_eq!(chunks[1].keyword, "chunk2");
        assert_eq!(chunks[2].keyword, "chunk3");
        assert_eq!(chunks[3].keyword, "chunk4");
        assert_eq!(chunks[4].keyword, "Software");
        assert_eq!(chunks[4].value, safe_text);

        // Emits cumulative budget warning once rather than once per skipped compressed chunk.
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("累计解压大小已达到上限"));
    }

    #[test]
    fn stops_further_decompression_when_chunk_exceeds_remaining_cumulative_budget() {
        let png = build_png(&[
            (b"zTXt", ztxt_chunk_data("first", &"a".repeat(80))),
            (b"zTXt", ztxt_chunk_data("second", &"b".repeat(50))),
            (b"iTXt", itxt_chunk_data("third", "", "tiny", true)),
        ]);

        let (chunks, warnings) = parse_png_text_chunks_with_limits(&png, 100, 100);
        assert_eq!(chunks.len(), 1);
        assert_eq!(chunks[0].keyword, "first");
        assert!(warnings.iter().any(|w| w.contains("zTXt second 解压失败")));
        assert!(warnings
            .iter()
            .any(|w| w.contains("累计解压大小已达到上限")));
    }

    #[test]
    fn handles_malformed_chunk_lengths_near_u32_max_safely() {
        let mut png = Vec::new();
        png.extend_from_slice(PNG_SIGNATURE);
        append_chunk(&mut png, b"tEXt", &text_chunk_data("Software", "ValidTool"));
        // Malformed chunk with length = u32::MAX (would wrap pos + 8 + length on 32-bit WASM).
        png.extend_from_slice(&u32::MAX.to_be_bytes());
        png.extend_from_slice(b"zTXt");
        png.extend_from_slice(&[0u8; 8]);

        let (chunks, warnings) = parse_png_text_chunks(&png);
        assert_eq!(chunks.len(), 1);
        assert_eq!(chunks[0].keyword, "Software");
        assert_eq!(chunks[0].value, "ValidTool");
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("PNG chunk length 超出文件边界"));
    }
}
