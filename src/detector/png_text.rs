use anyhow::Result;
use std::fs;
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::metadata_core;

pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let data = fs::read(path)?;
    Ok(metadata_core::detect_png_text(&data)
        .into_iter()
        .map(|hit| {
            SignalBuilder::new(
                SignalSource::PngText,
                Confidence::Low,
                "signal_png_text_chunk",
            )
            .param("keyword", &hit.keyword)
            .tool(hit.tool)
            .detail(hit.keyword, metadata_core::truncate_chars(&hit.value, 200))
            .build()
        })
        .collect())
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
        assert_eq!(metadata_core::truncate_chars(&short, 200), short);

        let exact = "a".repeat(200);
        assert_eq!(metadata_core::truncate_chars(&exact, 200), exact);

        let long = "a".repeat(205);
        assert_eq!(
            metadata_core::truncate_chars(&long, 200),
            format!("{}...", "a".repeat(200))
        );
    }

    #[test]
    fn truncate_zero_max() {
        assert_eq!(metadata_core::truncate_chars("", 0), "");
        assert_eq!(metadata_core::truncate_chars("abc", 0), "...");
        assert_eq!(metadata_core::truncate_chars("测试", 0), "...");
    }

    #[test]
    fn truncate_multibyte_cjk_crossing_byte_200() {
        // 12 ASCII bytes + 64 * 3 UTF-8 bytes = 204 bytes; byte 200 falls inside '测' (198..201).
        let repro = format!("Midjourney  {}", "测".repeat(64));
        assert!(repro.len() > 200);
        assert!(!repro.is_char_boundary(200));
        assert_eq!(metadata_core::truncate_chars(&repro, 200), repro);

        // Over 200 characters of CJK should truncate cleanly at 200 characters.
        let long_cjk = "测".repeat(205);
        assert_eq!(
            metadata_core::truncate_chars(&long_cjk, 200),
            format!("{}...", "测".repeat(200))
        );
    }

    #[test]
    fn truncate_four_byte_emoji() {
        // 1 ASCII byte + 50 * 4 UTF-8 bytes = 201 bytes; byte 200 falls inside '🚀' (197..201).
        let emoji_crossing_200 = format!("a{}", "🚀".repeat(50));
        assert!(emoji_crossing_200.len() > 200);
        assert!(!emoji_crossing_200.is_char_boundary(200));
        assert_eq!(
            metadata_core::truncate_chars(&emoji_crossing_200, 200),
            emoji_crossing_200
        );

        // Exact 200 emoji chars: no ellipsis.
        let exact_emoji = "🚀".repeat(200);
        assert_eq!(
            metadata_core::truncate_chars(&exact_emoji, 200),
            exact_emoji
        );

        // Over 200 emoji chars: truncated at 200 chars with ellipsis.
        let long_emoji = "🚀".repeat(205);
        assert_eq!(
            metadata_core::truncate_chars(&long_emoji, 200),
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
