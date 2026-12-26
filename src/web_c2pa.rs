#![cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
//! Last resort for files whose C2PA data exists but cannot be parsed: look for
//! an AI source type in the raw bytes of the C2PA container. Files that parse
//! are handled by `c2pa_core`.

use crate::{c2pa_core::AI_SOURCE_TYPES, metadata_core::find_subsequence, mp4_metadata_core};

const PNG_SIGNATURE: &[u8; 8] = b"\x89PNG\r\n\x1a\n";
const PNG_C2PA_CHUNKS: [&[u8; 4]; 2] = [b"caBX", b"caBI"];
const JPEG_APP11: u8 = 0xEB;
const MP4_C2PA_UUID: [u8; 16] = [
    0xD8, 0xFE, 0xC3, 0xD6, 0x1B, 0x0E, 0x48, 0x3C, 0x92, 0x97, 0x58, 0x28, 0x87, 0x7E, 0xC4, 0x81,
];

/// AI source type named in the C2PA container of a file. The names are long
/// and case-sensitive, and only the container is searched, so media data cannot
/// match by chance.
pub(crate) fn find_ai_source_type(bytes: &[u8]) -> Option<&'static str> {
    let blocks = extract_manifest_blocks(bytes);
    AI_SOURCE_TYPES.iter().map(|(name, ..)| *name).find(|name| {
        blocks
            .iter()
            .any(|block| find_subsequence(block, name.as_bytes()).is_some())
    })
}

fn extract_manifest_blocks(bytes: &[u8]) -> Vec<Vec<u8>> {
    if bytes.starts_with(PNG_SIGNATURE) {
        extract_png_c2pa_chunks(bytes)
    } else if bytes.starts_with(&[0xFF, 0xD8]) {
        extract_jpeg_c2pa_segments(bytes)
    } else if mp4_metadata_core::is_mp4_like(bytes) {
        mp4_metadata_core::uuid_boxes(bytes, &MP4_C2PA_UUID)
            .into_iter()
            .map(<[u8]>::to_vec)
            .collect()
    } else {
        Vec::new()
    }
}

fn extract_png_c2pa_chunks(bytes: &[u8]) -> Vec<Vec<u8>> {
    let mut blocks = Vec::new();
    let mut pos = PNG_SIGNATURE.len();

    while pos + 12 <= bytes.len() {
        let length =
            u32::from_be_bytes([bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]])
                as usize;
        let chunk_type = &bytes[pos + 4..pos + 8];
        let data_start = pos + 8;
        let data_end = data_start.saturating_add(length);
        if data_end > bytes.len() {
            break;
        }

        if PNG_C2PA_CHUNKS.iter().any(|name| chunk_type == *name) {
            blocks.push(bytes[data_start..data_end].to_vec());
        }
        if chunk_type == b"IEND" {
            break;
        }

        pos = data_end.saturating_add(4);
    }

    blocks
}

fn extract_jpeg_c2pa_segments(bytes: &[u8]) -> Vec<Vec<u8>> {
    let mut blocks = Vec::new();
    let mut current_en: Option<[u8; 2]> = None;
    let mut current = Vec::new();
    let mut pos = 2usize;

    while pos + 4 <= bytes.len() {
        if bytes[pos] != 0xFF {
            pos += 1;
            continue;
        }

        while pos < bytes.len() && bytes[pos] == 0xFF {
            pos += 1;
        }
        if pos >= bytes.len() {
            break;
        }

        let marker = bytes[pos];
        pos += 1;
        if marker == 0xD9 || marker == 0xDA {
            break;
        }
        if marker == 0x00 || (0xD0..=0xD7).contains(&marker) {
            continue;
        }
        if pos + 2 > bytes.len() {
            break;
        }

        let segment_len = u16::from_be_bytes([bytes[pos], bytes[pos + 1]]) as usize;
        pos += 2;
        if segment_len < 2 {
            break;
        }

        let payload_len = segment_len - 2;
        if pos + payload_len > bytes.len() {
            break;
        }
        let payload = &bytes[pos..pos + payload_len];

        if marker == JPEG_APP11 {
            if let Some((en, part, starts_new_block)) = parse_jpeg_c2pa_payload(payload) {
                if starts_new_block || current_en != Some(en) {
                    if !current.is_empty() {
                        blocks.push(std::mem::take(&mut current));
                    }
                    current_en = Some(en);
                }
                current.extend_from_slice(part);
            } else if !current.is_empty() {
                blocks.push(std::mem::take(&mut current));
                current_en = None;
            }
        }

        pos += payload_len;
    }

    if !current.is_empty() {
        blocks.push(current);
    }

    blocks
}

fn parse_jpeg_c2pa_payload(payload: &[u8]) -> Option<([u8; 2], &[u8], bool)> {
    if payload.len() <= 16 || &payload[0..2] != b"JP" {
        return None;
    }

    let en = [payload[2], payload[3]];
    let sequence = u32::from_be_bytes([payload[4], payload[5], payload[6], payload[7]]);
    let starts_new_block = sequence == 1 && payload.len() > 28 && &payload[24..28] == b"c2pa";

    if starts_new_block {
        Some((en, &payload[8..], true))
    } else if sequence > 1 {
        Some((en, &payload[16..], false))
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MANIFEST: &[u8] =
        b"digitalSourceType http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia";
    const FOUND: Option<&str> = Some("compositeWithTrainedAlgorithmicMedia");

    fn png_with_chunk(chunk_type: &[u8; 4], data: &[u8]) -> Vec<u8> {
        let mut png = PNG_SIGNATURE.to_vec();
        for (chunk_type, data) in [
            (b"IHDR", [0; 13].as_slice()),
            (chunk_type, data),
            (b"IEND", &[]),
        ] {
            png.extend_from_slice(&(data.len() as u32).to_be_bytes());
            png.extend_from_slice(chunk_type);
            png.extend_from_slice(data);
            png.extend_from_slice(&0u32.to_be_bytes());
        }
        png
    }

    /// JPEG whose manifest is split over two APP11 segments.
    fn jpeg_with_app11_manifest(manifest: &[u8]) -> Vec<u8> {
        let mut jumbf = vec![0u8; 28];
        jumbf[4..8].copy_from_slice(b"jumb");
        jumbf[16..20].copy_from_slice(b"c2pa");
        let (first, second) = manifest.split_at(manifest.len() - 10);
        jumbf.extend_from_slice(first);

        let mut jpeg = vec![0xFF, 0xD8];
        // Later segments repeat the 8-byte box header before their data.
        for (sequence, body) in [(1u32, jumbf), (2, [&[0; 8], second].concat())] {
            let mut payload = b"JP\x02\x11".to_vec();
            payload.extend_from_slice(&sequence.to_be_bytes());
            payload.extend_from_slice(&body);
            jpeg.extend_from_slice(&[0xFF, JPEG_APP11]);
            jpeg.extend_from_slice(&((payload.len() + 2) as u16).to_be_bytes());
            jpeg.extend_from_slice(&payload);
        }
        jpeg.extend_from_slice(&[0xFF, 0xD9]);
        jpeg
    }

    fn mp4_box(box_type: &[u8; 4], payload: &[u8]) -> Vec<u8> {
        let mut out = ((8 + payload.len()) as u32).to_be_bytes().to_vec();
        out.extend_from_slice(box_type);
        out.extend_from_slice(payload);
        out
    }

    #[test]
    fn finds_the_source_type_inside_c2pa_containers() {
        assert_eq!(
            find_ai_source_type(&png_with_chunk(b"caBX", MANIFEST)),
            FOUND
        );
        assert_eq!(
            find_ai_source_type(&jpeg_with_app11_manifest(MANIFEST)),
            FOUND
        );

        let mut mp4 = mp4_box(b"ftyp", b"isom\0\0\0\0isommp42");
        mp4.extend_from_slice(&mp4_box(b"uuid", &[&MP4_C2PA_UUID, MANIFEST].concat()));
        assert_eq!(find_ai_source_type(&mp4), FOUND);
    }

    #[test]
    fn ignores_the_same_text_outside_the_container() {
        assert_eq!(
            find_ai_source_type(&png_with_chunk(b"tEXt", MANIFEST)),
            None
        );

        let mut mp4 = mp4_box(b"ftyp", b"isom\0\0\0\0isommp42");
        mp4.extend_from_slice(&mp4_box(b"uuid", &[&[0u8; 16], MANIFEST].concat()));
        mp4.extend_from_slice(&mp4_box(b"mdat", MANIFEST));
        assert_eq!(find_ai_source_type(&mp4), None);

        let pointer = b"version https://git-lfs.github.com/spec/v1\noid sha256:abc\nsize 1202004\n";
        assert_eq!(find_ai_source_type(pointer), None);
    }
}
