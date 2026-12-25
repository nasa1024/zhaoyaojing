use anyhow::Result;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::mp4_metadata_core::{self, CoreConfidence, Mp4HitKind, Mp4MetadataHit};

const MAX_MDAT_SCAN_BYTES: u64 = 1_048_576;
const MAX_MOOV_BYTES: u64 = 64 * 1_048_576;

#[derive(Default)]
struct ParsedMp4 {
    has_ftyp: bool,
    ilst_entries: Vec<(String, String)>,
    mdat_prefix: Option<Vec<u8>>,
}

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

fn parse_mp4_reader<R: Read + Seek>(reader: &mut R, read_mdat: bool) -> Result<ParsedMp4> {
    let file_len = reader.seek(SeekFrom::End(0))?;
    reader.seek(SeekFrom::Start(0))?;

    let mut parsed = ParsedMp4::default();
    let mut found_moov = false;
    let mut pos: u64 = 0;

    while pos + 8 <= file_len {
        if !parsed.has_ftyp && pos + 8 > 64 {
            return Ok(ParsedMp4::default());
        }

        reader.seek(SeekFrom::Start(pos))?;
        let mut header = [0u8; 8];
        reader.read_exact(&mut header)?;

        let size = u32::from_be_bytes([header[0], header[1], header[2], header[3]]) as u64;
        let box_type = [header[4], header[5], header[6], header[7]];

        let (content_start, actual_size) = if size == 1 {
            if pos + 16 > file_len {
                break;
            }
            let mut ext_buf = [0u8; 8];
            reader.read_exact(&mut ext_buf)?;
            let ext = u64::from_be_bytes(ext_buf);
            if ext < 16 {
                break;
            }
            (pos + 16, ext)
        } else if size == 0 {
            (pos + 8, file_len - pos)
        } else {
            if size < 8 {
                break;
            }
            (pos + 8, size)
        };

        let box_end = pos.saturating_add(actual_size).min(file_len);
        if box_end <= pos {
            break;
        }

        if &box_type == b"ftyp" && pos + 8 <= 64 {
            parsed.has_ftyp = true;
        } else if &box_type == b"moov" && !found_moov && content_start < box_end {
            let moov_len = (box_end - content_start).min(MAX_MOOV_BYTES) as usize;
            let mut moov_buf = vec![0u8; moov_len];
            reader.read_exact(&mut moov_buf)?;
            parsed.ilst_entries = mp4_metadata_core::extract_ilst_entries_from_moov(&moov_buf);
            found_moov = true;
        } else if &box_type == b"mdat"
            && read_mdat
            && parsed.mdat_prefix.is_none()
            && content_start < box_end
        {
            let to_read = (box_end - content_start).min(MAX_MDAT_SCAN_BYTES) as usize;
            let mut mdat_buf = vec![0u8; to_read];
            reader.read_exact(&mut mdat_buf)?;
            parsed.mdat_prefix = Some(mdat_buf);
        }

        if parsed.has_ftyp && found_moov && (!read_mdat || parsed.mdat_prefix.is_some()) {
            break;
        }

        pos = box_end;
    }

    if !parsed.has_ftyp {
        return Ok(ParsedMp4::default());
    }

    Ok(parsed)
}

#[cfg(test)]
fn read_u32_be(data: &[u8], offset: usize) -> Option<u32> {
    if offset + 4 > data.len() {
        return None;
    }
    Some(u32::from_be_bytes([
        data[offset],
        data[offset + 1],
        data[offset + 2],
        data[offset + 3],
    ]))
}

#[cfg(test)]
struct BoxInfo {
    box_type: [u8; 4],
    content_start: usize,
    box_end: usize,
}

#[cfg(test)]
fn find_boxes(data: &[u8], start: usize, end: usize) -> Vec<BoxInfo> {
    let mut boxes = Vec::new();
    let mut pos = start;
    while pos + 8 <= end {
        let size = match read_u32_be(data, pos) {
            Some(s) => s as u64,
            None => break,
        };
        let mut box_type = [0u8; 4];
        box_type.copy_from_slice(&data[pos + 4..pos + 8]);
        let (content_start, actual_size) = if size == 1 {
            if pos + 16 > end {
                break;
            }
            let ext = u64::from_be_bytes([
                data[pos + 8],
                data[pos + 9],
                data[pos + 10],
                data[pos + 11],
                data[pos + 12],
                data[pos + 13],
                data[pos + 14],
                data[pos + 15],
            ]);
            (pos + 16, ext)
        } else if size == 0 {
            (pos + 8, (end - pos) as u64)
        } else {
            (pos + 8, size)
        };
        if actual_size < 8 {
            break;
        }
        let box_end = (pos as u64 + actual_size).min(end as u64) as usize;
        boxes.push(BoxInfo {
            box_type,
            content_start,
            box_end,
        });
        pos = box_end;
    }
    boxes
}

#[cfg(test)]
fn get_box(data: &[u8], start: usize, end: usize, box_type: &[u8; 4]) -> Option<(usize, usize)> {
    find_boxes(data, start, end)
        .into_iter()
        .find(|b| &b.box_type == box_type)
        .map(|b| (b.content_start, b.box_end))
}

#[cfg(test)]
fn box_type_to_string(box_type: &[u8; 4]) -> String {
    box_type.iter().map(|&b| b as char).collect()
}

#[cfg(test)]
fn parse_ilst_standard(data: &[u8], start: usize, end: usize) -> Vec<(String, String)> {
    let mut results = Vec::new();
    for item in find_boxes(data, start, end) {
        let key = box_type_to_string(&item.box_type);
        if let Some((data_cs, data_ce)) = get_box(data, item.content_start, item.box_end, b"data") {
            if data_ce - data_cs >= 8 {
                let value = String::from_utf8_lossy(&data[data_cs + 8..data_ce])
                    .trim_matches('\0')
                    .to_string();
                if !value.is_empty() {
                    results.push((key, value));
                }
            }
        }
    }
    results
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
    let confidence = match hit.confidence {
        CoreConfidence::Low => Confidence::Low,
        CoreConfidence::Medium => Confidence::Medium,
        CoreConfidence::High => Confidence::High,
    };

    match hit.kind {
        Mp4HitKind::ToolMatch { label, value } => SignalBuilder::new(
            SignalSource::Mp4Metadata,
            confidence,
            "signal_mp4_tool_match",
        )
        .param("label", label)
        .param("value", value)
        .tool_opt(hit.tool)
        .details(hit.details)
        .build(),
        Mp4HitKind::AigcLabel { produce_id } => {
            if let Some(pid) = produce_id {
                SignalBuilder::new(
                    SignalSource::Mp4Metadata,
                    confidence,
                    "signal_mp4_aigc_label_id",
                )
                .param("id", pid)
                .tool_opt(hit.tool)
                .details(hit.details)
                .build()
            } else {
                SignalBuilder::new(
                    SignalSource::Mp4Metadata,
                    confidence,
                    "signal_mp4_aigc_label",
                )
                .tool_opt(hit.tool)
                .details(hit.details)
                .build()
            }
        }
        Mp4HitKind::SeiMarker { marker } => SignalBuilder::new(
            SignalSource::Mp4Metadata,
            confidence,
            "signal_mp4_sei_watermark",
        )
        .param("marker", marker)
        .tool_opt(hit.tool)
        .details(hit.details)
        .build(),
    }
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
        for (marker, tool_name) in mp4_metadata_core::find_sei_markers_in_slice(scan_data) {
            props.push((
                "SEI watermark".to_string(),
                format!("{} ({})", String::from_utf8_lossy(marker), tool_name),
            ));
        }
    }
    Ok(props)
}

#[cfg(test)]
mod tests {
    use super::*;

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
        let entries = parse_ilst_standard(&buf, 8, buf.len());
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].0, "\u{a9}too");
        assert_eq!(entries[0].1, "Google");
    }

    fn mp4_with_box(box_type: &[u8; 4], payload: &[u8]) -> Vec<u8> {
        let mut out = Vec::new();
        let size = (8 + payload.len()) as u32;
        out.extend_from_slice(&size.to_be_bytes());
        out.extend_from_slice(box_type);
        out.extend_from_slice(payload);
        out
    }

    fn minimal_mp4_with_mdat(payload: &[u8]) -> Vec<u8> {
        let mut out = mp4_with_box(b"ftyp", b"isom\0\0\0\0isommp42");
        out.extend_from_slice(&mp4_with_box(b"mdat", payload));
        out
    }

    #[test]
    fn test_detect_bytes_sei_marker_for_wasm() {
        let data = minimal_mp4_with_mdat(b"prefix kling-ai suffix");
        let signals = detect_bytes(&data);
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].tool.as_deref(), Some("kling"));
        assert_eq!(signals[0].confidence, Confidence::Medium);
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
