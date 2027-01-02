use anyhow::Result;
use std::fs::File;
use std::io::Read;
#[cfg(test)]
use std::io::{Seek, SeekFrom};
use std::path::Path;

use super::{Signal, SignalBuilder, SignalSource};
use crate::mp4_metadata_core::{self, parse_mp4_reader, Mp4HitKind, Mp4MetadataHit};

/// Fast check for an `ftyp` box within the first 64 bytes of a file.
pub fn has_ftyp_header(path: &Path) -> bool {
    let Ok(file) = File::open(path) else {
        return false;
    };
    let mut header = Vec::with_capacity(64);
    if file.take(64).read_to_end(&mut header).is_err() {
        return false;
    }
    mp4_metadata_core::is_mp4_like(&header)
}

pub fn detect_bytes(data: &[u8]) -> Vec<Signal> {
    mp4_metadata_core::detect(data)
        .into_iter()
        .map(signal_from_hit)
        .collect()
}

/// Combined result of a single-pass MP4 metadata scan.
pub struct Mp4DetectionResult {
    pub signals: Vec<Signal>,
    pub software_info: Vec<(String, String)>,
}

/// Parse an MP4 file once and return both AI signals and informational software entries.
pub fn detect_with_software(path: &Path) -> Result<Mp4DetectionResult> {
    let mut file = File::open(path)?;
    let parsed = parse_mp4_reader(&mut file, true)?;
    if !parsed.has_ftyp {
        return Ok(Mp4DetectionResult {
            signals: vec![],
            software_info: vec![],
        });
    }
    let signals =
        mp4_metadata_core::detect_from_parts(&parsed.ilst_entries, parsed.mdat_prefix.as_deref())
            .into_iter()
            .map(signal_from_hit)
            .collect();
    let software_info = extract_software_from_entries(&parsed.ilst_entries);
    Ok(Mp4DetectionResult {
        signals,
        software_info,
    })
}

pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let mut file = File::open(path)?;
    let parsed = parse_mp4_reader(&mut file, true)?;
    if !parsed.has_ftyp {
        return Ok(vec![]);
    }
    Ok(
        mp4_metadata_core::detect_from_parts(&parsed.ilst_entries, parsed.mdat_prefix.as_deref())
            .into_iter()
            .map(signal_from_hit)
            .collect(),
    )
}

fn signal_from_hit(hit: Mp4MetadataHit) -> Signal {
    let signal = |key| SignalBuilder::new(SignalSource::Mp4Metadata, hit.confidence.into(), key);
    let builder = match hit.kind {
        Mp4HitKind::ToolMatch { label, value } => signal("signal_mp4_tool_match")
            .param("label", label)
            .param("value", value),
        Mp4HitKind::AigcLabel {
            produce_id: Some(id),
        } => signal("signal_mp4_aigc_label_id").param("id", id),
        Mp4HitKind::AigcLabel { produce_id: None } => signal("signal_mp4_aigc_label"),
        Mp4HitKind::SeiMarker { marker } => {
            signal("signal_mp4_sei_watermark").param("marker", marker)
        }
        Mp4HitKind::RawMarker { marker } => signal("signal_mp4_raw_marker").param("marker", marker),
    };
    builder
        .tool_opt(hit.tool)
        .details(hit.details)
        .evidence(hit.evidence)
        .build()
}

/// Known non-AI creation software patterns for informational reporting.
const SOFTWARE_PATTERNS: &[(&str, &str)] = &[
    ("remotion", "Remotion"),
    ("lavf", "FFmpeg"),
    ("lavc", "FFmpeg"),
    ("ffmpeg", "FFmpeg"),
    ("premiere", "Adobe Premiere Pro"),
    ("after effects", "Adobe After Effects"),
    ("davinci resolve", "DaVinci Resolve"),
    ("final cut", "Final Cut Pro"),
    ("imovie", "iMovie"),
    ("handbrake", "HandBrake"),
    ("obs", "OBS Studio"),
    ("kdenlive", "Kdenlive"),
    ("shotcut", "Shotcut"),
    ("blender", "Blender"),
    ("capcut", "CapCut"),
    ("剪映", "CapCut"),
];

fn extract_software_from_entries(entries: &[(String, String)]) -> Vec<(String, String)> {
    let mut result = Vec::new();
    let info_keys: &[&str] = &["\u{a9}too", "\u{a9}swr", "\u{a9}cmt"];
    for (key, value) in entries {
        let is_info_key = info_keys.iter().any(|k| key.eq_ignore_ascii_case(k));
        if !is_info_key || value.is_empty() {
            continue;
        }
        let lower = value.to_lowercase();
        // Skip if it matches an AI tool (those are handled by detect())
        if crate::known_tools::match_ai_tool(value).is_some() {
            continue;
        }
        for &(pattern, label) in SOFTWARE_PATTERNS {
            if lower.contains(pattern) {
                let label_str = match key.as_str() {
                    "\u{a9}too" => "Encoder",
                    "\u{a9}swr" => "Software",
                    "\u{a9}cmt" => "Comment",
                    _ => key.as_str(),
                };
                result.push((label_str.to_string(), format!("{} ({})", value, label)));
                break;
            }
        }
    }
    result
}

/// Detect creation software from MP4 metadata (informational, not AI-related).
#[deprecated(note = "use `mp4_metadata::detect_with_software` instead")]
pub fn detect_software(path: &Path) -> Result<Vec<(String, String)>> {
    let mut file = File::open(path)?;
    let parsed = parse_mp4_reader(&mut file, false)?;
    if !parsed.has_ftyp {
        return Ok(vec![]);
    }
    Ok(extract_software_from_entries(&parsed.ilst_entries))
}

pub fn dump_info(path: &Path) -> Result<Vec<(String, String)>> {
    let mut file = File::open(path)?;
    let parsed = parse_mp4_reader(&mut file, true)?;
    if !parsed.has_ftyp {
        return Ok(vec![]);
    }
    let mut props = parsed.ilst_entries;
    if let Some(scan_data) = parsed.mdat_prefix.as_deref() {
        for (marker, tool_name, in_sei) in mp4_metadata_core::find_vendor_markers(scan_data) {
            let label = if in_sei {
                "SEI watermark"
            } else {
                "mdat marker (unverified)"
            };
            props.push((label.to_string(), format!("{marker} ({tool_name})")));
        }
    }
    Ok(props)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::detector::{Confidence, EvidenceKind};

    #[test]
    fn test_parse_standard_ilst() {
        let value = b"Google";
        let data_atom_size: u32 = 8 + 8 + value.len() as u32;
        let item_size: u32 = 8 + data_atom_size;
        let ilst_size: u32 = 8 + item_size;
        let mut buf = Vec::new();
        buf.extend_from_slice(&ilst_size.to_be_bytes());
        buf.extend_from_slice(b"ilst");
        buf.extend_from_slice(&item_size.to_be_bytes());
        buf.extend_from_slice(&[0xa9, b't', b'o', b'o']);
        buf.extend_from_slice(&data_atom_size.to_be_bytes());
        buf.extend_from_slice(b"data");
        buf.extend_from_slice(&[0, 0, 0, 1]);
        buf.extend_from_slice(&[0, 0, 0, 0]);
        buf.extend_from_slice(value);
        let entries = mp4_metadata_core::parse_ilst_standard(&buf, 8, buf.len());
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].0, "\u{a9}too");
        assert_eq!(entries[0].1, "Google");
    }

    use crate::test_fixtures::build_mp4_box as mp4_with_box;

    fn minimal_mp4_with_mdat(payload: &[u8]) -> Vec<u8> {
        let mut out = mp4_with_box(b"ftyp", b"isom\0\0\0\0isommp42");
        out.extend_from_slice(&mp4_with_box(b"mdat", payload));
        out
    }

    #[test]
    fn test_detect_bytes_reports_a_raw_marker_as_a_heuristic() {
        let data = minimal_mp4_with_mdat(b"prefix kling-ai suffix");
        let signals = detect_bytes(&data);
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].tool.as_deref(), Some("kling"));
        assert_eq!(signals[0].confidence, Confidence::Low);
        assert_eq!(signals[0].evidence, EvidenceKind::Heuristic);
    }

    struct CountingReader<R> {
        inner: R,
        bytes_read: u64,
    }

    impl<R: Read> Read for CountingReader<R> {
        fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
            let n = self.inner.read(buf)?;
            self.bytes_read += n as u64;
            Ok(n)
        }
    }

    impl<R: Seek> Seek for CountingReader<R> {
        fn seek(&mut self, pos: SeekFrom) -> std::io::Result<u64> {
            self.inner.seek(pos)
        }
    }

    fn make_ilst_item(tag: &[u8; 4], value: &[u8]) -> Vec<u8> {
        let mut data_payload = Vec::new();
        data_payload.extend_from_slice(&[0, 0, 0, 1]);
        data_payload.extend_from_slice(&[0, 0, 0, 0]);
        data_payload.extend_from_slice(value);
        let data_box = mp4_with_box(b"data", &data_payload);
        mp4_with_box(tag, &data_box)
    }

    fn make_moov_with_ilst(items: &[(&[u8; 4], &[u8])]) -> Vec<u8> {
        let mut ilst_payload = Vec::new();
        for &(tag, val) in items {
            ilst_payload.extend_from_slice(&make_ilst_item(tag, val));
        }
        let ilst_box = mp4_with_box(b"ilst", &ilst_payload);
        let mut meta_payload = vec![0u8; 4]; // version + flags
        meta_payload.extend_from_slice(&ilst_box);
        let meta_box = mp4_with_box(b"meta", &meta_payload);
        let udta_box = mp4_with_box(b"udta", &meta_box);
        mp4_with_box(b"moov", &udta_box)
    }

    #[test]
    fn test_parse_mp4_reader_bounds_mdat_and_seeks_to_trailing_moov() {
        let mdat_size = 12 * 1_048_576usize;
        let mut mdat_payload = vec![0u8; mdat_size];
        mdat_payload[100..108].copy_from_slice(b"kling-ai");

        let mut mp4 = mp4_with_box(b"ftyp", b"isom\0\0\0\0isommp42");
        mp4.extend_from_slice(&mp4_with_box(b"mdat", &mdat_payload));
        mp4.extend_from_slice(&make_moov_with_ilst(&[
            (&[0xa9, b't', b'o', b'o'], b"Lavf60.16.100"),
            (b"AIGC", br#"{"Label":"1","ProduceID":"p-1"}"#),
        ]));

        let mut reader = CountingReader {
            inner: std::io::Cursor::new(&mp4),
            bytes_read: 0,
        };
        let parsed = parse_mp4_reader(&mut reader, true).unwrap();
        assert!(parsed.has_ftyp);
        assert!(
            reader.bytes_read < 1_100_000,
            "Expected bounded read < 1.1 MiB on 12 MiB MP4, read {} bytes",
            reader.bytes_read
        );

        let hits = mp4_metadata_core::detect_from_parts(
            &parsed.ilst_entries,
            parsed.mdat_prefix.as_deref(),
        );
        assert!(hits.iter().any(|h| h.tool.as_deref() == Some("kling")));
        assert!(hits
            .iter()
            .any(|h| matches!(h.kind, Mp4HitKind::AigcLabel { .. })));

        let sw = extract_software_from_entries(&parsed.ilst_entries);
        assert_eq!(sw.len(), 1);
        assert!(sw[0].1.contains("FFmpeg"));

        // Software-only pass skips mdat entirely
        let mut sw_reader = CountingReader {
            inner: std::io::Cursor::new(&mp4),
            bytes_read: 0,
        };
        let sw_parsed = parse_mp4_reader(&mut sw_reader, false).unwrap();
        assert!(sw_parsed.has_ftyp);
        assert!(sw_parsed.mdat_prefix.is_none());
        assert!(
            sw_reader.bytes_read < 4096,
            "Expected software-only pass to skip mdat, read {} bytes",
            sw_reader.bytes_read
        );
    }

    #[test]
    fn test_parse_mp4_reader_handles_extended_64bit_box_size() {
        let mut mp4 = mp4_with_box(b"ftyp", b"isom\0\0\0\0isommp42");
        let mdat_payload = vec![0u8; 4096];
        let ext_size = (16 + mdat_payload.len()) as u64;
        mp4.extend_from_slice(&1u32.to_be_bytes());
        mp4.extend_from_slice(b"mdat");
        mp4.extend_from_slice(&ext_size.to_be_bytes());
        mp4.extend_from_slice(&mdat_payload);
        mp4.extend_from_slice(&make_moov_with_ilst(&[(
            &[0xa9, b't', b'o', b'o'],
            b"Runway Gen-3",
        )]));

        let mut reader = std::io::Cursor::new(&mp4);
        let parsed = parse_mp4_reader(&mut reader, true).unwrap();
        assert!(parsed.has_ftyp);
        assert_eq!(parsed.ilst_entries.len(), 1);
        assert_eq!(parsed.ilst_entries[0].1, "Runway Gen-3");
    }
}
