use rustfft::{num_complex::Complex, FftPlanner};
use std::io::{Cursor, Read, Seek, SeekFrom};

use crate::wav_metadata_core;

pub(crate) const FFT_SIZE: usize = 2048;
pub(crate) const MAX_FRAMES: usize = 64;
pub(crate) const BANDWIDTH_THRESHOLD: f64 = 0.7;
const CUTOFF_ENERGY_RATIO: f64 = 0.02;

#[derive(Debug, Clone, PartialEq)]
pub(crate) enum SpectralHit {
    BandwidthCutoff {
        cutoff_freq: f64,
        nyquist: f64,
        bandwidth_ratio: f64,
    },
    LowFlatness {
        flatness: f64,
    },
}

pub(crate) fn decode_pcm_16le(data: &[u8], channels: u16) -> Vec<f64> {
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

pub(crate) fn compute_avg_spectrum_window(available: &[f64], fft_size: usize) -> Vec<f64> {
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

pub(crate) fn find_bandwidth_cutoff(spectrum: &[f64], sample_rate: u32) -> Option<(f64, f64)> {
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

pub(crate) fn spectral_flatness(spectrum: &[f64]) -> f64 {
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

pub(crate) fn detect_reader<R: Read + Seek>(reader: &mut R) -> std::io::Result<Vec<SpectralHit>> {
    let wav = match wav_metadata_core::parse_wav_reader(reader)? {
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

    let mut hits = Vec::new();

    if let Some((cutoff_freq, bandwidth_ratio)) =
        find_bandwidth_cutoff(&spectrum, wav.fmt.sample_rate)
    {
        let nyquist = wav.fmt.sample_rate as f64 / 2.0;
        hits.push(SpectralHit::BandwidthCutoff {
            cutoff_freq,
            nyquist,
            bandwidth_ratio,
        });
    }

    let flatness = spectral_flatness(&spectrum);
    let nyquist = wav.fmt.sample_rate as f64 / 2.0;
    if nyquist <= 12000.0 && wav.fmt.channels == 1 && flatness < 0.05 {
        hits.push(SpectralHit::LowFlatness { flatness });
    }

    Ok(hits)
}

#[allow(dead_code)]
pub(crate) fn detect_bytes(bytes: &[u8]) -> Vec<SpectralHit> {
    let mut cursor = Cursor::new(bytes);
    detect_reader(&mut cursor).unwrap_or_default()
}
