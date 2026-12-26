#![cfg(not(target_arch = "wasm32"))]

use aicheck::detector;
use std::fs::File;
use std::io::Write;
use std::time::Instant;

fn mp4_box(box_type: &[u8; 4], payload: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(8 + payload.len());
    let size = (8 + payload.len()) as u32;
    out.extend_from_slice(&size.to_be_bytes());
    out.extend_from_slice(box_type);
    out.extend_from_slice(payload);
    out
}

fn make_moov_with_tool_and_software() -> Vec<u8> {
    let make_item = |tag: &[u8; 4], value: &[u8]| {
        let mut data_payload = Vec::with_capacity(8 + value.len());
        data_payload.extend_from_slice(&[0, 0, 0, 1, 0, 0, 0, 0]);
        data_payload.extend_from_slice(value);
        mp4_box(tag, &mp4_box(b"data", &data_payload))
    };

    let mut ilst_payload = Vec::new();
    ilst_payload.extend_from_slice(&make_item(&[0xa9, b't', b'o', b'o'], b"Lavf60.16.100"));
    ilst_payload.extend_from_slice(&make_item(
        b"AIGC",
        br#"{"Label":"1","ProduceID":"large-fixture-1"}"#,
    ));

    let ilst = mp4_box(b"ilst", &ilst_payload);
    let mut meta_payload = vec![0u8; 4];
    meta_payload.extend_from_slice(&ilst);
    let meta = mp4_box(b"meta", &meta_payload);
    let udta = mp4_box(b"udta", &meta);
    mp4_box(b"moov", &udta)
}

#[test]
fn large_mp4_regression_detects_signals_and_software_fast() {
    let dir = tempfile::tempdir().unwrap();
    let mp4_path = dir.path().join("large_synthetic.mp4");

    let mdat_payload_len: u32 = 24 * 1_048_576; // 24 MiB
    let moov = make_moov_with_tool_and_software();

    {
        let mut f = File::create(&mp4_path).unwrap();
        f.write_all(&mp4_box(b"ftyp", b"isom\0\0\0\0isommp42"))
            .unwrap();
        // Write mdat header + 1 MiB prefix with a SEI unit (length, NAL header,
        // payload type, marker) + 23 MiB zeroes
        f.write_all(&(8 + mdat_payload_len).to_be_bytes()).unwrap();
        f.write_all(b"mdat").unwrap();
        let mut first_chunk = vec![0u8; 1_048_576];
        first_chunk[..14].copy_from_slice(b"\0\0\0\x0a\x06\x05kling-ai");
        f.write_all(&first_chunk).unwrap();
        let zero_chunk = vec![0u8; 1_048_576];
        for _ in 0..23 {
            f.write_all(&zero_chunk).unwrap();
        }
        f.write_all(&moov).unwrap();
    }

    let start = Instant::now();
    let report = detector::run_all_detectors(&mp4_path, false);
    let elapsed = start.elapsed();

    assert_eq!(report.mime_type.as_deref(), Some("video/mp4"));
    assert!(report.ai_generated);
    assert!(
        report
            .signals
            .iter()
            .any(|s| s.tool.as_deref() == Some("kling")),
        "Expected SEI marker signal"
    );
    assert!(
        report
            .signals
            .iter()
            .any(|s| s.details.iter().any(|(k, _)| k == "AIGC")),
        "Expected AIGC label signal from trailing moov"
    );
    assert!(
        report
            .software_info
            .iter()
            .any(|(k, v)| k == "Encoder" && v.contains("FFmpeg")),
        "Expected informational software_info from single MP4 pass"
    );

    let info = detector::mp4_metadata::dump_info(&mp4_path).unwrap();
    assert!(info
        .iter()
        .any(|(k, v)| k == "SEI watermark" && v.contains("kling")));
    assert!(info.iter().any(|(k, _)| k == "AIGC"));

    eprintln!(
        "[perf] 24 MiB synthetic MP4 run_all_detectors completed in {:?}",
        elapsed
    );
}

#[test]
fn large_wav_regression_detects_info_and_spectral_fast() {
    let dir = tempfile::tempdir().unwrap();
    let wav_path = dir.path().join("large_synthetic.wav");

    let sample_rate = 48_000u32;
    let channels = 1u16;
    let bits_per_sample = 16u16;
    let byte_rate = sample_rate * channels as u32 * bits_per_sample as u32 / 8;
    let block_align = channels * bits_per_sample / 8;
    let data_size: u32 = 24 * 1_048_576; // 24 MiB PCM payload

    let val = b"ElevenLabs TTS\0\0";
    let mut info_buf = Vec::new();
    info_buf.extend_from_slice(b"INFO");
    info_buf.extend_from_slice(b"ISFT");
    info_buf.extend_from_slice(&(val.len() as u32).to_le_bytes());
    info_buf.extend_from_slice(val);

    let riff_size = 4 + (8 + 16) + (8 + data_size) + (8 + info_buf.len() as u32);
    {
        let mut f = File::create(&wav_path).unwrap();
        f.write_all(b"RIFF").unwrap();
        f.write_all(&riff_size.to_le_bytes()).unwrap();
        f.write_all(b"WAVE").unwrap();
        f.write_all(b"fmt ").unwrap();
        f.write_all(&16u32.to_le_bytes()).unwrap();
        f.write_all(&1u16.to_le_bytes()).unwrap();
        f.write_all(&channels.to_le_bytes()).unwrap();
        f.write_all(&sample_rate.to_le_bytes()).unwrap();
        f.write_all(&byte_rate.to_le_bytes()).unwrap();
        f.write_all(&block_align.to_le_bytes()).unwrap();
        f.write_all(&bits_per_sample.to_le_bytes()).unwrap();
        f.write_all(b"data").unwrap();
        f.write_all(&data_size.to_le_bytes()).unwrap();
        let zero_chunk = vec![0u8; 1_048_576];
        for _ in 0..24 {
            f.write_all(&zero_chunk).unwrap();
        }
        f.write_all(b"LIST").unwrap();
        f.write_all(&(info_buf.len() as u32).to_le_bytes()).unwrap();
        f.write_all(&info_buf).unwrap();
    }

    let start = Instant::now();
    let report = detector::run_all_detectors(&wav_path, true);
    let elapsed = start.elapsed();

    assert_eq!(report.mime_type.as_deref(), Some("audio/x-wav"));
    assert!(report.ai_generated);
    assert!(
        report
            .signals
            .iter()
            .any(|s| s.tool.as_deref() == Some("elevenlabs")),
        "Expected ElevenLabs tool match from trailing LIST/INFO chunk"
    );

    let info = detector::wav_metadata::dump_info(&wav_path).unwrap();
    assert!(info
        .iter()
        .any(|(k, v)| k.contains("ISFT") && v == "ElevenLabs TTS"));

    eprintln!(
        "[perf] 24 MiB synthetic WAV run_all_detectors(deep=true) completed in {:?}",
        elapsed
    );
}
