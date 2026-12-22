use anyhow::{Context, Result};
use std::path::Path;
use std::process::Command;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::i18n;
use crate::watermark_core::{
    best_cross_channel_agreement, estimate_noise_level, extract_dct_coeffs, DWT_BLOCK,
};

const MAX_DIM: u32 = 1024;
const MIN_DIM: usize = 64;
const QUANT_STEP: f64 = 36.0;
const ALT_QUANT_STEPS: &[f64] = &[25.0, 30.0, 40.0, 50.0];
const EMBED_INDICES: &[usize] = &[1, 2, 10, 11];
const MIN_INDICATORS: usize = 2;
const NOISE_ASYMMETRY_THRESHOLD: f64 = 0.08;
const BIT_AGREEMENT_THRESHOLD: f64 = 0.62;

// "Exceptionally strong" thresholds — when individual indicators far exceed their
// base thresholds, we upgrade confidence even with only 2/3 indicators firing.
const STRONG_BIT_AGREEMENT: f64 = 0.90;
const STRONG_ENERGY_SPREAD: f64 = 1.0;
const STRONG_NOISE_ASYMMETRY: f64 = 0.25;

pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let img = image::open(path).context("Failed to open image for watermark analysis")?;
    detect_image(&img)
}

pub fn detect_image(img: &image::DynamicImage) -> Result<Vec<Signal>> {
    let resized;
    let img = if img.width() > MAX_DIM || img.height() > MAX_DIM {
        resized = img.resize(MAX_DIM, MAX_DIM, image::imageops::FilterType::Lanczos3);
        &resized
    } else {
        img
    };

    let rgba = img.to_rgba8();
    let (width, height) = rgba.dimensions();
    let (w, h) = (width as usize, height as usize);
    if w < MIN_DIM || h < MIN_DIM {
        return Ok(vec![]);
    }

    let debug = std::env::var("AIC_DEBUG").is_ok();
    let mut indicators: Vec<&str> = Vec::new();
    let mut details = Vec::new();
    let mut has_exceptionally_strong = false;

    let channels = extract_rgb_channels(&rgba, w, h);
    let cw = w - (w % 2);
    let ch = h - (h % 2);
    if cw < DWT_BLOCK * 4 || ch < DWT_BLOCK * 4 {
        return Ok(vec![]);
    }

    let channel_pixels: Vec<Vec<f64>> = channels
        .iter()
        .map(|channel| {
            channel
                .iter()
                .take(ch * w)
                .enumerate()
                .filter_map(|(i, &v)| if i % w < cw { Some(v) } else { None })
                .collect()
        })
        .collect();

    let channel_subbands: Vec<DwtSubbands> = channel_pixels
        .iter()
        .map(|px| haar_dwt_2d(px, cw, ch))
        .collect();
    let sub_w = cw / 2;
    let sub_h = ch / 2;

    // Analysis 1: Channel noise asymmetry
    let channel_noises: Vec<f64> = channels
        .iter()
        .map(|c| estimate_noise_level(c, w, h))
        .collect();
    let mean_noise = channel_noises.iter().sum::<f64>() / 3.0;
    if mean_noise > 0.01 {
        let max_noise = channel_noises.iter().cloned().fold(f64::MIN, f64::max);
        let min_noise = channel_noises.iter().cloned().fold(f64::MAX, f64::min);
        let asymmetry = (max_noise - min_noise) / mean_noise;
        if debug {
            eprintln!(
                "  [debug] Watermark noise: R={:.3} G={:.3} B={:.3} asymmetry={:.3}",
                channel_noises[0], channel_noises[1], channel_noises[2], asymmetry
            );
        }
        details.push(("noise_asymmetry".to_string(), format!("{:.3}", asymmetry)));
        if asymmetry > NOISE_ASYMMETRY_THRESHOLD {
            indicators.push("channel noise asymmetry");
            if asymmetry > STRONG_NOISE_ASYMMETRY {
                has_exceptionally_strong = true;
            }
        }
    }

    // Analysis 2: Cross-channel bit agreement
    let all_quant_steps: Vec<f64> = std::iter::once(QUANT_STEP)
        .chain(ALT_QUANT_STEPS.iter().copied())
        .collect();
    let channel_coeffs: Vec<Vec<f64>> = channel_subbands
        .iter()
        .map(|sb| extract_dct_coeffs(&sb.ll, sub_w, sub_h, EMBED_INDICES))
        .collect();
    let (best_agreement, best_q) = best_cross_channel_agreement(&channel_coeffs, &all_quant_steps);
    if debug {
        eprintln!(
            "  [debug] Watermark cross-channel bit agreement: {:.3} (q={:.0})",
            best_agreement, best_q
        );
    }
    details.push((
        "cross_channel_agreement".to_string(),
        format!("{:.3}", best_agreement),
    ));
    if best_agreement > BIT_AGREEMENT_THRESHOLD {
        indicators.push("cross-channel bit consistency");
        details.push(("best_quant_step".to_string(), format!("{:.0}", best_q)));
        if best_agreement > STRONG_BIT_AGREEMENT {
            has_exceptionally_strong = true;
        }
    }

    // Analysis 3: DWT residual energy ratio
    let mut energy_ratios = Vec::new();
    for (ch_idx, sb) in channel_subbands.iter().enumerate() {
        let ll_energy: f64 = sb.ll.iter().map(|v| v * v).sum::<f64>();
        let detail_energy: f64 = sb.lh.iter().map(|v| v * v).sum::<f64>()
            + sb.hl.iter().map(|v| v * v).sum::<f64>()
            + sb.hh.iter().map(|v| v * v).sum::<f64>();
        if ll_energy > 0.0 {
            let ratio = detail_energy / ll_energy;
            energy_ratios.push(ratio);
            if debug {
                let ch_name = ["R", "G", "B"][ch_idx];
                eprintln!(
                    "  [debug] Watermark energy ratio ch={}: {:.6}",
                    ch_name, ratio
                );
            }
        }
    }
    if energy_ratios.len() >= 2 {
        let max_ratio = energy_ratios.iter().cloned().fold(f64::MIN, f64::max);
        let min_ratio = energy_ratios.iter().cloned().fold(f64::MAX, f64::min);
        let mean_ratio = energy_ratios.iter().sum::<f64>() / energy_ratios.len() as f64;
        if mean_ratio > 0.0 {
            let ratio_spread = (max_ratio - min_ratio) / mean_ratio;
            details.push((
                "energy_ratio_spread".to_string(),
                format!("{:.4}", ratio_spread),
            ));
            if debug {
                eprintln!(
                    "  [debug] Watermark energy ratio spread: {:.4}",
                    ratio_spread
                );
            }
            if ratio_spread > 0.25 {
                indicators.push("asymmetric DWT energy distribution");
                if ratio_spread > STRONG_ENERGY_SPREAD {
                    has_exceptionally_strong = true;
                }
            }
        }
    }

    // Emit signal
    if indicators.len() >= MIN_INDICATORS {
        let strong = indicators.len() >= 3 || (indicators.len() >= 2 && has_exceptionally_strong);
        let strength_key = if strong {
            "signal_watermark_strong"
        } else {
            "signal_watermark_moderate"
        };
        let confidence = if strong {
            Confidence::Medium
        } else {
            Confidence::Low
        };
        let strength = i18n::t(strength_key, &[]);
        let indicators_str = indicators.join("; ");

        Ok(vec![SignalBuilder::new(
            SignalSource::Watermark,
            confidence,
            "signal_watermark_detected",
        )
        .param("strength", &strength)
        .param("indicators", &indicators_str)
        .details(details)
        .build()])
    } else {
        Ok(vec![])
    }
}

fn extract_rgb_channels(rgba: &image::RgbaImage, w: usize, h: usize) -> [Vec<f64>; 3] {
    let mut r = Vec::with_capacity(w * h);
    let mut g = Vec::with_capacity(w * h);
    let mut b = Vec::with_capacity(w * h);
    for y in 0..h {
        for x in 0..w {
            let pixel = rgba.get_pixel(x as u32, y as u32);
            r.push(pixel[0] as f64);
            g.push(pixel[1] as f64);
            b.push(pixel[2] as f64);
        }
    }
    [r, g, b]
}

struct DwtSubbands {
    ll: Vec<f64>,
    lh: Vec<f64>,
    hl: Vec<f64>,
    hh: Vec<f64>,
}

fn haar_dwt_2d(data: &[f64], width: usize, height: usize) -> DwtSubbands {
    let half_w = width / 2;
    let half_h = height / 2;
    let inv_sqrt2 = 1.0 / std::f64::consts::SQRT_2;
    let mut row_low = vec![0.0; half_w * height];
    let mut row_high = vec![0.0; half_w * height];
    for y in 0..height {
        for x in 0..half_w {
            let a = data[y * width + 2 * x];
            let b = data[y * width + 2 * x + 1];
            row_low[y * half_w + x] = (a + b) * inv_sqrt2;
            row_high[y * half_w + x] = (a - b) * inv_sqrt2;
        }
    }
    let mut ll = vec![0.0; half_w * half_h];
    let mut lh = vec![0.0; half_w * half_h];
    let mut hl = vec![0.0; half_w * half_h];
    let mut hh = vec![0.0; half_w * half_h];
    for x in 0..half_w {
        for y in 0..half_h {
            let a_low = row_low[2 * y * half_w + x];
            let b_low = row_low[(2 * y + 1) * half_w + x];
            ll[y * half_w + x] = (a_low + b_low) * inv_sqrt2;
            lh[y * half_w + x] = (a_low - b_low) * inv_sqrt2;
            let a_high = row_high[2 * y * half_w + x];
            let b_high = row_high[(2 * y + 1) * half_w + x];
            hl[y * half_w + x] = (a_high + b_high) * inv_sqrt2;
            hh[y * half_w + x] = (a_high - b_high) * inv_sqrt2;
        }
    }
    DwtSubbands { ll, lh, hl, hh }
}

/// Number of frames to extract from a video for watermark analysis.
const VIDEO_FRAME_COUNT: usize = 3;

/// Analyze video frames for invisible watermarks by extracting keyframes via ffmpeg.
/// Returns empty if ffmpeg is not available or extraction fails.
pub fn detect_video(path: &Path) -> Result<Vec<Signal>> {
    let debug = std::env::var("AIC_DEBUG").is_ok();

    // Check if ffmpeg is available
    if Command::new("ffmpeg").arg("-version").output().is_err() {
        if debug {
            eprintln!("  [debug] Watermark video: ffmpeg not found, skipping frame analysis");
        }
        return Ok(vec![]);
    }

    // Get video duration via ffprobe
    let duration = get_video_duration(path);
    if duration.is_none() {
        if debug {
            eprintln!("  [debug] Watermark video: could not determine duration");
        }
        return Ok(vec![]);
    }
    let duration = duration.unwrap();
    if duration < 0.5 {
        return Ok(vec![]);
    }

    let tmp_dir = tempfile::tempdir().context("Failed to create temp dir for video frames")?;
    let mut all_signals = Vec::new();

    // Extract frames at evenly spaced positions (25%, 50%, 75%)
    for i in 1..=VIDEO_FRAME_COUNT {
        let timestamp = duration * i as f64 / (VIDEO_FRAME_COUNT as f64 + 1.0);
        let frame_path = tmp_dir.path().join(format!("frame_{}.png", i));

        let status = Command::new("ffmpeg")
            .args([
                "-ss",
                &format!("{:.2}", timestamp),
                "-i",
                &path.to_string_lossy(),
                "-frames:v",
                "1",
                "-q:v",
                "1",
                &frame_path.to_string_lossy(),
                "-y",
            ])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();

        if let Ok(s) = status {
            if s.success() && frame_path.exists() {
                if debug {
                    eprintln!(
                        "  [debug] Watermark video: analyzing frame {} at {:.1}s",
                        i, timestamp
                    );
                }
                let frame_img = match image::open(&frame_path) {
                    Ok(img) => img,
                    Err(e) => {
                        if debug {
                            eprintln!("  [debug] Watermark video frame {} open: {}", i, e);
                        }
                        continue;
                    }
                };
                // Invisible watermark analysis
                match detect_image(&frame_img) {
                    Ok(signals) if !signals.is_empty() => {
                        // Re-wrap signals with video frame context
                        for signal in signals {
                            let frame_confidence = signal.confidence;
                            let indicators = signal
                                .details
                                .iter()
                                .map(|(k, v)| format!("{}={}", k, v))
                                .collect::<Vec<_>>()
                                .join(", ");
                            all_signals.push(
                                SignalBuilder::new(
                                    SignalSource::Watermark,
                                    frame_confidence,
                                    "signal_video_frame_watermark",
                                )
                                .param("frame", format!("{:.1}s", timestamp))
                                .param(
                                    "indicators",
                                    if indicators.is_empty() {
                                        &signal.description
                                    } else {
                                        &indicators
                                    },
                                )
                                .details(signal.details)
                                .build(),
                            );
                        }
                        // One positive frame is enough evidence
                        break;
                    }
                    Ok(_) => {}
                    Err(e) => {
                        if debug {
                            eprintln!("  [debug] Watermark video frame {}: {}", i, e);
                        }
                    }
                }

                // Visible watermark analysis on the same decoded frame
                match super::visible_watermark::detect_image(&frame_img) {
                    Ok(signals) if !signals.is_empty() => {
                        all_signals.extend(signals);
                    }
                    Ok(_) => {}
                    Err(e) => {
                        if debug {
                            eprintln!("  [debug] Visible watermark video frame {}: {}", i, e);
                        }
                    }
                }
            }
        }
    }

    Ok(all_signals)
}

fn get_video_duration(path: &Path) -> Option<f64> {
    let output = Command::new("ffprobe")
        .args([
            "-v",
            "quiet",
            "-print_format",
            "default=noprint_wrappers=1:nokey=1",
            "-show_entries",
            "format=duration",
            &path.to_string_lossy(),
        ])
        .output()
        .ok()?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    stdout.trim().parse::<f64>().ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::watermark_core::{apply_2d_dct_4x4, quantize_bit};

    fn extract_bits(
        ll_subband: &[f64],
        width: usize,
        height: usize,
        quant_step: f64,
        coeff_indices: &[usize],
    ) -> Vec<u8> {
        extract_dct_coeffs(ll_subband, width, height, coeff_indices)
            .into_iter()
            .map(|coeff| quantize_bit(coeff, quant_step))
            .collect()
    }

    #[test]
    fn test_haar_dwt_2d_identity() {
        let data = vec![100.0; 16];
        let result = haar_dwt_2d(&data, 4, 4);
        for v in &result.lh {
            assert!(v.abs() < 1e-10);
        }
        for v in &result.hl {
            assert!(v.abs() < 1e-10);
        }
        for v in &result.hh {
            assert!(v.abs() < 1e-10);
        }
        assert!(result.ll[0] > 0.0);
    }

    #[test]
    fn test_haar_dwt_2d_edge() {
        let mut data = vec![0.0; 64];
        for y in 0..8 {
            for x in (1..8).step_by(2) {
                data[y * 8 + x] = 200.0;
            }
        }
        let result = haar_dwt_2d(&data, 8, 8);
        let hl_energy: f64 = result.hl.iter().map(|v| v * v).sum();
        assert!(hl_energy > 0.0);
    }

    #[test]
    fn test_dct_ortho_energy_preservation() {
        let mut block = [
            1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 11.0, 12.0, 13.0, 14.0, 15.0, 16.0,
        ];
        let energy_before: f64 = block.iter().map(|x| x * x).sum();
        apply_2d_dct_4x4(&mut block);
        let energy_after: f64 = block.iter().map(|x| x * x).sum();
        assert!(
            (energy_before - energy_after).abs() < 0.1,
            "before={:.1}, after={:.1}",
            energy_before,
            energy_after
        );
    }

    #[test]
    fn test_noise_level_constant() {
        let data = vec![128.0; 100 * 100];
        let noise = estimate_noise_level(&data, 100, 100);
        assert!(noise < 0.1, "got {}", noise);
    }

    #[test]
    fn test_extract_bits_deterministic() {
        let data = vec![42.0; 128 * 128];
        let bits1 = extract_bits(&data, 128, 128, 36.0, &[1, 2]);
        let bits2 = extract_bits(&data, 128, 128, 36.0, &[1, 2]);
        assert_eq!(bits1, bits2);
        assert!(!bits1.is_empty());
    }

    #[test]
    fn test_detect_image_matches_detect_path() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("sample.png");
        let img = image::RgbImage::from_fn(256, 256, |x, y| {
            image::Rgb([(x % 256) as u8, (y % 256) as u8, ((x + y) % 256) as u8])
        });
        img.save(&path).unwrap();

        let from_path = detect(&path).unwrap();
        let decoded = image::open(&path).unwrap();
        let from_image = detect_image(&decoded).unwrap();
        assert_eq!(from_path.len(), from_image.len());
        for (a, b) in from_path.iter().zip(from_image.iter()) {
            assert_eq!(a.confidence, b.confidence);
            assert_eq!(a.description, b.description);
            assert_eq!(a.details, b.details);
        }
    }
}
