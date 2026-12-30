#![cfg(not(target_arch = "wasm32"))]

use assert_cmd::cargo_bin_cmd;
use predicates::prelude::*;
use std::fs::File;
use std::io::Write;
use std::path::Path;

fn write_minimal_wav(path: &Path, sample_rate: u32, info_software: Option<&[u8]>) {
    let channels = 1u16;
    let bits_per_sample = 16u16;
    let num_samples = 4096usize;
    let byte_rate = sample_rate * channels as u32 * bits_per_sample as u32 / 8;
    let block_align = channels * bits_per_sample / 8;
    let data_size = (num_samples * block_align as usize) as u32;

    let mut list_chunk = Vec::new();
    if let Some(software) = info_software {
        let mut val = software.to_vec();
        val.push(0);
        if val.len() % 2 == 1 {
            val.push(0);
        }
        let mut info_body = Vec::new();
        info_body.extend_from_slice(b"INFO");
        info_body.extend_from_slice(b"ISFT");
        info_body.extend_from_slice(&(val.len() as u32).to_le_bytes());
        info_body.extend_from_slice(&val);

        list_chunk.extend_from_slice(b"LIST");
        list_chunk.extend_from_slice(&(info_body.len() as u32).to_le_bytes());
        list_chunk.extend_from_slice(&info_body);
    }

    let riff_size = 4 + (8 + 16) + list_chunk.len() as u32 + (8 + data_size);
    let mut f = File::create(path).unwrap();
    f.write_all(b"RIFF").unwrap();
    f.write_all(&riff_size.to_le_bytes()).unwrap();
    f.write_all(b"WAVE").unwrap();

    // fmt chunk
    f.write_all(b"fmt ").unwrap();
    f.write_all(&16u32.to_le_bytes()).unwrap();
    f.write_all(&1u16.to_le_bytes()).unwrap(); // PCM
    f.write_all(&channels.to_le_bytes()).unwrap();
    f.write_all(&sample_rate.to_le_bytes()).unwrap();
    f.write_all(&byte_rate.to_le_bytes()).unwrap();
    f.write_all(&block_align.to_le_bytes()).unwrap();
    f.write_all(&bits_per_sample.to_le_bytes()).unwrap();

    f.write_all(&list_chunk).unwrap();

    // data chunk
    f.write_all(b"data").unwrap();
    f.write_all(&data_size.to_le_bytes()).unwrap();
    let mut pcm = Vec::with_capacity(data_size as usize);
    for i in 0..num_samples {
        let sample = ((i as f32 * 0.1).sin() * 8000.0) as i16;
        pcm.extend_from_slice(&sample.to_le_bytes());
    }
    f.write_all(&pcm).unwrap();
}

fn write_test_png(path: &Path, seed: u8) {
    let width = 128u32;
    let height = 128u32;
    let mut img = image::RgbImage::new(width, height);
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        *pixel = image::Rgb([
            (x as u8).wrapping_add(seed),
            (y as u8).wrapping_mul(3).wrapping_add(seed),
            ((x ^ y) as u8).wrapping_add(seed),
        ]);
    }
    img.save(path).unwrap();
}

fn create_mixed_fixture_dir() -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    let sub_a = dir.path().join("alpha");
    let sub_b = dir.path().join("beta");
    std::fs::create_dir_all(&sub_a).unwrap();
    std::fs::create_dir_all(&sub_b).unwrap();

    write_test_png(&dir.path().join("01_midjourney_sample.png"), 10);
    write_test_png(&sub_a.join("02_plain_photo.png"), 20);
    write_test_png(&sub_b.join("03_dalle_render.png"), 30);
    write_minimal_wav(
        &sub_a.join("04_suno_track.wav"),
        24_000,
        Some(b"ElevenLabs"),
    );
    write_minimal_wav(&sub_b.join("05_clean_audio.wav"), 48_000, None);

    dir
}

#[test]
fn recursive_check_identical_json_and_human_output_across_jobs_1_and_4() {
    let dir = create_mixed_fixture_dir();
    let dir_arg = dir.path().to_str().unwrap();

    // JSON output comparison: --jobs 1 vs --jobs 4
    let json_seq = cargo_bin_cmd!("aic")
        .args([
            "--lang", "en", "--json", "check", "-r", "--deep", "--jobs", "1", dir_arg,
        ])
        .output()
        .unwrap();
    let json_par = cargo_bin_cmd!("aic")
        .args([
            "--lang", "en", "--json", "check", "-r", "--deep", "--jobs", "4", dir_arg,
        ])
        .output()
        .unwrap();

    assert_eq!(json_seq.status.code(), Some(0));
    assert_eq!(json_par.status.code(), Some(0));
    assert_eq!(
        json_seq.stdout, json_par.stdout,
        "JSON stdout must be byte-for-byte identical between --jobs 1 and --jobs 4"
    );

    // Verify deterministic sorted order in JSON output
    let parsed: serde_json::Value = serde_json::from_slice(&json_par.stdout).unwrap();
    let files = parsed["files"].as_array().unwrap();
    assert_eq!(files.len(), 5);
    let paths: Vec<&str> = files.iter().map(|f| f["path"].as_str().unwrap()).collect();
    let mut sorted_paths = paths.clone();
    sorted_paths.sort();
    assert_eq!(paths, sorted_paths);

    // Human output comparison: --jobs 1 vs -j 4
    let human_seq = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "--no-color",
            "check",
            "-r",
            "--deep",
            "--jobs",
            "1",
            dir_arg,
        ])
        .output()
        .unwrap();
    let human_par = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "--no-color",
            "check",
            "-r",
            "--deep",
            "-j",
            "4",
            dir_arg,
        ])
        .output()
        .unwrap();

    assert_eq!(human_seq.status.code(), Some(0));
    assert_eq!(human_par.status.code(), Some(0));
    assert_eq!(
        human_seq.stdout, human_par.stdout,
        "Human stdout must be byte-for-byte identical between --jobs 1 and -j 4"
    );
}

#[test]
fn check_rejects_jobs_zero_with_clap_error() {
    let dir = tempfile::tempdir().unwrap();
    let file_path = dir.path().join("sample.png");
    write_test_png(&file_path, 1);

    cargo_bin_cmd!("aic")
        .args(["check", "--jobs", "0", file_path.to_str().unwrap()])
        .assert()
        .failure()
        .code(2)
        .stderr(predicate::str::contains("--jobs"));
}

#[test]
fn check_preserves_exit_codes_quiet_and_min_confidence_in_parallel() {
    let dir = create_mixed_fixture_dir();
    let dir_arg = dir.path().to_str().unwrap();

    // High min-confidence filters out all low/medium signals in this synthetic dir -> exit 1
    let seq_high = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "--quiet",
            "check",
            "-r",
            "--min-confidence",
            "high",
            "--jobs",
            "1",
            dir_arg,
        ])
        .output()
        .unwrap();
    let par_high = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "--quiet",
            "check",
            "-r",
            "--min-confidence",
            "high",
            "--jobs",
            "4",
            dir_arg,
        ])
        .output()
        .unwrap();

    assert_eq!(seq_high.status.code(), Some(1));
    assert_eq!(par_high.status.code(), Some(1));
    assert!(seq_high.stdout.is_empty());
    assert!(par_high.stdout.is_empty());

    // Single-file check works with default jobs and --jobs 4
    let single_file = dir.path().join("01_midjourney_sample.png");
    let single_out = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "--json",
            "check",
            "--jobs",
            "4",
            single_file.to_str().unwrap(),
        ])
        .output()
        .unwrap();
    assert_eq!(single_out.status.code(), Some(0));
    let parsed: serde_json::Value = serde_json::from_slice(&single_out.stdout).unwrap();
    assert_eq!(parsed["summary"]["total"], 1);
    assert_eq!(parsed["summary"]["ai_detected"], 1);
}
