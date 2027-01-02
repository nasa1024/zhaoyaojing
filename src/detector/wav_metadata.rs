use anyhow::Result;
use std::fs::File;
#[cfg(test)]
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
pub(crate) use crate::wav_metadata_core::parse_wav_reader;
use crate::wav_metadata_core::{self, WavHit};

fn signal_from_hit(hit: WavHit) -> Signal {
    match hit {
        WavHit::InfoTool { key, value, tool } => SignalBuilder::new(
            SignalSource::WavMetadata,
            Confidence::Medium,
            "signal_wav_info_tool",
        )
        .param("key", key.as_str())
        .param("value", value.as_str())
        .tool(tool)
        .detail(key, value)
        .build(),
        WavHit::TtsSampleRate {
            channels,
            sample_rate,
            bits_per_sample,
        } => SignalBuilder::new(
            SignalSource::WavMetadata,
            Confidence::Low,
            "signal_wav_tts_heuristic",
        )
        .param("rate", sample_rate.to_string())
        .param("bits", bits_per_sample.to_string())
        .detail("channels", channels.to_string())
        .detail("sample_rate", format!("{}Hz", sample_rate))
        .detail("bits_per_sample", bits_per_sample.to_string())
        .heuristic()
        .build(),
    }
}

/// Combined result of a single-pass WAV metadata scan.
pub struct WavDetectionResult {
    pub signals: Vec<Signal>,
    pub xmp_xml: Option<String>,
}

pub fn detect_with_xmp(path: &Path) -> Result<WavDetectionResult> {
    let mut file = File::open(path)?;
    match parse_wav_reader(&mut file)? {
        Some(wav) => {
            let signals = wav_metadata_core::detect_header(&wav)
                .into_iter()
                .map(signal_from_hit)
                .collect();
            Ok(WavDetectionResult {
                signals,
                xmp_xml: wav.xmp_xml,
            })
        }
        None => Ok(WavDetectionResult {
            signals: Vec::new(),
            xmp_xml: None,
        }),
    }
}

pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    Ok(detect_with_xmp(path)?.signals)
}

pub fn dump_info(path: &Path) -> Result<Vec<(String, String)>> {
    let mut file = File::open(path)?;
    let wav = match parse_wav_reader(&mut file)? {
        Some(r) => r,
        None => return Ok(vec![]),
    };
    let fmt = wav.fmt;
    let info_entries = wav.info_entries;
    let mut props = Vec::new();
    props.push(("Sample Rate".to_string(), format!("{}Hz", fmt.sample_rate)));
    props.push(("Channels".to_string(), fmt.channels.to_string()));
    props.push((
        "Bits Per Sample".to_string(),
        fmt.bits_per_sample.to_string(),
    ));
    for (key, value) in info_entries {
        let label = match key.as_str() {
            "ISFT" => "Software (ISFT)",
            "ICMT" => "Comment (ICMT)",
            "IART" => "Artist (IART)",
            "IENG" => "Engineer (IENG)",
            "IPRD" => "Product (IPRD)",
            "IGNR" => "Genre (IGNR)",
            "INAM" => "Name (INAM)",
            "ICRD" => "Date (ICRD)",
            other => other,
        };
        props.push((label.to_string(), value));
    }
    Ok(props)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn make_wav(
        channels: u16,
        sample_rate: u32,
        bits_per_sample: u16,
        info_chunks: &[(&str, &str)],
    ) -> Vec<u8> {
        let byte_rate = sample_rate * channels as u32 * bits_per_sample as u32 / 8;
        let block_align = channels * bits_per_sample / 8;
        let data_size = 100u32 * block_align as u32;
        let mut buf = Vec::new();
        let mut info_buf = Vec::new();
        if !info_chunks.is_empty() {
            info_buf.extend_from_slice(b"INFO");
            for &(key, value) in info_chunks {
                let val_bytes = value.as_bytes();
                let padded_len = ((val_bytes.len() + 1 + 1) & !1) as u32;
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
        let riff_size = 4 + 8 + fmt_size + 8 + data_size + list_chunk_size;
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
        buf.extend_from_slice(&vec![0u8; data_size as usize]);
        buf
    }

    #[test]
    fn test_parse_wav_basic() {
        let wav = make_wav(1, 24000, 16, &[]);
        let header = parse_wav_reader(&mut std::io::Cursor::new(&wav))
            .unwrap()
            .unwrap();
        assert_eq!(header.fmt.channels, 1);
        assert_eq!(header.fmt.sample_rate, 24000);
        assert_eq!(header.fmt.bits_per_sample, 16);
        assert!(header.info_entries.is_empty());
    }

    #[test]
    fn test_parse_wav_with_info() {
        let wav = make_wav(2, 44100, 16, &[("ISFT", "Test Software")]);
        let header = parse_wav_reader(&mut std::io::Cursor::new(&wav))
            .unwrap()
            .unwrap();
        assert_eq!(header.fmt.channels, 2);
        assert_eq!(header.fmt.sample_rate, 44100);
        assert_eq!(header.info_entries.len(), 1);
        assert_eq!(header.info_entries[0].0, "ISFT");
        assert_eq!(header.info_entries[0].1, "Test Software");
    }

    #[test]
    fn test_tts_heuristic_mono_24k() {
        let wav = make_wav(1, 24000, 16, &[]);
        let tmp = tempfile::NamedTempFile::new().unwrap();
        fs::write(tmp.path(), &wav).unwrap();
        let signals = detect(tmp.path()).unwrap();
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].confidence, Confidence::Low);
    }

    #[test]
    fn test_no_tts_heuristic_stereo_44k() {
        let wav = make_wav(2, 44100, 16, &[]);
        let tmp = tempfile::NamedTempFile::new().unwrap();
        fs::write(tmp.path(), &wav).unwrap();
        let signals = detect(tmp.path()).unwrap();
        assert!(signals.is_empty());
    }

    #[test]
    fn test_info_tool_match() {
        let wav = make_wav(2, 44100, 16, &[("ISFT", "ElevenLabs TTS")]);
        let tmp = tempfile::NamedTempFile::new().unwrap();
        fs::write(tmp.path(), &wav).unwrap();
        let signals = detect(tmp.path()).unwrap();
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].tool, Some("elevenlabs".to_string()));
        assert_eq!(signals[0].confidence, Confidence::Medium);
    }

    #[test]
    fn test_not_wav() {
        let data = b"not a wav file at all";
        assert!(parse_wav_reader(&mut std::io::Cursor::new(data))
            .unwrap()
            .is_none());
    }

    #[test]
    fn test_dump_info() {
        let wav = make_wav(1, 24000, 16, &[("ISFT", "MyTool"), ("ICMT", "A comment")]);
        let tmp = tempfile::NamedTempFile::new().unwrap();
        fs::write(tmp.path(), &wav).unwrap();
        let props = dump_info(tmp.path()).unwrap();
        assert!(props
            .iter()
            .any(|(k, v)| k == "Sample Rate" && v == "24000Hz"));
        assert!(props
            .iter()
            .any(|(k, v)| k.contains("ISFT") && v == "MyTool"));
        assert!(props
            .iter()
            .any(|(k, v)| k.contains("ICMT") && v == "A comment"));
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

    #[test]
    fn test_parse_wav_reader_skips_large_data_chunk() {
        let data_size = 12 * 1_048_576u32;
        let channels = 2u16;
        let sample_rate = 44100u32;
        let bits_per_sample = 16u16;
        let byte_rate = sample_rate * channels as u32 * bits_per_sample as u32 / 8;
        let block_align = channels * bits_per_sample / 8;

        let val = b"ElevenLabs TTS\0\0";
        let mut info_buf = Vec::new();
        info_buf.extend_from_slice(b"INFO");
        info_buf.extend_from_slice(b"ISFT");
        info_buf.extend_from_slice(&(val.len() as u32).to_le_bytes());
        info_buf.extend_from_slice(val);

        let riff_size = 4 + (8 + 16) + (8 + data_size) + (8 + info_buf.len() as u32);
        let mut buf = Vec::with_capacity((riff_size + 8) as usize);
        buf.extend_from_slice(b"RIFF");
        buf.extend_from_slice(&riff_size.to_le_bytes());
        buf.extend_from_slice(b"WAVE");
        buf.extend_from_slice(b"fmt ");
        buf.extend_from_slice(&16u32.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&channels.to_le_bytes());
        buf.extend_from_slice(&sample_rate.to_le_bytes());
        buf.extend_from_slice(&byte_rate.to_le_bytes());
        buf.extend_from_slice(&block_align.to_le_bytes());
        buf.extend_from_slice(&bits_per_sample.to_le_bytes());
        buf.extend_from_slice(b"data");
        buf.extend_from_slice(&data_size.to_le_bytes());
        buf.resize(buf.len() + data_size as usize, 0);
        buf.extend_from_slice(b"LIST");
        buf.extend_from_slice(&(info_buf.len() as u32).to_le_bytes());
        buf.extend_from_slice(&info_buf);

        let mut reader = CountingReader {
            inner: std::io::Cursor::new(&buf),
            bytes_read: 0,
        };
        let header = parse_wav_reader(&mut reader).unwrap().unwrap();
        assert_eq!(header.fmt.sample_rate, 44100);
        assert_eq!(header.fmt.channels, 2);
        assert_eq!(header.pcm_end - header.pcm_start, data_size as u64);
        assert_eq!(header.info_entries.len(), 1);
        assert_eq!(header.info_entries[0].0, "ISFT");
        assert_eq!(header.info_entries[0].1, "ElevenLabs TTS");
        assert!(
            reader.bytes_read < 1024,
            "Expected WAV reader to skip 12 MiB data chunk, read {} bytes",
            reader.bytes_read
        );
    }

    #[test]
    fn test_parse_wav_reader_extracts_pmx_xmp_without_reading_data() {
        let data_size = 12 * 1_048_576u32;
        let channels = 2u16;
        let sample_rate = 44100u32;
        let bits_per_sample = 16u16;
        let byte_rate = sample_rate * channels as u32 * bits_per_sample as u32 / 8;
        let block_align = channels * bits_per_sample / 8;

        let xmp_xml = r#"<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description xmp:CreatorTool="Suno AI"/></rdf:RDF></x:xmpmeta>"#;
        let xmp_bytes = xmp_xml.as_bytes();
        let xmp_padded_len = (xmp_bytes.len() + 1) & !1;

        let riff_size = 4 + (8 + 16) + (8 + data_size) + (8 + xmp_padded_len as u32);
        let mut buf = Vec::with_capacity((riff_size + 8) as usize);
        buf.extend_from_slice(b"RIFF");
        buf.extend_from_slice(&riff_size.to_le_bytes());
        buf.extend_from_slice(b"WAVE");
        buf.extend_from_slice(b"fmt ");
        buf.extend_from_slice(&16u32.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&channels.to_le_bytes());
        buf.extend_from_slice(&sample_rate.to_le_bytes());
        buf.extend_from_slice(&byte_rate.to_le_bytes());
        buf.extend_from_slice(&block_align.to_le_bytes());
        buf.extend_from_slice(&bits_per_sample.to_le_bytes());
        buf.extend_from_slice(b"data");
        buf.extend_from_slice(&data_size.to_le_bytes());
        buf.resize(buf.len() + data_size as usize, b'<');
        buf.extend_from_slice(b"_PMX");
        buf.extend_from_slice(&(xmp_bytes.len() as u32).to_le_bytes());
        buf.extend_from_slice(xmp_bytes);
        if xmp_bytes.len() % 2 != 0 {
            buf.push(0);
        }

        let mut reader = CountingReader {
            inner: std::io::Cursor::new(&buf),
            bytes_read: 0,
        };
        let header = parse_wav_reader(&mut reader).unwrap().unwrap();
        assert_eq!(header.xmp_xml.as_deref(), Some(xmp_xml));
        assert!(
            reader.bytes_read < 2048,
            "Expected WAV _PMX reader to skip 12 MiB data chunk, read {} bytes",
            reader.bytes_read
        );
    }
}
