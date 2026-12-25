use anyhow::Result;
use std::fs;
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::known_tools;

const RELEVANT_KEYWORDS: &[&str] = &[
    "Software",
    "Comment",
    "Description",
    "Source",
    "Author",
    "parameters",
    "prompt",
];

pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let data = fs::read(path)?;
    if data.len() < 8 || &data[..8] != b"\x89PNG\r\n\x1a\n" {
        return Ok(vec![]);
    }
    let mut signals = Vec::new();
    let mut pos: usize = 8;
    while pos + 12 <= data.len() {
        let length =
            u32::from_be_bytes([data[pos], data[pos + 1], data[pos + 2], data[pos + 3]]) as usize;
        let chunk_type = &data[pos + 4..pos + 8];
        let chunk_data_end = pos + 8 + length;
        if chunk_data_end > data.len() {
            break;
        }
        let chunk_data = &data[pos + 8..chunk_data_end];
        match chunk_type {
            b"tEXt" => {
                if let Some(null_pos) = chunk_data.iter().position(|&b| b == 0) {
                    if let (Ok(keyword), Ok(value)) = (
                        std::str::from_utf8(&chunk_data[..null_pos]),
                        std::str::from_utf8(&chunk_data[null_pos + 1..]),
                    ) {
                        check_text_chunk(keyword, value, &mut signals);
                    }
                }
            }
            b"iTXt" => {
                if let Some(null_pos) = chunk_data.iter().position(|&b| b == 0) {
                    if let Ok(keyword) = std::str::from_utf8(&chunk_data[..null_pos]) {
                        let rest = &chunk_data[null_pos + 1..];
                        let mut nulls_found = 0;
                        let mut text_start = 0;
                        for (i, &b) in rest.iter().enumerate() {
                            if b == 0 {
                                nulls_found += 1;
                                if nulls_found == 3 {
                                    text_start = i + 1;
                                    break;
                                }
                            }
                        }
                        if text_start > 0 && text_start < rest.len() {
                            if let Ok(value) = std::str::from_utf8(&rest[text_start..]) {
                                check_text_chunk(keyword, value, &mut signals);
                            }
                        }
                    }
                }
            }
            b"IEND" => break,
            _ => {}
        }
        pos = chunk_data_end + 4;
    }
    Ok(signals)
}

fn check_text_chunk(keyword: &str, value: &str, signals: &mut Vec<Signal>) {
    let keyword_lower = keyword.to_lowercase();
    let is_relevant = RELEVANT_KEYWORDS
        .iter()
        .any(|k| keyword_lower == k.to_lowercase());
    if !is_relevant {
        return;
    }
    if let Some(tool_name) = known_tools::match_ai_tool(value) {
        signals.push(
            SignalBuilder::new(
                SignalSource::PngText,
                Confidence::Low,
                "signal_png_text_chunk",
            )
            .param("keyword", keyword)
            .tool(tool_name)
            .detail(keyword, truncate(value, 200))
            .build(),
        );
    }
}

fn truncate(s: &str, max: usize) -> String {
    let mut chars = s.chars();
    let truncated: String = chars.by_ref().take(max).collect();
    if chars.next().is_none() {
        truncated
    } else {
        format!("{}...", truncated)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::NamedTempFile;

    fn append_png_chunk(buf: &mut Vec<u8>, chunk_type: &[u8; 4], data: &[u8]) {
        buf.extend_from_slice(&(data.len() as u32).to_be_bytes());
        buf.extend_from_slice(chunk_type);
        buf.extend_from_slice(data);
        buf.extend_from_slice(&[0u8; 4]);
    }

    fn build_png_with_itxt(keyword: &str, text: &str) -> Vec<u8> {
        let mut png = b"\x89PNG\r\n\x1a\n".to_vec();
        append_png_chunk(&mut png, b"IHDR", &[0u8; 13]);

        let mut itxt_data = Vec::new();
        itxt_data.extend_from_slice(keyword.as_bytes());
        itxt_data.extend_from_slice(b"\x00\x00\x00\x00\x00");
        itxt_data.extend_from_slice(text.as_bytes());
        append_png_chunk(&mut png, b"iTXt", &itxt_data);

        append_png_chunk(&mut png, b"IEND", &[]);
        png
    }

    #[test]
    fn truncate_ascii_shorter_equal_and_longer() {
        let short = "a".repeat(50);
        assert_eq!(truncate(&short, 200), short);

        let exact = "a".repeat(200);
        assert_eq!(truncate(&exact, 200), exact);

        let long = "a".repeat(205);
        assert_eq!(truncate(&long, 200), format!("{}...", "a".repeat(200)));
    }

    #[test]
    fn truncate_zero_max() {
        assert_eq!(truncate("", 0), "");
        assert_eq!(truncate("abc", 0), "...");
        assert_eq!(truncate("测试", 0), "...");
    }

    #[test]
    fn truncate_multibyte_cjk_crossing_byte_200() {
        // 12 ASCII bytes + 64 * 3 UTF-8 bytes = 204 bytes; byte 200 falls inside '测' (198..201).
        let repro = format!("Midjourney  {}", "测".repeat(64));
        assert!(repro.len() > 200);
        assert!(!repro.is_char_boundary(200));
        assert_eq!(truncate(&repro, 200), repro);

        // Over 200 characters of CJK should truncate cleanly at 200 characters.
        let long_cjk = "测".repeat(205);
        assert_eq!(truncate(&long_cjk, 200), format!("{}...", "测".repeat(200)));
    }

    #[test]
    fn truncate_four_byte_emoji() {
        // 1 ASCII byte + 50 * 4 UTF-8 bytes = 201 bytes; byte 200 falls inside '🚀' (197..201).
        let emoji_crossing_200 = format!("a{}", "🚀".repeat(50));
        assert!(emoji_crossing_200.len() > 200);
        assert!(!emoji_crossing_200.is_char_boundary(200));
        assert_eq!(truncate(&emoji_crossing_200, 200), emoji_crossing_200);

        // Exact 200 emoji chars: no ellipsis.
        let exact_emoji = "🚀".repeat(200);
        assert_eq!(truncate(&exact_emoji, 200), exact_emoji);

        // Over 200 emoji chars: truncated at 200 chars with ellipsis.
        let long_emoji = "🚀".repeat(205);
        assert_eq!(
            truncate(&long_emoji, 200),
            format!("{}...", "🚀".repeat(200))
        );
    }

    #[test]
    fn detect_handles_utf8_itxt_crossing_byte_200() {
        let text_value = format!("Midjourney {}", "测".repeat(64));
        let png = build_png_with_itxt("Software", &text_value);

        let mut file = NamedTempFile::new().expect("create temp png");
        file.write_all(&png).expect("write png bytes");

        let signals = detect(file.path()).expect("detect png text");
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].tool.as_deref(), Some("midjourney"));
        assert_eq!(signals[0].details.len(), 1);
        assert_eq!(signals[0].details[0].0, "Software");
        assert!(signals[0].details[0].1.ends_with(&text_value));
    }

    #[test]
    fn detect_truncates_long_utf8_itxt_at_char_boundary() {
        let text_value = format!("Midjourney {}", "测".repeat(200));
        let png = build_png_with_itxt("Software", &text_value);

        let mut file = NamedTempFile::new().expect("create temp png");
        file.write_all(&png).expect("write png bytes");

        let signals = detect(file.path()).expect("detect png text");
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].tool.as_deref(), Some("midjourney"));
        assert_eq!(signals[0].details.len(), 1);
        assert_eq!(signals[0].details[0].0, "Software");
        assert!(signals[0].details[0].1.ends_with("..."));
        assert_eq!(signals[0].details[0].1.chars().count(), 203);
    }
}
