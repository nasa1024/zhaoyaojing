use anyhow::{Context, Result};
use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::i18n;
use crate::watermark_core::{
    analyze_invisible_rgba, WatermarkConfidence, INVISIBLE_MAX_DIM, VISIBLE_MAX_DIM,
};

pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let img = image::open(path).context("Failed to open image for watermark analysis")?;
    detect_image(&img)
}

pub fn detect_image(img: &image::DynamicImage) -> Result<Vec<Signal>> {
    let resized;
    let img = if img.width() > INVISIBLE_MAX_DIM || img.height() > INVISIBLE_MAX_DIM {
        resized = img.resize(
            INVISIBLE_MAX_DIM,
            INVISIBLE_MAX_DIM,
            image::imageops::FilterType::Lanczos3,
        );
        &resized
    } else {
        img
    };

    let rgba = img.to_rgba8();
    let (width, height) = rgba.dimensions();
    let Some(report) = analyze_invisible_rgba(rgba.as_raw(), width, height) else {
        return Ok(vec![]);
    };

    let debug = std::env::var("AIC_DEBUG").is_ok();
    if debug {
        if let Some((channel_noises, asymmetry)) = report.debug.channel_noises {
            eprintln!(
                "  [debug] Watermark noise: R={:.3} G={:.3} B={:.3} asymmetry={:.3}",
                channel_noises[0], channel_noises[1], channel_noises[2], asymmetry
            );
        }
        eprintln!(
            "  [debug] Watermark cross-channel bit agreement: {:.3} (q={:.0})",
            report.debug.best_agreement, report.debug.best_q
        );
        for (ch_name, ratio) in &report.debug.energy_ratios {
            eprintln!(
                "  [debug] Watermark energy ratio ch={}: {:.6}",
                ch_name, ratio
            );
        }
        if let Some(ratio_spread) = report.debug.ratio_spread {
            eprintln!(
                "  [debug] Watermark energy ratio spread: {:.4}",
                ratio_spread
            );
        }
    }

    if let Some(hit) = report.hit {
        let strength_key = if hit.strong {
            "signal_watermark_strong"
        } else {
            "signal_watermark_moderate"
        };
        let confidence = match hit.confidence {
            WatermarkConfidence::Medium => Confidence::Medium,
            WatermarkConfidence::Low => Confidence::Low,
        };
        let strength = i18n::t(strength_key, &[]);
        let indicators_str = hit.indicators.join("; ");

        Ok(vec![SignalBuilder::new(
            SignalSource::Watermark,
            confidence,
            "signal_watermark_detected",
        )
        .param("strength", &strength)
        .param("indicators", &indicators_str)
        .details(hit.details)
        .build()])
    } else {
        Ok(vec![])
    }
}

/// Number of frames to extract from a video for watermark analysis.
const VIDEO_FRAME_COUNT: usize = 3;

fn is_ffmpeg_available() -> bool {
    static FFMPEG_AVAILABLE: OnceLock<bool> = OnceLock::new();
    *FFMPEG_AVAILABLE.get_or_init(|| {
        Command::new("ffmpeg")
            .arg("-version")
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    })
}

/// Analyze video frames for invisible watermarks by extracting keyframes via ffmpeg.
/// Returns empty if ffmpeg is not available or extraction fails.
pub fn detect_video(path: &Path) -> Result<Vec<Signal>> {
    let debug = std::env::var("AIC_DEBUG").is_ok();

    // Check if ffmpeg is available (cached for the lifetime of the process)
    if !is_ffmpeg_available() {
        if debug {
            eprintln!("  [debug] Watermark video: ffmpeg not found, skipping frame analysis");
        }
        return Ok(vec![]);
    }

    // Canonicalize the input path once and force FFmpeg's `file:` protocol.
    let input_arg = ffmpeg_file_input(path)?;

    // Get video duration via ffprobe
    let duration = get_video_duration(&input_arg);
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

    let mut all_signals = Vec::new();

    // Extract frames at evenly spaced positions (25%, 50%, 75%)
    for i in 1..=VIDEO_FRAME_COUNT {
        let timestamp = duration * i as f64 / (VIDEO_FRAME_COUNT as f64 + 1.0);
        let ffmpeg_args = build_ffmpeg_frame_args(&input_arg, timestamp);

        let output = match Command::new("ffmpeg")
            .args(&ffmpeg_args)
            .stderr(std::process::Stdio::null())
            .output()
        {
            Ok(output) => output,
            Err(e) => {
                if debug {
                    eprintln!("  [debug] Watermark video frame {} spawn: {}", i, e);
                }
                continue;
            }
        };

        if !output.status.success() || output.stdout.is_empty() {
            if debug {
                eprintln!(
                    "  [debug] Watermark video frame {} extraction failed or empty (status={})",
                    i, output.status
                );
            }
            continue;
        }

        if debug {
            eprintln!(
                "  [debug] Watermark video: analyzing frame {} at {:.1}s",
                i, timestamp
            );
        }

        let frame_img =
            match image::load_from_memory_with_format(&output.stdout, image::ImageFormat::Bmp) {
                Ok(img) => img,
                Err(e) => {
                    if debug {
                        eprintln!("  [debug] Watermark video frame {} decode: {}", i, e);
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

    Ok(all_signals)
}

#[cfg(any(windows, test))]
fn strip_windows_verbatim_prefix_wide(wide: &[u16]) -> Option<Vec<u16>> {
    const VERBATIM_PREFIX: &[u16] = &[b'\\' as u16, b'\\' as u16, b'?' as u16, b'\\' as u16];
    const VERBATIM_UNC_PREFIX: &[u16] = &[
        b'\\' as u16,
        b'\\' as u16,
        b'?' as u16,
        b'\\' as u16,
        b'U' as u16,
        b'N' as u16,
        b'C' as u16,
        b'\\' as u16,
    ];

    if let Some(rest) = wide.strip_prefix(VERBATIM_UNC_PREFIX) {
        let mut unc = Vec::with_capacity(rest.len() + 2);
        unc.push(b'\\' as u16);
        unc.push(b'\\' as u16);
        unc.extend_from_slice(rest);
        Some(unc)
    } else {
        wide.strip_prefix(VERBATIM_PREFIX).map(|rest| rest.to_vec())
    }
}

#[cfg(windows)]
fn normalize_path_for_ffmpeg(path: PathBuf) -> OsString {
    use std::os::windows::ffi::{OsStrExt, OsStringExt};

    let wide: Vec<u16> = path.as_os_str().encode_wide().collect();
    if let Some(stripped) = strip_windows_verbatim_prefix_wide(&wide) {
        OsString::from_wide(&stripped)
    } else {
        path.into_os_string()
    }
}

#[cfg(not(windows))]
fn normalize_path_for_ffmpeg(path: PathBuf) -> OsString {
    path.into_os_string()
}

fn ffmpeg_file_arg(path: &Path) -> OsString {
    let normalized = normalize_path_for_ffmpeg(path.to_path_buf());
    let mut arg = OsString::with_capacity(5 + normalized.len());
    arg.push("file:");
    arg.push(normalized);
    arg
}

fn ffmpeg_file_input(path: &Path) -> Result<OsString> {
    let canonical = std::fs::canonicalize(path)
        .with_context(|| format!("Failed to canonicalize video path: {}", path.display()))?;
    Ok(ffmpeg_file_arg(&canonical))
}

fn build_ffprobe_duration_args(input_arg: &OsStr) -> Vec<OsString> {
    vec![
        OsString::from("-v"),
        OsString::from("quiet"),
        OsString::from("-protocol_whitelist"),
        OsString::from("file"),
        OsString::from("-print_format"),
        OsString::from("default=noprint_wrappers=1:nokey=1"),
        OsString::from("-show_entries"),
        OsString::from("format=duration"),
        OsString::from("-i"),
        input_arg.to_os_string(),
    ]
}

fn build_ffmpeg_frame_args(input_arg: &OsStr, timestamp: f64) -> Vec<OsString> {
    vec![
        OsString::from("-protocol_whitelist"),
        OsString::from("file"),
        OsString::from("-ss"),
        OsString::from(format!("{:.2}", timestamp)),
        OsString::from("-i"),
        input_arg.to_os_string(),
        OsString::from("-frames:v"),
        OsString::from("1"),
        OsString::from("-vf"),
        OsString::from(format!(
            "scale=w='min(iw,{max_dim})':h='min(ih,{max_dim})':force_original_aspect_ratio=decrease:flags=lanczos",
            max_dim = VISIBLE_MAX_DIM
        )),
        OsString::from("-f"),
        OsString::from("image2pipe"),
        OsString::from("-c:v"),
        OsString::from("bmp"),
        OsString::from("pipe:1"),
    ]
}

fn get_video_duration(input_arg: &OsStr) -> Option<f64> {
    let ffprobe_args = build_ffprobe_duration_args(input_arg);
    let output = Command::new("ffprobe").args(&ffprobe_args).output().ok()?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    stdout.trim().parse::<f64>().ok()
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::fs::File;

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

    #[test]
    fn test_detect_image_from_in_memory_bmp() {
        let img = image::RgbImage::from_fn(256, 256, |x, y| {
            image::Rgb([(x % 256) as u8, (y % 256) as u8, ((x + y) % 256) as u8])
        });
        let dynamic = image::DynamicImage::ImageRgb8(img);

        let mut bmp_bytes = std::io::Cursor::new(Vec::new());
        dynamic
            .write_to(&mut bmp_bytes, image::ImageOutputFormat::Bmp)
            .unwrap();

        let decoded =
            image::load_from_memory_with_format(bmp_bytes.get_ref(), image::ImageFormat::Bmp)
                .unwrap();
        assert_eq!(decoded.width(), 256);
        assert_eq!(decoded.height(), 256);

        let from_original = detect_image(&dynamic).unwrap();
        let from_bmp = detect_image(&decoded).unwrap();
        assert_eq!(from_original.len(), from_bmp.len());
        for (a, b) in from_original.iter().zip(from_bmp.iter()) {
            assert_eq!(a.confidence, b.confidence);
            assert_eq!(a.description, b.description);
            assert_eq!(a.details, b.details);
        }
    }

    fn assert_has_flag_value(args: &[OsString], flag: &str, expected: &str) -> usize {
        let pos = args
            .iter()
            .position(|a| a == flag)
            .unwrap_or_else(|| panic!("missing {} flag", flag));
        assert_eq!(
            args.get(pos + 1).map(OsString::as_os_str),
            Some(OsStr::new(expected)),
            "{} must be set to {}",
            flag,
            expected
        );
        pos
    }

    fn assert_has_protocol_whitelist_file(args: &[OsString]) -> usize {
        assert_has_flag_value(args, "-protocol_whitelist", "file")
    }

    fn assert_has_file_input(args: &[OsString], expected_canonical: &Path) -> usize {
        let pos = args
            .iter()
            .position(|a| a == "-i")
            .expect("missing -i flag");
        let input = args.get(pos + 1).expect("missing input argument after -i");
        assert_eq!(input, &ffmpeg_file_arg(expected_canonical));
        assert!(
            input.to_string_lossy().starts_with("file:"),
            "input argument must start with file:, got {:?}",
            input
        );
        pos
    }

    #[test]
    fn test_ffmpeg_and_ffprobe_args_for_normal_and_adversarial_filenames() {
        let tmp_dir = tempfile::tempdir().unwrap();
        let expected_scale = format!(
            "scale=w='min(iw,{max_dim})':h='min(ih,{max_dim})':force_original_aspect_ratio=decrease:flags=lanczos",
            max_dim = VISIBLE_MAX_DIM
        );

        for filename in [
            "sample.mp4",
            "-MARKER_FLAG.mp4",
            "subfile:MARKER.mp4",
            "http:example.mp4",
        ] {
            let file_path = tmp_dir.path().join(filename);
            File::create(&file_path).unwrap();
            let canonical = std::fs::canonicalize(&file_path).unwrap();

            let input_arg = ffmpeg_file_input(&file_path).unwrap();
            assert_eq!(input_arg, ffmpeg_file_arg(&canonical));

            let ffprobe_args = build_ffprobe_duration_args(&input_arg);
            let probe_wl_pos = assert_has_protocol_whitelist_file(&ffprobe_args);
            let probe_input_pos = assert_has_file_input(&ffprobe_args, &canonical);
            assert!(
                probe_wl_pos < probe_input_pos,
                "-protocol_whitelist must appear before -i"
            );

            let ffmpeg_args = build_ffmpeg_frame_args(&input_arg, 2.5);
            let wl_pos = assert_has_protocol_whitelist_file(&ffmpeg_args);
            let input_pos = assert_has_file_input(&ffmpeg_args, &canonical);
            assert!(
                wl_pos < input_pos,
                "-protocol_whitelist must appear before -i"
            );
            assert_has_flag_value(&ffmpeg_args, "-vf", &expected_scale);
            assert_has_flag_value(&ffmpeg_args, "-f", "image2pipe");
            assert_has_flag_value(&ffmpeg_args, "-c:v", "bmp");
            assert_eq!(ffmpeg_args.last(), Some(&OsString::from("pipe:1")));
        }
    }

    #[test]
    fn test_ffmpeg_file_input_rejects_missing_path() {
        let tmp_dir = tempfile::tempdir().unwrap();
        let missing = tmp_dir.path().join("does_not_exist.mp4");
        assert!(ffmpeg_file_input(&missing).is_err());
    }

    // APFS rejects non-UTF-8 filenames at creation with EILSEQ (os error 92).
    #[cfg(all(unix, not(target_os = "macos")))]
    #[test]
    fn test_ffmpeg_file_input_preserves_non_utf8_filename() {
        use std::os::unix::ffi::OsStrExt;

        let tmp_dir = tempfile::tempdir().unwrap();
        let non_utf8 = OsStr::from_bytes(b"video-\xff-test.mp4");
        let file_path = tmp_dir.path().join(non_utf8);
        File::create(&file_path).unwrap();

        let input_arg = ffmpeg_file_input(&file_path).unwrap();
        let bytes = input_arg.as_bytes();
        assert!(bytes.starts_with(b"file:"));
        assert!(bytes.ends_with(b"video-\xff-test.mp4"));
    }

    #[test]
    fn test_strip_windows_verbatim_prefix_wide() {
        let drive: Vec<u16> = r"\\?\C:\Users\alice\video.mp4".encode_utf16().collect();
        let stripped_drive = strip_windows_verbatim_prefix_wide(&drive).unwrap();
        assert_eq!(
            String::from_utf16(&stripped_drive).unwrap(),
            r"C:\Users\alice\video.mp4"
        );

        let unc: Vec<u16> = r"\\?\UNC\server\share\video.mp4".encode_utf16().collect();
        let stripped_unc = strip_windows_verbatim_prefix_wide(&unc).unwrap();
        assert_eq!(
            String::from_utf16(&stripped_unc).unwrap(),
            r"\\server\share\video.mp4"
        );

        let regular: Vec<u16> = r"C:\Users\alice\video.mp4".encode_utf16().collect();
        assert_eq!(strip_windows_verbatim_prefix_wide(&regular), None);
    }
}
