use anyhow::{Context, Result};
use std::ffi::{OsStr, OsString};
use std::io::{BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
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

    // Get video duration and dimensions in one ffprobe call
    let Some(video_info) = get_video_info(&input_arg) else {
        if debug {
            eprintln!("  [debug] Watermark video: could not determine duration or dimensions");
        }
        return Ok(vec![]);
    };
    if video_info.duration < 0.5 {
        return Ok(vec![]);
    }

    let (target_w, target_h) =
        compute_scaled_video_dimensions(video_info.width, video_info.height, VISIBLE_MAX_DIM);
    let Some(frame_byte_len) = (target_w as usize)
        .checked_mul(target_h as usize)
        .and_then(|pixels| pixels.checked_mul(3))
    else {
        return Ok(vec![]);
    };
    if frame_byte_len == 0 {
        return Ok(vec![]);
    }

    // Extract frames at evenly spaced positions (25%, 50%, 75%) in one ffmpeg process
    let timestamps: Vec<f64> = (1..=VIDEO_FRAME_COUNT)
        .map(|i| video_info.duration * i as f64 / (VIDEO_FRAME_COUNT as f64 + 1.0))
        .collect();
    let ffmpeg_args = build_ffmpeg_frames_args(&input_arg, &timestamps, target_w, target_h);

    let mut child = match Command::new("ffmpeg")
        .args(&ffmpeg_args)
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
    {
        Ok(child) => child,
        Err(e) => {
            if debug {
                eprintln!("  [debug] Watermark video ffmpeg spawn: {}", e);
            }
            return Ok(vec![]);
        }
    };

    let Some(stdout) = child.stdout.take() else {
        let _ = child.kill();
        let _ = child.wait();
        return Ok(vec![]);
    };

    let mut reader = BufReader::new(stdout);
    let mut frame_buf = vec![0u8; frame_byte_len];
    let mut all_signals = Vec::new();
    let mut early_exit = false;

    for (idx, &timestamp) in timestamps.iter().enumerate() {
        let frame_num = idx + 1;
        if let Err(e) = reader.read_exact(&mut frame_buf) {
            if debug {
                eprintln!(
                    "  [debug] Watermark video frame {} read failed: {}",
                    frame_num, e
                );
            }
            break;
        }

        if debug {
            eprintln!(
                "  [debug] Watermark video: analyzing frame {} at {:.1}s ({}x{})",
                frame_num, timestamp, target_w, target_h
            );
        }

        let raw_bytes = std::mem::take(&mut frame_buf);
        let Some(rgb_img) = image::RgbImage::from_raw(target_w, target_h, raw_bytes) else {
            if debug {
                eprintln!(
                    "  [debug] Watermark video frame {} invalid raw RGB buffer",
                    frame_num
                );
            }
            break;
        };
        let frame_img = image::DynamicImage::ImageRgb8(rgb_img);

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
                // One positive frame is enough evidence; stop ffmpeg immediately
                early_exit = true;
                break;
            }
            Ok(_) => {}
            Err(e) => {
                if debug {
                    eprintln!("  [debug] Watermark video frame {}: {}", frame_num, e);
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
                    eprintln!(
                        "  [debug] Visible watermark video frame {}: {}",
                        frame_num, e
                    );
                }
            }
        }

        // Reclaim the backing buffer for the next raw frame
        frame_buf = frame_img.into_rgb8().into_raw();
    }

    drop(reader);
    if early_exit {
        let _ = child.kill();
    }
    let _ = child.wait();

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

#[derive(Debug, Clone, Copy, PartialEq)]
struct VideoProbeInfo {
    duration: f64,
    width: u32,
    height: u32,
}

fn build_ffprobe_duration_args(input_arg: &OsStr) -> Vec<OsString> {
    vec![
        OsString::from("-v"),
        OsString::from("quiet"),
        OsString::from("-protocol_whitelist"),
        OsString::from("file"),
        OsString::from("-select_streams"),
        OsString::from("v:0"),
        OsString::from("-print_format"),
        OsString::from("default=noprint_wrappers=1:nokey=0"),
        OsString::from("-show_entries"),
        OsString::from("format=duration:stream=width,height"),
        OsString::from("-i"),
        input_arg.to_os_string(),
    ]
}

fn parse_ffprobe_video_info(stdout: &str) -> Option<VideoProbeInfo> {
    let mut duration: Option<f64> = None;
    let mut width: Option<u32> = None;
    let mut height: Option<u32> = None;

    for line in stdout.lines() {
        let Some((key, val)) = line.trim().split_once('=') else {
            continue;
        };
        let val = val.trim();
        match key.trim() {
            "duration" if duration.is_none() => {
                if let Ok(d) = val.parse::<f64>() {
                    if d.is_finite() && d > 0.0 {
                        duration = Some(d);
                    }
                }
            }
            "width" if width.is_none() => {
                if let Ok(w) = val.parse::<u32>() {
                    if w > 0 {
                        width = Some(w);
                    }
                }
            }
            "height" if height.is_none() => {
                if let Ok(h) = val.parse::<u32>() {
                    if h > 0 {
                        height = Some(h);
                    }
                }
            }
            _ => {}
        }
    }

    Some(VideoProbeInfo {
        duration: duration?,
        width: width?,
        height: height?,
    })
}

fn compute_scaled_video_dimensions(width: u32, height: u32, max_dim: u32) -> (u32, u32) {
    if width == 0 || height == 0 || max_dim == 0 {
        return (0, 0);
    }
    if width <= max_dim && height <= max_dim {
        return (width, height);
    }
    let scale = (max_dim as f64 / width as f64).min(max_dim as f64 / height as f64);
    let scaled_w = ((width as f64 * scale).round() as u32).clamp(1, max_dim);
    let scaled_h = ((height as f64 * scale).round() as u32).clamp(1, max_dim);
    (scaled_w, scaled_h)
}

fn build_ffmpeg_frames_args(
    input_arg: &OsStr,
    timestamps: &[f64],
    target_w: u32,
    target_h: u32,
) -> Vec<OsString> {
    let mut args = Vec::with_capacity(timestamps.len() * 6 + 9);
    for &timestamp in timestamps {
        args.push(OsString::from("-protocol_whitelist"));
        args.push(OsString::from("file"));
        args.push(OsString::from("-ss"));
        args.push(OsString::from(format!("{:.2}", timestamp)));
        args.push(OsString::from("-i"));
        args.push(input_arg.to_os_string());
    }

    let mut filter_parts = Vec::with_capacity(timestamps.len() + 1);
    for idx in 0..timestamps.len() {
        filter_parts.push(format!(
            "[{idx}:v:0]trim=end_frame=1,setpts=PTS-STARTPTS,scale={target_w}:{target_h}:flags=lanczos,format=rgb24[v{idx}]"
        ));
    }
    let output_label = if timestamps.len() == 1 {
        "[v0]".to_string()
    } else {
        let mut concat_inputs = String::new();
        for idx in 0..timestamps.len() {
            concat_inputs.push_str(&format!("[v{idx}]"));
        }
        filter_parts.push(format!(
            "{concat_inputs}concat=n={}:v=1:a=0[out]",
            timestamps.len()
        ));
        "[out]".to_string()
    };

    args.push(OsString::from("-filter_complex"));
    args.push(OsString::from(filter_parts.join(";")));
    args.push(OsString::from("-map"));
    args.push(OsString::from(output_label));
    args.push(OsString::from("-f"));
    args.push(OsString::from("rawvideo"));
    args.push(OsString::from("-pix_fmt"));
    args.push(OsString::from("rgb24"));
    args.push(OsString::from("pipe:1"));
    args
}

fn get_video_info(input_arg: &OsStr) -> Option<VideoProbeInfo> {
    let ffprobe_args = build_ffprobe_duration_args(input_arg);
    let output = Command::new("ffprobe").args(&ffprobe_args).output().ok()?;
    if !output.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    parse_ffprobe_video_info(&stdout)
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
        let timestamps = [1.0, 2.0, 3.0];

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
            assert_has_flag_value(
                &ffprobe_args,
                "-show_entries",
                "format=duration:stream=width,height",
            );

            let ffmpeg_args = build_ffmpeg_frames_args(&input_arg, &timestamps, 1280, 720);
            let input_positions: Vec<usize> = ffmpeg_args
                .iter()
                .enumerate()
                .filter_map(|(idx, arg)| (arg == "-i").then_some(idx))
                .collect();
            assert_eq!(
                input_positions.len(),
                timestamps.len(),
                "expected one -i per timestamp"
            );

            let wl_positions: Vec<usize> = ffmpeg_args
                .iter()
                .enumerate()
                .filter_map(|(idx, arg)| (arg == "-protocol_whitelist").then_some(idx))
                .collect();
            assert_eq!(
                wl_positions.len(),
                timestamps.len(),
                "expected -protocol_whitelist before every -i"
            );

            let expected_input = ffmpeg_file_arg(&canonical);
            for (&wl_pos, &in_pos) in wl_positions.iter().zip(input_positions.iter()) {
                assert!(
                    wl_pos < in_pos,
                    "-protocol_whitelist must appear before each -i"
                );
                assert_eq!(
                    ffmpeg_args.get(wl_pos + 1).map(OsString::as_os_str),
                    Some(OsStr::new("file"))
                );
                let input = ffmpeg_args
                    .get(in_pos + 1)
                    .expect("missing input argument after -i");
                assert_eq!(input, &expected_input);
                assert!(input.to_string_lossy().starts_with("file:"));
            }

            assert_has_flag_value(&ffmpeg_args, "-f", "rawvideo");
            assert_has_flag_value(&ffmpeg_args, "-pix_fmt", "rgb24");
            assert_eq!(ffmpeg_args.last(), Some(&OsString::from("pipe:1")));
        }
    }

    #[test]
    fn test_parse_ffprobe_video_info_and_scaled_dimensions() {
        let info =
            parse_ffprobe_video_info("width=1920\nheight=1080\nduration=12.345000\n").unwrap();
        assert_eq!(info.width, 1920);
        assert_eq!(info.height, 1080);
        assert!((info.duration - 12.345).abs() < 1e-6);

        // VISIBLE_MAX_DIM is 2048: 1920x1080 stays unscaled, 4K scales down preserving aspect ratio.
        assert_eq!(
            compute_scaled_video_dimensions(1920, 1080, VISIBLE_MAX_DIM),
            (1920, 1080)
        );
        assert_eq!(
            compute_scaled_video_dimensions(3840, 2160, VISIBLE_MAX_DIM),
            (2048, 1152)
        );
        assert_eq!(
            compute_scaled_video_dimensions(2160, 3840, VISIBLE_MAX_DIM),
            (1152, 2048)
        );
        assert_eq!(
            compute_scaled_video_dimensions(1920, 1080, 1280),
            (1280, 720)
        );
        assert_eq!(parse_ffprobe_video_info("width=1920\nduration=N/A\n"), None);
    }

    #[test]
    fn test_raw_rgb24_frame_matches_bmp_detect_and_visible_watermark() {
        let img = image::RgbImage::from_fn(256, 256, |x, y| {
            image::Rgb([(x % 256) as u8, (y % 256) as u8, ((x + y) % 256) as u8])
        });
        let raw_rgb = img.as_raw().clone();
        let dynamic_from_raw =
            image::DynamicImage::ImageRgb8(image::RgbImage::from_raw(256, 256, raw_rgb).unwrap());
        let dynamic_original = image::DynamicImage::ImageRgb8(img);

        let inv_orig = detect_image(&dynamic_original).unwrap();
        let inv_raw = detect_image(&dynamic_from_raw).unwrap();
        assert_eq!(inv_orig.len(), inv_raw.len());
        for (a, b) in inv_orig.iter().zip(inv_raw.iter()) {
            assert_eq!(a.confidence, b.confidence);
            assert_eq!(a.description, b.description);
            assert_eq!(a.details, b.details);
        }

        let vis_orig = super::super::visible_watermark::detect_image(&dynamic_original).unwrap();
        let vis_raw = super::super::visible_watermark::detect_image(&dynamic_from_raw).unwrap();
        assert_eq!(vis_orig.len(), vis_raw.len());
        for (a, b) in vis_orig.iter().zip(vis_raw.iter()) {
            assert_eq!(a.confidence, b.confidence);
            assert_eq!(a.description, b.description);
            assert_eq!(a.details, b.details);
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
