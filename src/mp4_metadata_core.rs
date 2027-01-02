use std::io::{Read, Seek, SeekFrom};

use crate::{
    aigc_core::{self, AigcLabel, MediaKind},
    attribution_core::{AttributionScope, Evidence},
    known_tools,
    metadata_core::find_subsequence,
};

const MAX_MDAT_SCAN_BYTES: u64 = 1_048_576;
#[allow(dead_code)]
const MAX_MOOV_BYTES: u64 = 64 * 1_048_576;

#[derive(Default)]
#[allow(dead_code)]
pub(crate) struct ParsedMp4 {
    pub has_ftyp: bool,
    pub ilst_entries: Vec<(String, String)>,
    pub mdat_prefix: Option<Vec<u8>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(dead_code)]
pub(crate) enum CoreConfidence {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Mp4HitKind {
    ToolMatch {
        label: String,
        value: String,
    },
    AigcLabel {
        produce_id: Option<String>,
    },
    /// Vendor marker inside a video SEI unit.
    SeiMarker {
        marker: String,
    },
    /// Vendor marker that only appears as raw bytes in the media data.
    RawMarker {
        marker: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Mp4MetadataHit {
    pub confidence: CoreConfidence,
    pub kind: Mp4HitKind,
    pub tool: Option<String>,
    pub evidence: Evidence,
    pub details: Vec<(String, String)>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
#[allow(dead_code)]
pub(crate) struct Mp4BoxSummary {
    pub path: String,
    pub box_type: String,
    pub offset: usize,
    pub size: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
#[allow(dead_code)]
pub(crate) struct Mp4Inspection {
    pub major_brand: Option<String>,
    pub minor_version: Option<u32>,
    pub compatible_brands: Vec<String>,
    pub boxes: Vec<Mp4BoxSummary>,
    pub ilst_entries: Vec<(String, String)>,
    pub hits: Vec<Mp4MetadataHit>,
    pub has_c2pa_or_jumbf_text: bool,
}

const MP4_TOOL_MAPPINGS: &[(&str, &str, CoreConfidence)] =
    &[("google", "google veo", CoreConfidence::Medium)];

const SEI_MARKERS: &[(&str, &str)] = &[
    ("kling-ai", "kling"),
    ("sora", "sora"),
    ("runway", "runway"),
    ("pika-labs", "pika"),
    ("luma-ai", "luma"),
    ("hailuo", "hailuo"),
    ("pixverse", "pixverse"),
    ("vidu-ai", "vidu"),
    ("genmo", "genmo"),
    ("haiper", "haiper"),
];

#[allow(dead_code)]
struct BoxInfo {
    box_start: usize,
    box_type: [u8; 4],
    content_start: usize,
    box_end: usize,
}

pub(crate) fn is_mp4_like(data: &[u8]) -> bool {
    get_box(data, 0, data.len().min(64), b"ftyp").is_some()
}

pub(crate) fn detect(data: &[u8]) -> Vec<Mp4MetadataHit> {
    if !is_mp4_like(data) {
        return Vec::new();
    }

    let entries = extract_ilst_entries(data);
    let mdat_prefix = get_box(data, 0, data.len(), b"mdat").map(|(start, end)| {
        let scan_end = end.min(start.saturating_add(1_048_576));
        &data[start..scan_end]
    });
    detect_from_parts(&entries, mdat_prefix)
}

pub(crate) fn detect_from_parts(
    entries: &[(String, String)],
    mdat_prefix: Option<&[u8]>,
) -> Vec<Mp4MetadataHit> {
    let mut hits = Vec::new();
    hits.extend(detect_ilst_tools(entries));
    hits.extend(detect_aigc_label(entries));
    if let Some(scan_data) = mdat_prefix {
        hits.extend(detect_vendor_markers(scan_data));
    }
    hits
}

#[allow(dead_code)]
pub(crate) fn inspect(data: &[u8]) -> Mp4Inspection {
    if !is_mp4_like(data) {
        return Mp4Inspection {
            major_brand: None,
            minor_version: None,
            compatible_brands: Vec::new(),
            boxes: Vec::new(),
            ilst_entries: Vec::new(),
            hits: Vec::new(),
            has_c2pa_or_jumbf_text: false,
        };
    }

    let (major_brand, minor_version, compatible_brands) = parse_ftyp(data);
    let top_level_boxes = find_boxes(data, 0, data.len());
    let ilst_entries = top_level_boxes
        .iter()
        .find(|b| &b.box_type == b"moov")
        .and_then(|b| data.get(b.content_start..b.box_end))
        .map(extract_ilst_entries_from_moov)
        .unwrap_or_default();
    let mdat_prefix = top_level_boxes
        .iter()
        .find(|b| &b.box_type == b"mdat")
        .and_then(|b| {
            let scan_end = b.box_end.min(b.content_start.saturating_add(1_048_576));
            data.get(b.content_start..scan_end)
        });
    let hits = detect_from_parts(&ilst_entries, mdat_prefix);
    let mut boxes = Vec::new();
    summarize_boxes(data, 0, data.len(), "", 0, &mut boxes);
    let has_c2pa_or_jumbf_text = has_c2pa_or_jumbf_text_in_boxes(data, &top_level_boxes);
    Mp4Inspection {
        major_brand,
        minor_version,
        compatible_brands,
        boxes,
        ilst_entries,
        hits,
        has_c2pa_or_jumbf_text,
    }
}

fn read_u32_be(data: &[u8], offset: usize) -> Option<u32> {
    let bytes: [u8; 4] = data.get(offset..offset.checked_add(4)?)?.try_into().ok()?;
    Some(u32::from_be_bytes(bytes))
}

fn decode_box_bounds(pos: u64, size: u64, ext_size: Option<u64>, end: u64) -> Option<(u64, u64)> {
    let (content_start, actual_size) = if size == 1 {
        let ext = ext_size?;
        if ext < 16 {
            return None;
        }
        (pos.checked_add(16)?, ext)
    } else if size == 0 {
        (pos.checked_add(8)?, end.checked_sub(pos)?)
    } else {
        if size < 8 {
            return None;
        }
        (pos.checked_add(8)?, size)
    };
    let box_end = pos.saturating_add(actual_size).min(end);
    if box_end <= pos || content_start > box_end {
        return None;
    }
    Some((content_start, box_end))
}

#[allow(dead_code)]
pub(crate) fn parse_mp4_reader<R: Read + Seek>(
    reader: &mut R,
    read_mdat: bool,
) -> std::io::Result<ParsedMp4> {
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

        let ext_size = if size == 1 {
            if pos + 16 > file_len {
                break;
            }
            let mut ext_buf = [0u8; 8];
            reader.read_exact(&mut ext_buf)?;
            Some(u64::from_be_bytes(ext_buf))
        } else {
            None
        };

        let Some((content_start, box_end)) = decode_box_bounds(pos, size, ext_size, file_len)
        else {
            break;
        };

        if &box_type == b"ftyp" && pos + 8 <= 64 {
            parsed.has_ftyp = true;
        } else if &box_type == b"moov" && !found_moov && content_start < box_end {
            let moov_len = (box_end - content_start).min(MAX_MOOV_BYTES) as usize;
            let mut moov_buf = vec![0u8; moov_len];
            reader.read_exact(&mut moov_buf)?;
            parsed.ilst_entries = extract_ilst_entries_from_moov(&moov_buf);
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

fn find_boxes(data: &[u8], start: usize, end: usize) -> Vec<BoxInfo> {
    let end = end.min(data.len());
    let mut boxes = Vec::new();
    let mut pos = start;
    while let Some(header_end) = pos.checked_add(8) {
        if header_end > end {
            break;
        }
        let size = match read_u32_be(data, pos) {
            Some(s) => s as u64,
            None => break,
        };
        let mut box_type = [0u8; 4];
        box_type.copy_from_slice(&data[pos + 4..header_end]);
        let ext_size = if size == 1 {
            let Some(ext_end) = pos.checked_add(16) else {
                break;
            };
            if ext_end > end {
                break;
            }
            Some(u64::from_be_bytes([
                data[pos + 8],
                data[pos + 9],
                data[pos + 10],
                data[pos + 11],
                data[pos + 12],
                data[pos + 13],
                data[pos + 14],
                data[pos + 15],
            ]))
        } else {
            None
        };
        let Some((content_start, box_end)) =
            decode_box_bounds(pos as u64, size, ext_size, end as u64)
        else {
            break;
        };
        boxes.push(BoxInfo {
            box_start: pos,
            box_type,
            content_start: content_start as usize,
            box_end: box_end as usize,
        });
        pos = box_end as usize;
    }
    boxes
}

fn get_box(data: &[u8], start: usize, end: usize, box_type: &[u8; 4]) -> Option<(usize, usize)> {
    find_boxes(data, start, end)
        .into_iter()
        .find(|b| &b.box_type == box_type)
        .map(|b| (b.content_start, b.box_end))
}

/// Contents of the top-level `uuid` boxes with this identifier.
#[allow(dead_code)]
pub(crate) fn uuid_boxes<'a>(data: &'a [u8], id: &[u8; 16]) -> Vec<&'a [u8]> {
    find_boxes(data, 0, data.len())
        .into_iter()
        .filter(|item| &item.box_type == b"uuid")
        .filter_map(|item| data.get(item.content_start..item.box_end)?.strip_prefix(id))
        .collect()
}

fn box_type_to_string(box_type: &[u8; 4]) -> String {
    box_type.iter().map(|&b| b as char).collect()
}

#[allow(dead_code)]
pub(crate) fn parse_ftyp(data: &[u8]) -> (Option<String>, Option<u32>, Vec<String>) {
    let Some((start, end)) = get_box(data, 0, data.len().min(512), b"ftyp") else {
        return (None, None, Vec::new());
    };
    if end.saturating_sub(start) < 8 {
        return (None, None, Vec::new());
    }
    let major_brand = std::str::from_utf8(&data[start..start + 4])
        .ok()
        .map(|s| s.to_string());
    let minor_version = read_u32_be(data, start + 4);
    let mut compatible_brands = Vec::new();
    let mut pos = start + 8;
    while pos + 4 <= end {
        if let Ok(brand) = std::str::from_utf8(&data[pos..pos + 4]) {
            compatible_brands.push(brand.to_string());
        }
        pos += 4;
    }
    (major_brand, minor_version, compatible_brands)
}

#[allow(dead_code)]
pub(crate) fn is_m4a_ftyp(data: &[u8]) -> bool {
    let (major_brand, _, compatible_brands) = parse_ftyp(data);
    let Some(major) = major_brand else {
        return false;
    };
    if matches!(major.as_str(), "M4A " | "M4B " | "M4P ") {
        return true;
    }
    let mut has_m4a = false;
    let mut has_video_brand = false;
    for brand in &compatible_brands {
        if matches!(brand.as_str(), "M4A " | "M4B " | "M4P ") {
            has_m4a = true;
        } else if matches!(brand.as_str(), "mp41" | "avc1" | "hev1" | "M4V " | "qt  ") {
            has_video_brand = true;
        }
    }
    has_m4a && !has_video_brand
}

#[allow(dead_code)]
fn summarize_boxes(
    data: &[u8],
    start: usize,
    end: usize,
    parent: &str,
    depth: usize,
    out: &mut Vec<Mp4BoxSummary>,
) {
    if depth > 5 || out.len() >= 240 {
        return;
    }

    for item in find_boxes(data, start, end) {
        if out.len() >= 240 {
            return;
        }
        let box_type = box_type_to_string(&item.box_type);
        let path = if parent.is_empty() {
            box_type.clone()
        } else {
            format!("{parent}/{box_type}")
        };
        out.push(Mp4BoxSummary {
            path: path.clone(),
            box_type: box_type.clone(),
            offset: item.box_start,
            size: item.box_end.saturating_sub(item.box_start),
        });

        let child_start = if &item.box_type == b"meta" {
            item.content_start.saturating_add(4).min(item.box_end)
        } else {
            item.content_start
        };
        if is_container_box(&item.box_type) && child_start < item.box_end {
            summarize_boxes(data, child_start, item.box_end, &path, depth + 1, out);
        }
    }
}

#[allow(dead_code)]
fn is_container_box(box_type: &[u8; 4]) -> bool {
    matches!(
        box_type,
        b"moov"
            | b"trak"
            | b"mdia"
            | b"minf"
            | b"stbl"
            | b"udta"
            | b"meta"
            | b"ilst"
            | b"edts"
            | b"dinf"
    )
}

#[allow(dead_code)]
fn contains_ascii_case(data: &[u8], needle: &[u8]) -> bool {
    if needle.is_empty() || data.len() < needle.len() {
        return false;
    }
    let first = needle[0];
    let lower = first.to_ascii_lowercase();
    let upper = first.to_ascii_uppercase();
    let max_start = data.len() - needle.len();
    memchr::memchr2_iter(lower, upper, &data[..=max_start])
        .any(|pos| data[pos..pos + needle.len()].eq_ignore_ascii_case(needle))
}

#[allow(dead_code)]
fn has_c2pa_or_jumbf_text_in_boxes(data: &[u8], top_level_boxes: &[BoxInfo]) -> bool {
    for item in top_level_boxes {
        if &item.box_type == b"mdat" {
            continue;
        }
        let Some(box_slice) = data.get(item.box_start..item.box_end) else {
            continue;
        };
        if contains_ascii_case(box_slice, b"c2pa")
            || contains_ascii_case(box_slice, b"jumbf")
            || contains_ascii_case(box_slice, b"manifest")
        {
            return true;
        }
    }
    false
}

pub(crate) fn parse_ilst_standard(data: &[u8], start: usize, end: usize) -> Vec<(String, String)> {
    let mut results = Vec::new();
    for item in find_boxes(data, start, end) {
        let key = box_type_to_string(&item.box_type);
        if let Some((data_cs, data_ce)) = get_box(data, item.content_start, item.box_end, b"data") {
            if data_ce.saturating_sub(data_cs) >= 8 {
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

fn parse_keys(data: &[u8], start: usize, end: usize) -> Vec<String> {
    let end = end.min(data.len());
    let remaining = end.saturating_sub(start);
    if remaining < 8 {
        return vec![];
    }
    let count = match read_u32_be(data, start + 4) {
        Some(c) => c as usize,
        None => return vec![],
    };
    let max_entries = (remaining - 8) / 8;
    let bounded_count = count.min(max_entries);
    let mut keys = Vec::with_capacity(bounded_count.min(4096));
    let mut offset = start + 8;
    for _ in 0..bounded_count {
        let Some(name_start) = offset.checked_add(8) else {
            break;
        };
        if name_start > end {
            break;
        }
        let key_size = match read_u32_be(data, offset) {
            Some(s) => s as usize,
            None => break,
        };
        let Some(next_offset) = offset.checked_add(key_size) else {
            break;
        };
        if key_size < 8 || next_offset > end {
            break;
        }
        let name = String::from_utf8_lossy(&data[name_start..next_offset]).to_string();
        keys.push(name);
        offset = next_offset;
    }
    keys
}

fn parse_ilst_keyed(
    data: &[u8],
    keys: &[String],
    ilst_start: usize,
    ilst_end: usize,
) -> Vec<(String, String)> {
    let mut results = Vec::new();
    for item in find_boxes(data, ilst_start, ilst_end) {
        let idx = u32::from_be_bytes(item.box_type) as usize;
        let key_name = if idx > 0 && idx <= keys.len() {
            keys[idx - 1].clone()
        } else {
            format!("idx:{}", idx)
        };
        if let Some((data_cs, data_ce)) = get_box(data, item.content_start, item.box_end, b"data") {
            if data_ce.saturating_sub(data_cs) >= 8 {
                let value = String::from_utf8_lossy(&data[data_cs + 8..data_ce])
                    .trim_matches('\0')
                    .to_string();
                if !value.is_empty() {
                    results.push((key_name, value));
                }
            }
        }
    }
    results
}

pub(crate) fn extract_ilst_entries_from_moov(moov_content: &[u8]) -> Vec<(String, String)> {
    let udta = match get_box(moov_content, 0, moov_content.len(), b"udta") {
        Some(u) => u,
        None => return vec![],
    };
    let meta = match get_box(moov_content, udta.0, udta.1, b"meta") {
        Some(m) => m,
        None => return vec![],
    };
    let Some(meta_content) = meta.0.checked_add(4) else {
        return vec![];
    };
    if meta_content >= meta.1 {
        return vec![];
    }
    let keys_box = get_box(moov_content, meta_content, meta.1, b"keys");
    let ilst = match get_box(moov_content, meta_content, meta.1, b"ilst") {
        Some(i) => i,
        None => return vec![],
    };
    if let Some((keys_start, keys_end)) = keys_box {
        let keys = parse_keys(moov_content, keys_start, keys_end);
        parse_ilst_keyed(moov_content, &keys, ilst.0, ilst.1)
    } else {
        parse_ilst_standard(moov_content, ilst.0, ilst.1)
    }
}

fn extract_ilst_entries(data: &[u8]) -> Vec<(String, String)> {
    let moov = match get_box(data, 0, data.len(), b"moov") {
        Some(m) => m,
        None => return vec![],
    };
    let Some(moov_content) = data.get(moov.0..moov.1) else {
        return vec![];
    };
    extract_ilst_entries_from_moov(moov_content)
}

fn detect_ilst_tools(entries: &[(String, String)]) -> Vec<Mp4MetadataHit> {
    let mut hits = Vec::new();
    let tool_keys: &[&str] = &["\u{a9}too", "\u{a9}swr", "encoder", "tool", "software"];
    for (key, value) in entries {
        let is_tool_key = tool_keys.iter().any(|tk| key.eq_ignore_ascii_case(tk));
        if !is_tool_key {
            continue;
        }
        let label = match key.as_str() {
            "\u{a9}too" => "Encoding Tool",
            "\u{a9}swr" => "Software",
            _ => key.as_str(),
        };
        let evidence = Evidence::declared(AttributionScope::Provider, format!("MP4.{key}"), value);
        if let Some(tool_name) = known_tools::match_ai_tool(value) {
            hits.push(Mp4MetadataHit {
                confidence: CoreConfidence::Medium,
                kind: Mp4HitKind::ToolMatch {
                    label: label.to_string(),
                    value: value.clone(),
                },
                tool: Some(tool_name.to_string()),
                evidence,
                details: vec![(key.clone(), value.clone())],
            });
            continue;
        }
        let lower = value.to_lowercase();
        for &(pattern, mapped_tool, confidence) in MP4_TOOL_MAPPINGS {
            if lower == pattern {
                hits.push(Mp4MetadataHit {
                    confidence,
                    kind: Mp4HitKind::ToolMatch {
                        label: label.to_string(),
                        value: value.clone(),
                    },
                    tool: Some(mapped_tool.to_string()),
                    evidence,
                    details: vec![(key.clone(), value.clone())],
                });
                break;
            }
        }
    }
    hits
}

fn detect_aigc_label(entries: &[(String, String)]) -> Vec<Mp4MetadataHit> {
    let mut hits = Vec::new();
    for (key, value) in entries {
        if !key.eq_ignore_ascii_case("AIGC") {
            continue;
        }
        let Some(label) = aigc_core::parse(value).filter(AigcLabel::is_ai) else {
            continue;
        };
        let attribution = aigc_core::attribute(&label, MediaKind::Video);
        let mut details = vec![("AIGC".to_string(), value.clone())];
        if let Some(produce_id) = &label.produce_id {
            details.push(("ProduceID".to_string(), produce_id.clone()));
        }
        if let Some(propagator) = label.content_propagator {
            details.push(("ContentPropagator".to_string(), propagator));
        }
        hits.push(Mp4MetadataHit {
            confidence: CoreConfidence::Medium,
            kind: Mp4HitKind::AigcLabel {
                produce_id: label.produce_id,
            },
            tool: attribution.tool.map(str::to_string),
            evidence: attribution.evidence("MP4.AIGC"),
            details,
        });
    }
    hits
}

/// True for H.264 SEI units (type 6, whose `nal_ref_idc` is always 0) and H.265
/// prefix / suffix SEI units (types 39 and 40, with a non-zero temporal ID + 1).
fn is_sei_nal(nal: &[u8]) -> bool {
    match nal {
        [0x06, ..] => true,
        [header, next, ..] => matches!(header >> 1, 39 | 40) && next & 0x07 != 0,
        _ => false,
    }
}

/// SEI units at the start of the media data. Walks NAL units with 4-byte length
/// prefixes and stops at the first implausible one, e.g. when an interleaved
/// audio chunk is reached.
fn sei_units(mdat: &[u8]) -> Vec<&[u8]> {
    let mut units = Vec::new();
    let mut rest = mdat;
    while let Some((len, tail)) = rest.split_first_chunk::<4>() {
        let len = u32::from_be_bytes(*len) as usize;
        // The top header bit of a NAL unit is always zero.
        let Some(nal) = tail
            .get(..len)
            .filter(|nal| nal.first().is_some_and(|header| header & 0x80 == 0))
        else {
            break;
        };
        if is_sei_nal(nal) {
            units.push(nal);
        }
        rest = &tail[len..];
    }
    units
}

/// Vendor markers in the leading media data: `(marker, tool, inside a SEI unit)`.
pub(crate) fn find_vendor_markers(scan_data: &[u8]) -> Vec<(&'static str, &'static str, bool)> {
    let units = sei_units(scan_data);
    SEI_MARKERS
        .iter()
        .filter_map(|&(marker, tool)| {
            let found_in = |data: &[u8]| find_subsequence(data, marker.as_bytes()).is_some();
            let in_sei = units.iter().any(|unit| found_in(unit));
            (in_sei || found_in(scan_data)).then_some((marker, tool, in_sei))
        })
        .collect()
}

/// Markers inside SEI units are declarations. The same bytes elsewhere in the
/// media data can be a coincidence, so they are only a weak heuristic.
fn detect_vendor_markers(scan_data: &[u8]) -> Vec<Mp4MetadataHit> {
    find_vendor_markers(scan_data)
        .into_iter()
        .map(|(marker, tool, in_sei)| {
            let marker = marker.to_string();
            let detail = |key: &str| vec![(key.to_string(), marker.clone())];
            if in_sei {
                Mp4MetadataHit {
                    confidence: CoreConfidence::Medium,
                    details: detail("SEI marker"),
                    evidence: Evidence::declared(AttributionScope::Provider, "MP4.SEI", &marker),
                    kind: Mp4HitKind::SeiMarker { marker },
                    tool: Some(tool.to_string()),
                }
            } else {
                Mp4MetadataHit {
                    confidence: CoreConfidence::Low,
                    details: detail("mdat marker (unverified)"),
                    evidence: Evidence::heuristic(),
                    kind: Mp4HitKind::RawMarker { marker },
                    tool: Some(tool.to_string()),
                }
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_detect_ilst_tools_known_tool() {
        let entries = vec![("\u{a9}too".to_string(), "Runway Gen-3".to_string())];
        let hits = detect_ilst_tools(&entries);

        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].tool.as_deref(), Some("runway"));
        assert_eq!(hits[0].confidence, CoreConfidence::Medium);
        assert!(matches!(
            hits[0].kind,
            Mp4HitKind::ToolMatch { ref label, .. } if label == "Encoding Tool"
        ));
    }

    #[test]
    fn test_detect_ilst_tools_mp4_mapping() {
        let entries = vec![("\u{a9}too".to_string(), "Google".to_string())];
        let hits = detect_ilst_tools(&entries);

        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].tool.as_deref(), Some("google veo"));
    }

    #[test]
    fn test_detect_ilst_tools_no_match() {
        let entries = vec![("\u{a9}too".to_string(), "Lavf60.16.100".to_string())];
        let hits = detect_ilst_tools(&entries);

        assert!(hits.is_empty());
    }

    #[test]
    fn test_detect_keyed_encoder() {
        let entries = vec![("encoder".to_string(), "Sora v2".to_string())];
        let hits = detect_ilst_tools(&entries);

        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].tool.as_deref(), Some("sora"));
    }

    #[test]
    fn test_detect_aigc_label() {
        let entries = vec![(
            "AIGC".to_string(),
            r#"{"Label":"1","ProduceID":"test-123"}"#.to_string(),
        )];
        let hits = detect_aigc_label(&entries);

        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].confidence, CoreConfidence::Medium);
        assert!(matches!(
            hits[0].kind,
            Mp4HitKind::AigcLabel {
                produce_id: Some(ref id)
            } if id == "test-123"
        ));
        assert!(hits[0]
            .details
            .iter()
            .any(|(key, value)| key == "ProduceID" && value == "test-123"));
    }

    #[test]
    fn test_detect_aigc_label_with_wan_producer() {
        let entries = vec![(
            "AIGC".to_string(),
            r#"{"Label":"1","ContentProducer":"001191330106MA2CFLDG4R10001","ProduceID":"abc"}"#
                .to_string(),
        )];
        let hits = detect_aigc_label(&entries);

        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].tool.as_deref(), Some("wan"));
    }

    #[test]
    fn test_detect_aigc_label_not_ai() {
        let entries = vec![(
            "AIGC".to_string(),
            r#"{"Label":"0","ProduceID":"test"}"#.to_string(),
        )];
        let hits = detect_aigc_label(&entries);

        assert!(hits.is_empty());
    }

    #[test]
    fn test_detect_aigc_label_field_order_and_whitespace() {
        for value in [
            r#"{"Label":"1","ContentProducer":"001191110108MACC4D63XF10306"}"#,
            r#"{ "ContentProducer" : "001191110108MACC4D63XF10306" , "Label" : "1" }"#,
        ] {
            let hits = detect_aigc_label(&[("AIGC".to_string(), value.to_string())]);
            assert_eq!(hits[0].tool.as_deref(), Some("vidu"));
            assert_eq!(hits[0].evidence.scope, Some(AttributionScope::Provider));
        }
    }

    #[test]
    fn test_detect_aigc_label_minimax_and_unknown() {
        let detect =
            |value: &str| detect_aigc_label(&[("AIGC".to_string(), value.to_string())]).remove(0);
        let hit = detect(r#"{"AIGC":{"Label":"1","ContentProducer":"MiniMax"}}"#);
        assert_eq!(hit.tool.as_deref(), Some("minimax"));

        let hit = detect(r#"{"Label":"1","ContentPropagator":"someone"}"#);
        assert_eq!(hit.tool, None);
        assert_eq!(hit.evidence.scope, Some(AttributionScope::AiOnly));
        assert!(hit
            .details
            .contains(&("ContentPropagator".to_string(), "someone".to_string())));
    }

    #[test]
    fn test_sei_marker_requires_sei_nal() {
        let marker_in = |headers: &[&[u8]]| {
            let mut mdat = Vec::new();
            for header in headers {
                let nal = [header, b"kling-ai-payload".as_slice()].concat();
                mdat.extend_from_slice(&(nal.len() as u32).to_be_bytes());
                mdat.extend_from_slice(&nal);
            }
            let hits = detect_from_parts(&[], Some(&mdat));
            assert_eq!(hits.len(), 1);
            assert_eq!(hits[0].tool.as_deref(), Some("kling"));
            (hits[0].confidence, hits[0].evidence.field.clone())
        };
        let declared = (CoreConfidence::Medium, Some("MP4.SEI".to_string()));
        let unverified = (CoreConfidence::Low, None);

        assert_eq!(marker_in(&[b"\x06\x05"]), declared); // H.264 SEI
        assert_eq!(marker_in(&[b"\x4E\x01\x05"]), declared); // H.265 prefix SEI
        assert_eq!(marker_in(&[b"\x65\x88", b"\x06\x05"]), declared); // SEI after a slice
        assert_eq!(marker_in(&[b"\x65\x05"]), unverified); // H.264 IDR slice
        assert_eq!(marker_in(&[b"\x26\x01"]), unverified); // H.265 IDR slice
        assert_eq!(marker_in(&[b"\xFF\xF1", b"\x06\x05"]), unverified); // not NAL data
    }

    use crate::test_fixtures::build_mp4_box;

    #[test]
    fn test_parse_keys_malformed_huge_count_does_not_oom() {
        let mut keys_payload = Vec::new();
        keys_payload.extend_from_slice(&0u32.to_be_bytes()); // version + flags
        keys_payload.extend_from_slice(&u32::MAX.to_be_bytes()); // untrusted count

        let mut meta_payload = vec![0u8; 4]; // fullbox version + flags
        meta_payload.extend_from_slice(&build_mp4_box(b"keys", &keys_payload));
        meta_payload.extend_from_slice(&build_mp4_box(b"ilst", b""));

        let mut mp4 = build_mp4_box(b"ftyp", b"isom");
        mp4.extend_from_slice(&build_mp4_box(
            b"moov",
            &build_mp4_box(b"udta", &build_mp4_box(b"meta", &meta_payload)),
        ));
        assert_eq!(mp4.len(), 64);

        let hits = detect(&mp4);
        assert!(hits.is_empty());

        let inspection = inspect(&mp4);
        assert!(!inspection.boxes.is_empty());
        assert!(inspection.ilst_entries.is_empty());
        assert!(inspection.hits.is_empty());
    }

    #[test]
    fn test_parse_keys_edge_cases_and_valid_entries() {
        // end < start must not underflow
        assert!(parse_keys(&[0u8; 16], 12, 4).is_empty());

        // count = 0 returns empty without allocating
        let mut zero_count = Vec::new();
        zero_count.extend_from_slice(&0u32.to_be_bytes());
        zero_count.extend_from_slice(&0u32.to_be_bytes());
        assert!(parse_keys(&zero_count, 0, zero_count.len()).is_empty());

        // key_size = u32::MAX must not overflow offset + key_size
        let mut overflow_key = Vec::new();
        overflow_key.extend_from_slice(&0u32.to_be_bytes()); // version + flags
        overflow_key.extend_from_slice(&1u32.to_be_bytes()); // count = 1
        overflow_key.extend_from_slice(&u32::MAX.to_be_bytes()); // key_size = u32::MAX
        overflow_key.extend_from_slice(b"mdta"); // namespace
        assert!(parse_keys(&overflow_key, 0, overflow_key.len()).is_empty());

        // Valid keyed metadata entry parses and detects normally
        let key_name = b"encoder";
        let mut keys_payload = Vec::new();
        keys_payload.extend_from_slice(&0u32.to_be_bytes()); // version + flags
        keys_payload.extend_from_slice(&1u32.to_be_bytes()); // count = 1
        keys_payload.extend_from_slice(&((8 + key_name.len()) as u32).to_be_bytes());
        keys_payload.extend_from_slice(b"mdta");
        keys_payload.extend_from_slice(key_name);

        let mut data_payload = vec![0u8; 8];
        data_payload.extend_from_slice(b"Sora v2");
        let item_box = build_mp4_box(&1u32.to_be_bytes(), &build_mp4_box(b"data", &data_payload));

        let mut meta_payload = vec![0u8; 4];
        meta_payload.extend_from_slice(&build_mp4_box(b"keys", &keys_payload));
        meta_payload.extend_from_slice(&build_mp4_box(b"ilst", &item_box));

        let mut mp4 = build_mp4_box(b"ftyp", b"isom");
        mp4.extend_from_slice(&build_mp4_box(
            b"moov",
            &build_mp4_box(b"udta", &build_mp4_box(b"meta", &meta_payload)),
        ));

        let hits = detect(&mp4);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].tool.as_deref(), Some("sora"));
    }

    fn build_mp4_ext_box(box_type: &[u8; 4], ext_size: u64, payload: &[u8]) -> Vec<u8> {
        let mut out = Vec::with_capacity(16 + payload.len());
        out.extend_from_slice(&1u32.to_be_bytes());
        out.extend_from_slice(box_type);
        out.extend_from_slice(&ext_size.to_be_bytes());
        out.extend_from_slice(payload);
        out
    }

    fn wrap_ilst_in_mp4(ilst_payload: &[u8]) -> (Vec<u8>, Vec<u8>) {
        let mut meta_payload = vec![0u8; 4]; // fullbox version + flags
        meta_payload.extend_from_slice(&build_mp4_box(b"ilst", ilst_payload));
        let moov_content = build_mp4_box(b"udta", &build_mp4_box(b"meta", &meta_payload));
        let mut mp4 = build_mp4_box(b"ftyp", b"isom");
        mp4.extend_from_slice(&build_mp4_box(b"moov", &moov_content));
        (moov_content, mp4)
    }

    #[test]
    fn test_find_boxes_extended_size_overflow_clamps_and_terminates() {
        for ext_size in [0xFFFF_FFFF_FFFF_FFF8u64, u64::MAX] {
            let mut ilst_payload = build_mp4_box(b"free", b"");
            ilst_payload.extend_from_slice(&build_mp4_ext_box(
                &[0xa9, b't', b'o', b'o'],
                ext_size,
                b"",
            ));

            let boxes = find_boxes(&ilst_payload, 0, ilst_payload.len());
            assert_eq!(boxes.len(), 2);
            assert_eq!(&boxes[0].box_type, b"free");
            assert_eq!(&boxes[1].box_type, &[0xa9, b't', b'o', b'o']);
            assert_eq!(boxes[1].box_start, 8);
            assert_eq!(boxes[1].content_start, 24);
            assert_eq!(boxes[1].box_end, ilst_payload.len());

            let (moov_content, mp4) = wrap_ilst_in_mp4(&ilst_payload);
            assert!(extract_ilst_entries_from_moov(&moov_content).is_empty());
            assert!(detect(&mp4).is_empty());
            let inspection = inspect(&mp4);
            assert!(!inspection.boxes.is_empty());
            assert!(inspection.ilst_entries.is_empty());
            assert!(inspection.hits.is_empty());
        }
    }

    #[test]
    fn test_find_boxes_rejects_extended_size_below_16() {
        for ext_size in 0u64..16 {
            let buf = build_mp4_ext_box(b"data", ext_size, b"");
            assert!(
                find_boxes(&buf, 0, buf.len()).is_empty(),
                "expected ext_size={ext_size} to be rejected"
            );
        }

        // Case 2: 16-byte extended 'data' box with ext=8 inside ilst/©too must not panic
        for ext_size in 8u64..=15 {
            let bad_data = build_mp4_ext_box(b"data", ext_size, b"");
            let ilst_item = build_mp4_box(&[0xa9, b't', b'o', b'o'], &bad_data);
            let (moov_content, mp4) = wrap_ilst_in_mp4(&ilst_item);

            assert!(extract_ilst_entries_from_moov(&moov_content).is_empty());
            assert!(detect(&mp4).is_empty());
            let inspection = inspect(&mp4);
            assert!(inspection.ilst_entries.is_empty());
            assert!(inspection.hits.is_empty());
        }
    }

    #[test]
    fn test_find_boxes_valid_extended_sizes_and_boundary_cases() {
        // Empty valid extended box (ext = 16) followed by a normal box
        let mut buf = build_mp4_ext_box(b"free", 16, b"");
        buf.extend_from_slice(&build_mp4_box(b"skip", b"abcd"));
        let boxes = find_boxes(&buf, 0, buf.len());
        assert_eq!(boxes.len(), 2);
        assert_eq!(&boxes[0].box_type, b"free");
        assert_eq!(boxes[0].content_start, 16);
        assert_eq!(boxes[0].box_end, 16);
        assert_eq!(&boxes[1].box_type, b"skip");
        assert_eq!(boxes[1].box_start, 16);
        assert_eq!(boxes[1].box_end, buf.len());

        // Valid extended 'data' box inside extended '©too' box detects normally
        let mut data_payload = vec![0u8; 8];
        data_payload.extend_from_slice(b"Runway Gen-3");
        let ext_data = build_mp4_ext_box(b"data", (16 + data_payload.len()) as u64, &data_payload);
        let ext_item = build_mp4_ext_box(
            &[0xa9, b't', b'o', b'o'],
            (16 + ext_data.len()) as u64,
            &ext_data,
        );
        let (moov_content, mp4) = wrap_ilst_in_mp4(&ext_item);

        let entries = extract_ilst_entries_from_moov(&moov_content);
        assert_eq!(
            entries,
            vec![("\u{a9}too".to_string(), "Runway Gen-3".to_string())]
        );
        let hits = detect(&mp4);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].tool.as_deref(), Some("runway"));
        let inspection = inspect(&mp4);
        assert_eq!(inspection.ilst_entries, entries);
        assert_eq!(inspection.hits.len(), 1);

        // Edge cases: start > end and pos near usize::MAX must not panic or overflow
        assert!(find_boxes(&buf, buf.len(), 0).is_empty());
        assert!(find_boxes(&buf, usize::MAX - 4, usize::MAX).is_empty());
        assert!(read_u32_be(&buf, usize::MAX - 2).is_none());
    }

    #[test]
    fn test_contains_ascii_case_memchr2_cases() {
        assert!(!contains_ascii_case(b"c2pa", b""));
        assert!(!contains_ascii_case(b"c2p", b"c2pa"));
        assert!(contains_ascii_case(b"c2pa", b"c2pa"));
        assert!(contains_ascii_case(b"prefix C2Pa suffix", b"c2pa"));
        assert!(contains_ascii_case(b"xxJUMBF", b"jumbf"));
        assert!(contains_ascii_case(b"MaNiFeSt_store", b"manifest"));
        assert!(!contains_ascii_case(b"c2p_c2p_c2p", b"c2pa"));
        assert!(contains_ascii_case(b"ccc2pa", b"c2pa"));
    }

    #[test]
    fn test_inspect_detects_c2pa_jumbf_manifest_in_uuid_and_moov() {
        for (marker, mixed_case) in [
            (b"c2pa".as_slice(), b"C2Pa".as_slice()),
            (b"jumbf".as_slice(), b"JuMbF".as_slice()),
            (b"manifest".as_slice(), b"MaNiFeSt".as_slice()),
        ] {
            // Marker inside top-level uuid box
            for needle in [marker, mixed_case] {
                let mut mp4 = build_mp4_box(b"ftyp", b"isom\0\0\0\0isommp42");
                mp4.extend_from_slice(&build_mp4_box(b"mdat", &[0u8; 64]));
                let mut uuid_payload = vec![0xAAu8; 16];
                uuid_payload.extend_from_slice(b"header:");
                uuid_payload.extend_from_slice(needle);
                mp4.extend_from_slice(&build_mp4_box(b"uuid", &uuid_payload));

                let inspection = inspect(&mp4);
                assert!(
                    inspection.has_c2pa_or_jumbf_text,
                    "expected uuid marker {:?} to be detected",
                    std::str::from_utf8(needle)
                );
            }

            // Marker inside moov box
            let mut mp4 = build_mp4_box(b"ftyp", b"isom\0\0\0\0isommp42");
            let moov_payload = build_mp4_box(b"udta", mixed_case);
            mp4.extend_from_slice(&build_mp4_box(b"moov", &moov_payload));
            mp4.extend_from_slice(&build_mp4_box(b"mdat", &[0u8; 64]));

            let inspection = inspect(&mp4);
            assert!(
                inspection.has_c2pa_or_jumbf_text,
                "expected moov marker {:?} to be detected",
                std::str::from_utf8(mixed_case)
            );
        }
    }

    #[test]
    fn test_inspect_skips_markers_only_in_mdat_but_preserves_vendor_hits() {
        let mut mdat_payload = Vec::new();
        mdat_payload.extend_from_slice(b"\0\0\0\x0a\x06\x05kling-ai");
        mdat_payload.extend_from_slice(b"c2pa jumbf manifest C2PA JUMBF MANIFEST");

        let mut data_payload = vec![0u8; 8];
        data_payload.extend_from_slice(b"Runway Gen-3");
        let ilst_item = build_mp4_box(
            &[0xa9, b't', b'o', b'o'],
            &build_mp4_box(b"data", &data_payload),
        );
        let (_, mut mp4) = wrap_ilst_in_mp4(&ilst_item);
        mp4.extend_from_slice(&build_mp4_box(b"mdat", &mdat_payload));

        let inspection = inspect(&mp4);
        assert!(
            !inspection.has_c2pa_or_jumbf_text,
            "markers inside mdat must not trigger has_c2pa_or_jumbf_text"
        );
        assert_eq!(
            inspection.ilst_entries,
            vec![("\u{a9}too".to_string(), "Runway Gen-3".to_string())]
        );
        assert!(inspection
            .hits
            .iter()
            .any(|h| h.tool.as_deref() == Some("runway")));
        assert!(inspection
            .hits
            .iter()
            .any(|h| h.tool.as_deref() == Some("kling")));
    }

    #[test]
    fn test_inspect_handles_multiple_mdats_and_extended_64bit_boxes() {
        // Fragmented MP4 with multiple mdat boxes (including 64-bit extended size)
        // and no markers outside mdat.
        let mut mp4 = build_mp4_box(b"ftyp", b"isom\0\0\0\0isommp42");
        let ext_mdat_payload = b"c2pa jumbf manifest inside extended mdat";
        mp4.extend_from_slice(&build_mp4_ext_box(
            b"mdat",
            (16 + ext_mdat_payload.len()) as u64,
            ext_mdat_payload,
        ));
        mp4.extend_from_slice(&build_mp4_box(b"moof", b"fragment-header"));
        mp4.extend_from_slice(&build_mp4_box(b"mdat", b"MANIFEST in second mdat"));

        let inspection = inspect(&mp4);
        assert!(!inspection.has_c2pa_or_jumbf_text);

        // Adding a trailing extended 64-bit uuid box with a marker is detected.
        let trailing_uuid_payload = b"0123456789abcdef_JUMBF_payload";
        mp4.extend_from_slice(&build_mp4_ext_box(
            b"uuid",
            (16 + trailing_uuid_payload.len()) as u64,
            trailing_uuid_payload,
        ));

        let inspection = inspect(&mp4);
        assert!(inspection.has_c2pa_or_jumbf_text);

        // Trailing size == 0 (extends to EOF) uuid box is also scanned.
        let mut eof_mp4 = build_mp4_box(b"ftyp", b"isom\0\0\0\0isommp42");
        eof_mp4.extend_from_slice(&build_mp4_box(b"mdat", b"c2pa inside mdat"));
        eof_mp4.extend_from_slice(&0u32.to_be_bytes());
        eof_mp4.extend_from_slice(b"uuid");
        eof_mp4.extend_from_slice(b"0123456789abcdef_C2PA_eof");
        assert!(inspect(&eof_mp4).has_c2pa_or_jumbf_text);
    }

    #[test]
    fn test_inspect_large_mdat_buffer_skips_payload() {
        let mdat_len = 50 * 1_048_576usize;
        let mut data_payload = vec![0u8; 8];
        data_payload.extend_from_slice(b"Lavf60.16.100");
        let ilst_item = build_mp4_box(
            &[0xa9, b't', b'o', b'o'],
            &build_mp4_box(b"data", &data_payload),
        );
        let (_, moov_mp4) = wrap_ilst_in_mp4(&ilst_item);
        let moov_only = &moov_mp4[12..]; // strip 12-byte ftyp box

        let mut mp4 = Vec::with_capacity(12 + 8 + mdat_len + moov_only.len());
        mp4.extend_from_slice(&build_mp4_box(b"ftyp", b"isom"));
        mp4.extend_from_slice(&((8 + mdat_len) as u32).to_be_bytes());
        mp4.extend_from_slice(b"mdat");
        mp4.resize(mp4.len() + mdat_len, b'x');
        mp4.extend_from_slice(moov_only);

        let start = std::time::Instant::now();
        let inspection = inspect(&mp4);
        let elapsed = start.elapsed();

        assert!(!inspection.has_c2pa_or_jumbf_text);
        assert_eq!(
            inspection.ilst_entries,
            vec![("\u{a9}too".to_string(), "Lavf60.16.100".to_string())]
        );
        assert!(inspection.hits.is_empty());
        eprintln!(
            "[perf] 50 MiB synthetic MP4 mp4_metadata_core::inspect completed in {:?}",
            elapsed
        );
    }

    #[test]
    fn test_is_m4a_ftyp_classifies_audio_and_video_brands() {
        let m4a_major = build_mp4_box(b"ftyp", b"M4A \0\0\0\0M4A isom");
        assert!(is_m4a_ftyp(&m4a_major));

        let m4a_compat = build_mp4_box(b"ftyp", b"isom\0\0\0\0isomM4A ");
        assert!(is_m4a_ftyp(&m4a_compat));

        let mp4_with_video_and_m4a = build_mp4_box(b"ftyp", b"isom\0\0\0\0avc1M4A ");
        assert!(!is_m4a_ftyp(&mp4_with_video_and_m4a));

        let mp4_video = build_mp4_box(b"ftyp", b"isom\0\0\0\0isomavc1");
        assert!(!is_m4a_ftyp(&mp4_video));

        assert!(!is_m4a_ftyp(b"not an mp4"));
    }
}
