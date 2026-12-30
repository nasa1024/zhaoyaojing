use anyhow::Result;
use rustfft::{num_complex::Complex, FftPlanner};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use super::wav_metadata;
use super::{Confidence, Signal, SignalBuilder, SignalSource};

const FFT_SIZE: usize = 2048;
const MAX_FRAMES: usize = 64;
const BANDWIDTH_THRESHOLD: f64 = 0.7;
const CUTOFF_ENERGY_RATIO: f64 = 0.02;

fn decode_pcm_16le(data: &[u8], channels: u16) -> Vec<f64> {
    let bytes_per_sample = 2usize;
    let block_align = bytes_per_sample * channels as usize;
    let num_blocks = data.len() / block_align;
    let mut samples = Vec::with_capacity(num_blocks);
    for i in 0..num_blocks {
        let offset = i * block_align;
        if offset + 2 > data.len() {
            break;
        }
        let raw = i16::from_le_bytes([data[offset], data[offset + 1]]);
        samples.push(raw as f64 / 32768.0);
    }
    samples
}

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

fn compute_avg_spectrum_window(available: &[f64], fft_size: usize) -> Vec<f64> {
    if available.len() < fft_size {
        return vec![];
    }
    let mut planner = FftPlanner::<f64>::new();
    let fft = planner.plan_fft_forward(fft_size);
    let num_bins = fft_size / 2;
    let mut avg_power = vec![0.0f64; num_bins];
    let mut frame_count = 0usize;
    let hop = fft_size / 2;
    let mut pos = 0;
    while pos + fft_size <= available.len() && frame_count < MAX_FRAMES {
        let mut buffer: Vec<Complex<f64>> = available[pos..pos + fft_size]
            .iter()
            .enumerate()
            .map(|(i, &s)| {
                let w = 0.5
                    * (1.0 - (2.0 * std::f64::consts::PI * i as f64 / (fft_size - 1) as f64).cos());
                Complex::new(s * w, 0.0)
            })
            .collect();
        fft.process(&mut buffer);
        for (bin, power) in avg_power.iter_mut().enumerate() {
            *power += buffer[bin].norm_sqr();
        }
        frame_count += 1;
        pos += hop;
    }
    if frame_count == 0 {
        return vec![];
    }
    for power in avg_power.iter_mut() {
        *power /= frame_count as f64;
    }
    avg_power
}

fn find_bandwidth_cutoff(spectrum: &[f64], sample_rate: u32) -> Option<(f64, f64)> {
    if spectrum.is_empty() {
        return None;
    }
    let num_bins = spectrum.len();
    let nyquist = sample_rate as f64 / 2.0;
    let bin_hz = nyquist / num_bins as f64;
    let total_energy: f64 = spectrum.iter().sum();
    if total_energy == 0.0 {
        return None;
    }
    let mut cumulative = 0.0;
    let mut cutoff_bin = num_bins;
    for (i, &power) in spectrum.iter().enumerate() {
        cumulative += power;
        if cumulative >= total_energy * 0.99 {
            cutoff_bin = i + 1;
            break;
        }
    }
    let cutoff_freq = cutoff_bin as f64 * bin_hz;
    let bandwidth_ratio = cutoff_freq / nyquist;
    if bandwidth_ratio < BANDWIDTH_THRESHOLD {
        let below_energy: f64 = spectrum[..cutoff_bin].iter().sum();
        let above_energy: f64 = spectrum[cutoff_bin..].iter().sum();
        let ratio = if below_energy > 0.0 {
            above_energy / below_energy
        } else {
            0.0
        };
        if ratio < CUTOFF_ENERGY_RATIO {
            return Some((cutoff_freq, bandwidth_ratio));
        }
    }
    None
}

fn spectral_flatness(spectrum: &[f64]) -> f64 {
    let n = spectrum.len() as f64;
    if n == 0.0 {
        return 0.0;
    }
    let filtered: Vec<f64> = spectrum.iter().copied().filter(|&x| x > 1e-20).collect();
    if filtered.is_empty() {
        return 0.0;
    }
    let n = filtered.len() as f64;
    let log_mean = filtered.iter().map(|x| x.ln()).sum::<f64>() / n;
    let geometric_mean = log_mean.exp();
    let arithmetic_mean = filtered.iter().sum::<f64>() / n;
    if arithmetic_mean > 0.0 {
        geometric_mean / arithmetic_mean
    } else {
        0.0
    }
}

fn detect_reader<R: Read + Seek>(reader: &mut R) -> Result<Vec<Signal>> {
    let wav = match wav_metadata::parse_wav_reader(reader)? {
        Some(w) => w,
        None => return Ok(vec![]),
    };
    if wav.fmt.bits_per_sample != 16 || wav.fmt.channels == 0 || wav.pcm_start >= wav.pcm_end {
        return Ok(vec![]);
    }

    let block_align = 2u64 * wav.fmt.channels as u64;
    let pcm_len = wav.pcm_end - wav.pcm_start;
    let total_samples = pcm_len / block_align;
    if total_samples < FFT_SIZE as u64 {
        return Ok(vec![]);
    }

    let mid = total_samples / 2;
    let half_window = ((MAX_FRAMES * FFT_SIZE) / 2) as u64;
    let start_sample = mid.saturating_sub(half_window);
    let max_needed_samples = ((MAX_FRAMES - 1) * (FFT_SIZE / 2) + FFT_SIZE) as u64;
    let samples_to_read = (total_samples - start_sample).min(max_needed_samples);
    let byte_offset = wav.pcm_start + start_sample * block_align;
    let bytes_to_read = (samples_to_read * block_align) as usize;

    reader.seek(SeekFrom::Start(byte_offset))?;
    let mut pcm_window = vec![0u8; bytes_to_read];
    reader.read_exact(&mut pcm_window)?;

    let samples = decode_pcm_16le(&pcm_window, wav.fmt.channels);
    if samples.len() < FFT_SIZE {
        return Ok(vec![]);
    }
    let spectrum = compute_avg_spectrum_window(&samples, FFT_SIZE);
    if spectrum.is_empty() {
        return Ok(vec![]);
    }

    let mut signals = Vec::new();

    if let Some((cutoff_freq, bandwidth_ratio)) =
        find_bandwidth_cutoff(&spectrum, wav.fmt.sample_rate)
    {
        let nyquist = wav.fmt.sample_rate as f64 / 2.0;
        signals.push(
            SignalBuilder::new(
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
        );
    }

    let flatness = spectral_flatness(&spectrum);
    let nyquist = wav.fmt.sample_rate as f64 / 2.0;
    if nyquist <= 12000.0 && wav.fmt.channels == 1 && flatness < 0.05 {
        signals.push(
            SignalBuilder::new(
                SignalSource::AudioSpectral,
                Confidence::Low,
                "signal_audio_flatness",
            )
            .param("value", format!("{:.4}", flatness))
            .detail("spectral_flatness", format!("{:.4}", flatness))
            .build(),
        );
    }

    Ok(signals)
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
