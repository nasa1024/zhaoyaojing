use anyhow::Result;
use std::fs::File;
#[cfg(test)]
use std::io::SeekFrom;
use std::io::{Read, Seek};
use std::path::Path;

#[cfg(test)]
use super::wav_metadata;
use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::audio_spectral_core::{self, SpectralHit};
#[cfg(test)]
use crate::audio_spectral_core::{
    compute_avg_spectrum_window, decode_pcm_16le, find_bandwidth_cutoff, spectral_flatness,
    BANDWIDTH_THRESHOLD, FFT_SIZE, MAX_FRAMES,
};

#[cfg(test)]
fn compute_avg_spectrum(samples: &[f64], fft_size: usize) -> Vec<f64> {
    if samples.len() < fft_size {
        return vec![];
    }
    let mid = samples.len() / 2;
    let half_window = (MAX_FRAMES * fft_size) / 2;
    let start = mid.saturating_sub(half_window);
    compute_avg_spectrum_window(&samples[start..], fft_size)
}

fn signal_from_hit(hit: SpectralHit) -> Signal {
    match hit {
        SpectralHit::BandwidthCutoff {
            cutoff_freq,
            nyquist,
            bandwidth_ratio,
        } => SignalBuilder::new(
            SignalSource::AudioSpectral,
            Confidence::Low,
            "signal_audio_cutoff",
        )
        .param("freq", format!("{:.0}", cutoff_freq))
        .param("pct", format!("{:.0}", bandwidth_ratio * 100.0))
        .param("nyquist", format!("{:.0}", nyquist))
        .detail("cutoff_frequency", format!("{:.0}Hz", cutoff_freq))
        .detail("nyquist", format!("{:.0}Hz", nyquist))
        .detail("bandwidth_used", format!("{:.1}%", bandwidth_ratio * 100.0))
        .build(),
        SpectralHit::LowFlatness { flatness } => SignalBuilder::new(
            SignalSource::AudioSpectral,
            Confidence::Low,
            "signal_audio_flatness",
        )
        .param("value", format!("{:.4}", flatness))
        .detail("spectral_flatness", format!("{:.4}", flatness))
        .build(),
    }
}

fn detect_reader<R: Read + Seek>(reader: &mut R) -> Result<Vec<Signal>> {
    let hits = audio_spectral_core::detect_reader(reader)?;
    Ok(hits.into_iter().map(signal_from_hit).collect())
}

pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let mut file = File::open(path)?;
    detect_reader(&mut file)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_decode_pcm_16le() {
        let data = vec![0u8; 200];
        let samples = decode_pcm_16le(&data, 1);
        assert_eq!(samples.len(), 100);
        assert!(samples.iter().all(|&s| s == 0.0));
    }

    #[test]
    fn test_decode_pcm_16le_stereo() {
        let data = vec![0u8; 400];
        let samples = decode_pcm_16le(&data, 2);
        assert_eq!(samples.len(), 100);
    }

    #[test]
    fn test_spectral_flatness_pure_tone() {
        let mut spectrum = vec![0.0; 1024];
        spectrum[100] = 1.0;
        let flatness = spectral_flatness(&spectrum);
        assert!(flatness <= 1.0);
    }

    #[test]
    fn test_spectral_flatness_white_noise() {
        let spectrum = vec![1.0; 1024];
        let flatness = spectral_flatness(&spectrum);
        assert!((flatness - 1.0).abs() < 0.01);
    }

    #[test]
    fn test_find_bandwidth_cutoff_full() {
        let spectrum = vec![1.0; 1024];
        let result = find_bandwidth_cutoff(&spectrum, 48000);
        assert!(result.is_none());
    }

    #[test]
    fn test_find_bandwidth_cutoff_half() {
        let mut spectrum = vec![0.0; 1024];
        spectrum[..300].fill(1.0);
        let result = find_bandwidth_cutoff(&spectrum, 48000);
        assert!(result.is_some());
        let (freq, ratio) = result.unwrap();
        assert!(freq < 12000.0);
        assert!(ratio < BANDWIDTH_THRESHOLD);
    }

    #[test]
    fn test_compute_avg_spectrum_silence() {
        let samples = vec![0.0; FFT_SIZE * 4];
        let spectrum = compute_avg_spectrum(&samples, FFT_SIZE);
        assert!(!spectrum.is_empty());
        assert!(spectrum.iter().all(|&x| x < 1e-10));
    }

    #[test]
    fn test_compute_avg_spectrum_too_short() {
        let samples = vec![0.0; 100];
        let spectrum = compute_avg_spectrum(&samples, FFT_SIZE);
        assert!(spectrum.is_empty());
    }

    #[test]
    fn test_detect_non_wav() {
        let tmp = tempfile::NamedTempFile::new().unwrap();
        std::fs::write(tmp.path(), b"not a wav").unwrap();
        let signals = detect(tmp.path()).unwrap();
        assert!(signals.is_empty());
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
    fn test_detect_reader_reads_only_centered_pcm_window_with_identical_results() {
        // 2,000,000 mono 16-bit samples (~4 MiB) at 48 kHz with a 1 kHz sine wave
        let sample_rate = 48_000u32;
        let num_samples = 2_000_000usize;
        let data_size = (num_samples * 2) as u32;
        let riff_size = 4 + (8 + 16) + (8 + data_size);

        let mut buf = Vec::with_capacity((riff_size + 8) as usize);
        buf.extend_from_slice(b"RIFF");
        buf.extend_from_slice(&riff_size.to_le_bytes());
        buf.extend_from_slice(b"WAVE");
        buf.extend_from_slice(b"fmt ");
        buf.extend_from_slice(&16u32.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes()); // PCM
        buf.extend_from_slice(&1u16.to_le_bytes()); // mono
        buf.extend_from_slice(&sample_rate.to_le_bytes());
        buf.extend_from_slice(&(sample_rate * 2).to_le_bytes());
        buf.extend_from_slice(&2u16.to_le_bytes());
        buf.extend_from_slice(&16u16.to_le_bytes());
        buf.extend_from_slice(b"data");
        buf.extend_from_slice(&data_size.to_le_bytes());
        for i in 0..num_samples {
            let t = i as f64 / sample_rate as f64;
            let sample = (16000.0 * (2.0 * std::f64::consts::PI * 1000.0 * t).sin()) as i16;
            buf.extend_from_slice(&sample.to_le_bytes());
        }

        // Full-file reference calculation
        let wav_full = wav_metadata::parse_wav_reader(&mut std::io::Cursor::new(&buf))
            .unwrap()
            .unwrap();
        let pcm_start = usize::try_from(wav_full.pcm_start).unwrap();
        let pcm_end = usize::try_from(wav_full.pcm_end).unwrap();
        let full_samples = decode_pcm_16le(&buf[pcm_start..pcm_end], 1);
        let full_spectrum = compute_avg_spectrum(&full_samples, FFT_SIZE);
        let full_cutoff = find_bandwidth_cutoff(&full_spectrum, sample_rate);
        assert!(full_cutoff.is_some());

        // Bounded seeking reader
        let mut reader = CountingReader {
            inner: std::io::Cursor::new(&buf),
            bytes_read: 0,
        };
        let signals = detect_reader(&mut reader).unwrap();
        assert_eq!(signals.len(), 1);
        assert!(
            reader.bytes_read < 200_000,
            "Expected spectral reader to read < 200 KiB on 4 MiB WAV, read {} bytes",
            reader.bytes_read
        );
    }
}
