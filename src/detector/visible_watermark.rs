use anyhow::{Context, Result};
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::watermark_core::{
    analyze_visible_gray, VisibleDebugEvent, WatermarkConfidence, VISIBLE_MAX_DIM,
};

/// Detect visible AI watermark badges in image corner regions.
///
/// Looks for the characteristic pattern of Chinese AI regulatory watermarks:
/// bright text overlay in corners (e.g., "AI生成", "即梦AI").
/// Uses a bottom-up approach: finds bright text clusters first, then validates.
pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let img = image::open(path).context("Failed to open image for visible watermark analysis")?;
    detect_image(&img)
}

pub fn detect_image(img: &image::DynamicImage) -> Result<Vec<Signal>> {
    let resized;
    let img = if img.width() > VISIBLE_MAX_DIM || img.height() > VISIBLE_MAX_DIM {
        resized = img.resize(
            VISIBLE_MAX_DIM,
            VISIBLE_MAX_DIM,
            image::imageops::FilterType::Lanczos3,
        );
        &resized
    } else {
        img
    };

    let (w, h) = (img.width(), img.height());
    let gray = img.to_luma8();
    let debug = std::env::var("AIC_DEBUG").is_ok();

    let report = analyze_visible_gray(gray.as_raw(), w, h);

    if debug {
        for event in &report.debug_events {
            match event {
                VisibleDebugEvent::InsufficientTextRows {
                    corner,
                    region_mean,
                    bright_threshold,
                    total_text_rows,
                } => {
                    eprintln!(
                        "  [debug] Visible watermark {}: region_mean={:.1} bright_thr={} text_rows={}",
                        corner.name(),
                        region_mean,
                        bright_threshold,
                        total_text_rows
                    );
                }
                VisibleDebugEvent::ClusterEvaluated {
                    corner,
                    region_mean,
                    bbox_x0,
                    bbox_y0,
                    bbox_x1,
                    bbox_y1,
                    bright_ratio,
                    text_row_fraction,
                    is_bimodal,
                    indicator_count,
                } => {
                    eprintln!(
                        "  [debug] Visible watermark {}: region_mean={:.1} bbox=({},{})..({},{}) bright_ratio={:.3} text_rows={:.3} bimodal={} indicators={}",
                        corner.name(),
                        region_mean,
                        bbox_x0,
                        bbox_y0,
                        bbox_x1,
                        bbox_y1,
                        bright_ratio,
                        text_row_fraction,
                        is_bimodal,
                        indicator_count
                    );
                }
            }
        }
    }

    let signals = report
        .detections
        .into_iter()
        .map(|hit| {
            let confidence = match hit.confidence {
                WatermarkConfidence::Medium => Confidence::Medium,
                WatermarkConfidence::Low => Confidence::Low,
            };
            let msg_key = if hit.is_known_ai_badge {
                "signal_visible_watermark_badge"
            } else {
                "signal_visible_watermark_generic"
            };
            let indicators_str = hit.indicators.join("; ");

            SignalBuilder::new(SignalSource::Watermark, confidence, msg_key)
                .param("corner", hit.corner.name())
                .param("indicators", &indicators_str)
                .detail("corner", hit.corner.name())
                .detail(
                    "region_mean_luminance",
                    format!("{:.1}", hit.region_mean_luminance),
                )
                .detail(
                    "bright_pixel_ratio",
                    format!("{:.3}", hit.bright_pixel_ratio),
                )
                .detail("text_row_fraction", format!("{:.3}", hit.text_row_fraction))
                .detail("indicator_count", hit.indicator_count.to_string())
                .build()
        })
        .collect();

    Ok(signals)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{GrayImage, Luma};

    /// Save image to a temp file with .png extension so image::open() can detect the format.
    fn save_tmp_png(img: &GrayImage) -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.png");
        img.save(&path).unwrap();
        dir
    }

    /// Create a test image with bright "text" runs in a corner.
    fn make_image_with_text_overlay(
        width: u32,
        height: u32,
        bg_lum: u8,
        text_lum: u8,
        text_rect: (u32, u32, u32, u32),
    ) -> GrayImage {
        let (text_x, text_y, text_w, text_h) = text_rect;
        let mut img = GrayImage::from_pixel(width, height, Luma([bg_lum]));

        // Simulate text runs (alternating bright/dark horizontal segments)
        for y in text_y..text_y + text_h {
            if y >= height {
                break;
            }
            let mut x = text_x + 2;
            while x + 5 < text_x + text_w && x + 5 < width {
                // Bright run of ~4px
                for dx in 0..4 {
                    img.put_pixel(x + dx, y, Luma([text_lum]));
                }
                x += 7; // Gap between runs
            }
        }

        img
    }

    #[test]
    fn test_detects_text_in_top_left() {
        // 800x600 image, gray background, white text overlay in top-left
        let img = make_image_with_text_overlay(800, 600, 100, 220, (10, 10, 100, 30));
        let dir = save_tmp_png(&img);

        let signals = detect(&dir.path().join("test.png")).unwrap();
        assert!(
            !signals.is_empty(),
            "Expected visible watermark detection for text in top-left"
        );
        let desc = &signals[0].description;
        assert!(
            desc.contains("top-left"),
            "Expected top-left corner, got: {}",
            desc
        );
    }

    #[test]
    fn test_detects_text_in_bottom_right() {
        // Bright text in bottom-right corner
        let img = make_image_with_text_overlay(800, 600, 80, 230, (690, 565, 100, 25));
        let dir = save_tmp_png(&img);

        let signals = detect(&dir.path().join("test.png")).unwrap();
        assert!(
            !signals.is_empty(),
            "Expected visible watermark detection for text in bottom-right"
        );
    }

    #[test]
    fn test_no_detection_on_uniform_image() {
        let img = GrayImage::from_pixel(800, 600, Luma([128]));
        let dir = save_tmp_png(&img);

        let signals = detect(&dir.path().join("test.png")).unwrap();
        assert!(
            signals.is_empty(),
            "Uniform image should not trigger detection"
        );
    }

    #[test]
    fn test_no_detection_on_small_image() {
        let img = GrayImage::from_pixel(100, 100, Luma([128]));
        let dir = save_tmp_png(&img);

        let signals = detect(&dir.path().join("test.png")).unwrap();
        assert!(signals.is_empty(), "Small image should be skipped");
    }
    #[test]
    fn test_detect_image_matches_detect_path() {
        let img = make_image_with_text_overlay(800, 600, 100, 220, (10, 10, 100, 30));
        let dir = save_tmp_png(&img);
        let path = dir.path().join("test.png");

        let from_path = detect(&path).unwrap();
        let decoded = image::open(&path).unwrap();
        let from_image = detect_image(&decoded).unwrap();
        assert_eq!(from_path.len(), from_image.len());
        assert!(!from_image.is_empty());
        assert_eq!(from_path[0].confidence, from_image[0].confidence);
        assert_eq!(from_path[0].description, from_image[0].description);
        assert_eq!(from_path[0].details, from_image[0].details);
    }
}
