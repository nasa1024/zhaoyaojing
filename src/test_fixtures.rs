#![allow(dead_code)]

fn build_wav_with_raw_data(
    channels: u16,
    sample_rate: u32,
    bits_per_sample: u16,
    info_chunks: &[(&str, &str)],
    data_bytes: &[u8],
) -> Vec<u8> {
    let byte_rate = sample_rate * channels as u32 * bits_per_sample as u32 / 8;
    let block_align = channels * bits_per_sample / 8;
    let data_size = data_bytes.len() as u32;

    let mut info_buf = Vec::new();
    if !info_chunks.is_empty() {
        info_buf.extend_from_slice(b"INFO");
        for &(key, value) in info_chunks {
            let val_bytes = value.as_bytes();
            let padded_len = ((val_bytes.len() + 2) & !1) as u32;
            info_buf.extend_from_slice(key.as_bytes());
            info_buf.extend_from_slice(&padded_len.to_le_bytes());
            info_buf.extend_from_slice(val_bytes);
            info_buf.push(0);
            if (val_bytes.len() + 1) % 2 != 0 {
                info_buf.push(0);
            }
        }
    }

    let fmt_size = 16u32;
    let list_chunk_size = if info_buf.is_empty() {
        0
    } else {
        8 + info_buf.len() as u32
    };
    let riff_size = 4 + (8 + fmt_size) + list_chunk_size + (8 + data_size);

    let mut buf = Vec::with_capacity((riff_size + 8) as usize);
    buf.extend_from_slice(b"RIFF");
    buf.extend_from_slice(&riff_size.to_le_bytes());
    buf.extend_from_slice(b"WAVE");
    buf.extend_from_slice(b"fmt ");
    buf.extend_from_slice(&fmt_size.to_le_bytes());
    buf.extend_from_slice(&1u16.to_le_bytes());
    buf.extend_from_slice(&channels.to_le_bytes());
    buf.extend_from_slice(&sample_rate.to_le_bytes());
    buf.extend_from_slice(&byte_rate.to_le_bytes());
    buf.extend_from_slice(&block_align.to_le_bytes());
    buf.extend_from_slice(&bits_per_sample.to_le_bytes());
    if !info_buf.is_empty() {
        buf.extend_from_slice(b"LIST");
        buf.extend_from_slice(&(info_buf.len() as u32).to_le_bytes());
        buf.extend_from_slice(&info_buf);
    }
    buf.extend_from_slice(b"data");
    buf.extend_from_slice(&data_size.to_le_bytes());
    buf.extend_from_slice(data_bytes);
    buf
}

/// Build a PCM WAV byte buffer from explicit 16-bit samples and optional RIFF INFO tags.
pub(crate) fn build_wav_bytes(
    channels: u16,
    sample_rate: u32,
    bits_per_sample: u16,
    info_chunks: &[(&str, &str)],
    pcm_samples: &[i16],
) -> Vec<u8> {
    let mut data_bytes = Vec::with_capacity(pcm_samples.len() * 2);
    for &sample in pcm_samples {
        data_bytes.extend_from_slice(&sample.to_le_bytes());
    }
    build_wav_with_raw_data(
        channels,
        sample_rate,
        bits_per_sample,
        info_chunks,
        &data_bytes,
    )
}

/// Build a minimal silent PCM WAV byte buffer (100 frames) with optional RIFF INFO tags.
pub(crate) fn build_silent_wav(
    channels: u16,
    sample_rate: u32,
    bits_per_sample: u16,
    info_chunks: &[(&str, &str)],
) -> Vec<u8> {
    let block_align = channels * bits_per_sample / 8;
    let data_bytes = vec![0u8; 100 * block_align as usize];
    build_wav_with_raw_data(
        channels,
        sample_rate,
        bits_per_sample,
        info_chunks,
        &data_bytes,
    )
}

/// Build an ISOBMFF/MP4 box with a 32-bit size header.
pub(crate) fn build_mp4_box(box_type: &[u8; 4], payload: &[u8]) -> Vec<u8> {
    let size = (8 + payload.len()) as u32;
    let mut out = Vec::with_capacity(size as usize);
    out.extend_from_slice(&size.to_be_bytes());
    out.extend_from_slice(box_type);
    out.extend_from_slice(payload);
    out
}
