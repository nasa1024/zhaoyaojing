use std::io::{Cursor, Read, Seek, SeekFrom};

use crate::known_tools;

const MAX_LIST_INFO_BYTES: u64 = 1_048_576;

/// TTS-typical sample rates.
const TTS_SAMPLE_RATES: &[u32] = &[22050, 24000, 16000];

pub(crate) struct WavFmt {
    pub channels: u16,
    pub sample_rate: u32,
    pub bits_per_sample: u16,
}

pub(crate) struct WavHeader {
    pub fmt: WavFmt,
    pub info_entries: Vec<(String, String)>,
    pub xmp_xml: Option<String>,
    pub pcm_start: u64,
    pub pcm_end: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum WavHit {
    InfoTool {
        key: String,
        value: String,
        tool: String,
    },
    TtsSampleRate {
        channels: u16,
        sample_rate: u32,
        bits_per_sample: u16,
    },
}

fn parse_info_subchunks(data: &[u8], info_entries: &mut Vec<(String, String)>) {
    let mut sub_pos = 0usize;
    while sub_pos + 8 <= data.len() {
        let sub_id = std::str::from_utf8(&data[sub_pos..sub_pos + 4])
            .unwrap_or("????")
            .to_string();
        let sub_size = u32::from_le_bytes([
            data[sub_pos + 4],
            data[sub_pos + 5],
            data[sub_pos + 6],
            data[sub_pos + 7],
        ]) as usize;
        let sub_data_start = sub_pos + 8;
        let sub_data_end = sub_data_start.saturating_add(sub_size).min(data.len());
        if sub_data_start < sub_data_end {
            let value = String::from_utf8_lossy(&data[sub_data_start..sub_data_end])
                .trim_matches('\0')
                .to_string();
            if !value.is_empty() {
                info_entries.push((sub_id, value));
            }
        }
        let padded = sub_size.saturating_add(1) & !1;
        sub_pos = sub_data_start.saturating_add(padded);
    }
}

pub(crate) fn parse_wav_reader<R: Read + Seek>(
    reader: &mut R,
) -> std::io::Result<Option<WavHeader>> {
    let file_len = reader.seek(SeekFrom::End(0))?;
    if file_len < 36 {
        return Ok(None);
    }
    reader.seek(SeekFrom::Start(0))?;

    let mut riff_hdr = [0u8; 12];
    reader.read_exact(&mut riff_hdr)?;
    if &riff_hdr[0..4] != b"RIFF" || &riff_hdr[8..12] != b"WAVE" {
        return Ok(None);
    }

    let mut fmt = None;
    let mut info_entries = Vec::new();
    let mut xmp_xml = None;
    let mut remaining_xmp_budget = crate::metadata_core::MAX_XMP_SCAN_BYTES as u64;
    let mut data_start = 0u64;
    let mut data_end = 0u64;
    let mut pos = 12u64;

    while pos + 8 <= file_len {
        reader.seek(SeekFrom::Start(pos))?;
        let mut chunk_hdr = [0u8; 8];
        reader.read_exact(&mut chunk_hdr)?;
        let chunk_id = &chunk_hdr[0..4];
        let chunk_size =
            u32::from_le_bytes([chunk_hdr[4], chunk_hdr[5], chunk_hdr[6], chunk_hdr[7]]) as u64;
        let chunk_data_start = pos + 8;
        let chunk_data_end = chunk_data_start.saturating_add(chunk_size).min(file_len);
        let actual_len = chunk_data_end - chunk_data_start;

        if chunk_id == b"fmt " && actual_len >= 16 {
            let mut d = [0u8; 16];
            reader.read_exact(&mut d)?;
            fmt = Some(WavFmt {
                channels: u16::from_le_bytes([d[2], d[3]]),
                sample_rate: u32::from_le_bytes([d[4], d[5], d[6], d[7]]),
                bits_per_sample: u16::from_le_bytes([d[14], d[15]]),
            });
        } else if chunk_id == b"data" {
            data_start = chunk_data_start;
            data_end = chunk_data_end;
        } else if chunk_id == b"LIST" && actual_len >= 4 {
            let mut list_type = [0u8; 4];
            reader.read_exact(&mut list_type)?;
            if &list_type == b"INFO" {
                let info_len = (actual_len - 4).min(MAX_LIST_INFO_BYTES) as usize;
                let mut info_buf = vec![0u8; info_len];
                reader.read_exact(&mut info_buf)?;
                parse_info_subchunks(&info_buf, &mut info_entries);
            }
        } else if chunk_id == b"_PMX"
            && xmp_xml.is_none()
            && actual_len > 0
            && remaining_xmp_budget > 0
        {
            let xmp_len = actual_len.min(remaining_xmp_budget) as usize;
            let mut xmp_buf = vec![0u8; xmp_len];
            reader.read_exact(&mut xmp_buf)?;
            remaining_xmp_budget = remaining_xmp_budget.saturating_sub(xmp_len as u64);
            xmp_xml = crate::metadata_core::extract_xmp_xml(&xmp_buf);
        }

        let padded_size = chunk_size.saturating_add(1) & !1;
        let next_pos = chunk_data_start.saturating_add(padded_size);
        if next_pos <= pos {
            break;
        }
        pos = next_pos;
    }

    Ok(fmt.map(|f| WavHeader {
        fmt: f,
        info_entries,
        xmp_xml,
        pcm_start: data_start,
        pcm_end: data_end,
    }))
}

pub(crate) fn detect_header(wav: &WavHeader) -> Vec<WavHit> {
    let mut hits = Vec::new();

    let tool_keys = ["ISFT", "ICMT", "IART", "IENG", "IPRD", "IGNR"];
    for (key, value) in &wav.info_entries {
        if tool_keys.contains(&key.as_str()) {
            if let Some(tool_name) = known_tools::match_ai_tool(value) {
                hits.push(WavHit::InfoTool {
                    key: key.clone(),
                    value: value.clone(),
                    tool: tool_name.to_string(),
                });
            }
        }
    }

    let is_tts_rate = TTS_SAMPLE_RATES.contains(&wav.fmt.sample_rate);
    let is_mono = wav.fmt.channels == 1;

    if is_mono && is_tts_rate {
        hits.push(WavHit::TtsSampleRate {
            channels: wav.fmt.channels,
            sample_rate: wav.fmt.sample_rate,
            bits_per_sample: wav.fmt.bits_per_sample,
        });
    }

    hits
}

pub(crate) fn detect_reader<R: Read + Seek>(reader: &mut R) -> std::io::Result<Vec<WavHit>> {
    match parse_wav_reader(reader)? {
        Some(wav) => Ok(detect_header(&wav)),
        None => Ok(Vec::new()),
    }
}

#[allow(dead_code)]
pub(crate) fn detect_bytes(bytes: &[u8]) -> Vec<WavHit> {
    let mut cursor = Cursor::new(bytes);
    detect_reader(&mut cursor).unwrap_or_default()
}
