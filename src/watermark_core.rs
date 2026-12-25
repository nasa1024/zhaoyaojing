use std::cmp::Ordering;

pub(crate) const DWT_BLOCK: usize = 4;

// Precomputed 4x4 orthonormal DCT-II basis matrix:
// DCT4_MATRIX[k][i] = alpha(k) * cos(pi * (2*i + 1) * k / 8),
// where alpha(0) = sqrt(1/4) = 0.5 and alpha(k > 0) = sqrt(2/4) = 1/sqrt(2).
const DCT4_A: f64 = 0.5;
const DCT4_B: f64 = 0.653_281_482_438_188_3; // cos(pi/8) / sqrt(2)
const DCT4_C: f64 = 0.270_598_050_073_098_5; // cos(3*pi/8) / sqrt(2)

const DCT4_MATRIX: [[f64; 4]; 4] = [
    [DCT4_A, DCT4_A, DCT4_A, DCT4_A],
    [DCT4_B, DCT4_C, -DCT4_C, -DCT4_B],
    [DCT4_A, -DCT4_A, -DCT4_A, DCT4_A],
    [DCT4_C, -DCT4_B, DCT4_B, -DCT4_C],
];

/// Stack-only 4x4 orthonormal 2D DCT-II transform.
pub(crate) fn apply_2d_dct_4x4(block: &mut [f64; 16]) {
    let mut temp = [0.0f64; 16];

    // Row-wise 1D DCT
    for row in 0..4 {
        let base = row * 4;
        let r0 = block[base];
        let r1 = block[base + 1];
        let r2 = block[base + 2];
        let r3 = block[base + 3];
        for (k, basis) in DCT4_MATRIX.iter().enumerate() {
            temp[base + k] = r0 * basis[0] + r1 * basis[1] + r2 * basis[2] + r3 * basis[3];
        }
    }

    // Column-wise 1D DCT
    for col in 0..4 {
        let c0 = temp[col];
        let c1 = temp[4 + col];
        let c2 = temp[8 + col];
        let c3 = temp[12 + col];
        for (k, basis) in DCT4_MATRIX.iter().enumerate() {
            block[k * 4 + col] = c0 * basis[0] + c1 * basis[1] + c2 * basis[2] + c3 * basis[3];
        }
    }
}

/// Extract selected 4x4 DCT coefficients once per channel into a preallocated `Vec<f64>`.
pub(crate) fn extract_dct_coeffs(
    ll_subband: &[f64],
    width: usize,
    height: usize,
    coeff_indices: &[usize],
) -> Vec<f64> {
    let blocks_x = width / DWT_BLOCK;
    let blocks_y = height / DWT_BLOCK;
    let total_blocks = blocks_x * blocks_y;
    if total_blocks < 32 {
        return Vec::new();
    }

    let valid_per_block = coeff_indices.iter().filter(|&&idx| idx < 16).count();
    let mut coeffs = Vec::with_capacity(total_blocks * valid_per_block);

    for by in 0..blocks_y {
        let base_y = by * DWT_BLOCK;
        for bx in 0..blocks_x {
            let base_x = bx * DWT_BLOCK;
            let mut block = [0.0f64; 16];
            for row in 0..DWT_BLOCK {
                let y = base_y + row;
                let row_offset = y * width + base_x;
                let dst_offset = row * DWT_BLOCK;
                block[dst_offset..dst_offset + DWT_BLOCK]
                    .copy_from_slice(&ll_subband[row_offset..row_offset + DWT_BLOCK]);
            }
            apply_2d_dct_4x4(&mut block);
            for &idx in coeff_indices {
                if idx < 16 {
                    coeffs.push(block[idx]);
                }
            }
        }
    }

    coeffs
}

/// Quantize a single DCT coefficient into a parity bit for a given `quant_step`.
#[inline]
pub(crate) fn quantize_bit(coeff: f64, quant_step: f64) -> u8 {
    let q = (coeff / quant_step).round() as i64;
    (q.unsigned_abs() % 2) as u8
}

/// Evaluate cross-channel bit agreement across all `quant_steps` using cached channel DCT coefficients.
/// Returns `(best_agreement, best_q)`.
pub(crate) fn best_cross_channel_agreement(
    channel_coeffs: &[Vec<f64>],
    quant_steps: &[f64],
) -> (f64, f64) {
    if channel_coeffs.len() < 3 || channel_coeffs.iter().take(3).any(|c| c.is_empty()) {
        return (0.0, 0.0);
    }
    let min_len = channel_coeffs
        .iter()
        .take(3)
        .map(|c| c.len())
        .min()
        .unwrap_or(0);
    if min_len == 0 {
        return (0.0, 0.0);
    }

    let c0 = &channel_coeffs[0][..min_len];
    let c1 = &channel_coeffs[1][..min_len];
    let c2 = &channel_coeffs[2][..min_len];
    let total_compared = min_len * 3;

    let mut best_agreement = 0.0f64;
    let mut best_q = 0.0f64;

    for &q_step in quant_steps {
        let mut total_agree = 0usize;
        for k in 0..min_len {
            let b0 = quantize_bit(c0[k], q_step);
            let b1 = quantize_bit(c1[k], q_step);
            let b2 = quantize_bit(c2[k], q_step);
            total_agree += usize::from(b0 == b1) + usize::from(b0 == b2) + usize::from(b1 == b2);
        }
        let agreement = total_agree as f64 / total_compared as f64;
        if agreement > best_agreement {
            best_agreement = agreement;
            best_q = q_step;
        }
    }

    (best_agreement, best_q)
}

/// Estimate high-frequency channel noise via the median absolute Laplacian using linear-time selection.
#[allow(dead_code)]
pub(crate) fn estimate_noise_level(channel: &[f64], width: usize, height: usize) -> f64 {
    if width < 3 || height < 3 {
        return 0.0;
    }
    let interior_count = (width - 2) * (height - 2);
    let mut laplacian_values = Vec::with_capacity(interior_count);
    for y in 1..height - 1 {
        let row = y * width;
        let prev_row = (y - 1) * width;
        let next_row = (y + 1) * width;
        for x in 1..width - 1 {
            let center = channel[row + x];
            let top = channel[prev_row + x];
            let bottom = channel[next_row + x];
            let left = channel[row + (x - 1)];
            let right = channel[row + (x + 1)];
            let lap = (4.0 * center - top - bottom - left - right).abs();
            laplacian_values.push(lap);
        }
    }
    if laplacian_values.is_empty() {
        return 0.0;
    }
    let mid = laplacian_values.len() / 2;
    let (_, median, _) = laplacian_values
        .select_nth_unstable_by(mid, |a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal));
    *median / 0.6745
}

// ---------------------------------------------------------------------------
// Shared watermark confidence & invisible watermark detection (DWT-DCT)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum WatermarkConfidence {
    Low,
    Medium,
}

pub(crate) const INVISIBLE_MAX_DIM: u32 = 1024;
const INVISIBLE_MIN_DIM: usize = 64;
const QUANT_STEP: f64 = 36.0;
const ALT_QUANT_STEPS: &[f64] = &[25.0, 30.0, 40.0, 50.0];
const EMBED_INDICES: &[usize] = &[1, 2, 10, 11];
const INVISIBLE_MIN_INDICATORS: usize = 2;
const NOISE_ASYMMETRY_THRESHOLD: f64 = 0.08;
const BIT_AGREEMENT_THRESHOLD: f64 = 0.62;
const ENERGY_RATIO_SPREAD_THRESHOLD: f64 = 0.25;

// "Exceptionally strong" thresholds — when individual indicators far exceed their
// base thresholds, we upgrade confidence even with only 2/3 indicators firing.
const STRONG_BIT_AGREEMENT: f64 = 0.90;
const STRONG_ENERGY_SPREAD: f64 = 1.0;
const STRONG_NOISE_ASYMMETRY: f64 = 0.25;

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct InvisibleWatermarkHit {
    pub confidence: WatermarkConfidence,
    pub strong: bool,
    pub indicators: Vec<&'static str>,
    pub details: Vec<(String, String)>,
}

#[derive(Debug, Clone, PartialEq)]
#[allow(dead_code)]
pub(crate) struct InvisibleWatermarkDebug {
    pub channel_noises: Option<([f64; 3], f64)>,
    pub best_agreement: f64,
    pub best_q: f64,
    pub energy_ratios: Vec<(&'static str, f64)>,
    pub ratio_spread: Option<f64>,
}

#[derive(Debug, Clone, PartialEq)]
#[allow(dead_code)]
pub(crate) struct InvisibleWatermarkReport {
    pub hit: Option<InvisibleWatermarkHit>,
    pub debug: InvisibleWatermarkDebug,
}

#[allow(dead_code)]
pub(crate) fn detect_invisible_rgba(
    rgba: &[u8],
    width: u32,
    height: u32,
) -> Option<InvisibleWatermarkHit> {
    analyze_invisible_rgba(rgba, width, height).and_then(|report| report.hit)
}

pub(crate) fn analyze_invisible_rgba(
    rgba: &[u8],
    width: u32,
    height: u32,
) -> Option<InvisibleWatermarkReport> {
    let w = width as usize;
    let h = height as usize;
    let required_bytes = w.checked_mul(h)?.checked_mul(4)?;
    if rgba.len() < required_bytes || w < INVISIBLE_MIN_DIM || h < INVISIBLE_MIN_DIM {
        return None;
    }

    let cw = w - (w % 2);
    let ch = h - (h % 2);
    if cw < DWT_BLOCK * 4 || ch < DWT_BLOCK * 4 {
        return None;
    }

    let sub_w = cw / 2;
    let sub_h = ch / 2;

    let mut indicators: Vec<&'static str> = Vec::new();
    let mut details = Vec::new();
    let mut has_exceptionally_strong = false;

    // Analysis 1: Channel noise asymmetry (full w * h frame via exact stack histograms)
    let channel_noises = estimate_noise_levels_rgba(rgba, w, h);
    let mean_noise = channel_noises.iter().sum::<f64>() / 3.0;
    let mut debug_channel_noises = None;
    if mean_noise > 0.01 {
        let max_noise = channel_noises.iter().cloned().fold(f64::MIN, f64::max);
        let min_noise = channel_noises.iter().cloned().fold(f64::MAX, f64::min);
        let asymmetry = (max_noise - min_noise) / mean_noise;
        debug_channel_noises = Some((channel_noises, asymmetry));
        details.push(("noise_asymmetry".to_string(), format!("{:.3}", asymmetry)));
        if asymmetry > NOISE_ASYMMETRY_THRESHOLD {
            indicators.push("channel noise asymmetry");
            if asymmetry > STRONG_NOISE_ASYMMETRY {
                has_exceptionally_strong = true;
            }
        }
    }

    // Fused row-major RGB extraction, even cropping, Haar DWT, and energy accumulation,
    // reusing a single LL buffer across all 3 channels.
    let mut ll_buf = vec![0.0f64; sub_w * sub_h];
    let mut channel_coeffs: Vec<Vec<f64>> = Vec::with_capacity(3);
    let mut channel_energies = [(0.0f64, 0.0f64); 3];

    channel_energies[0] = haar_dwt_channel_rgba::<0>(rgba, w, sub_w, sub_h, &mut ll_buf);
    channel_coeffs.push(extract_dct_coeffs(&ll_buf, sub_w, sub_h, EMBED_INDICES));

    channel_energies[1] = haar_dwt_channel_rgba::<1>(rgba, w, sub_w, sub_h, &mut ll_buf);
    channel_coeffs.push(extract_dct_coeffs(&ll_buf, sub_w, sub_h, EMBED_INDICES));

    channel_energies[2] = haar_dwt_channel_rgba::<2>(rgba, w, sub_w, sub_h, &mut ll_buf);
    channel_coeffs.push(extract_dct_coeffs(&ll_buf, sub_w, sub_h, EMBED_INDICES));

    // Analysis 2: Cross-channel bit agreement
    let all_quant_steps: Vec<f64> = std::iter::once(QUANT_STEP)
        .chain(ALT_QUANT_STEPS.iter().copied())
        .collect();
    let (best_agreement, best_q) = best_cross_channel_agreement(&channel_coeffs, &all_quant_steps);
    details.push((
        "cross_channel_agreement".to_string(),
        format!("{:.3}", best_agreement),
    ));
    if best_agreement > BIT_AGREEMENT_THRESHOLD {
        indicators.push("cross-channel bit consistency");
        details.push(("best_quant_step".to_string(), format!("{:.0}", best_q)));
        if best_agreement > STRONG_BIT_AGREEMENT {
            has_exceptionally_strong = true;
        }
    }

    // Analysis 3: DWT residual energy ratio
    let mut energy_ratios = Vec::new();
    let mut debug_energy_ratios = Vec::new();
    for (ch_idx, &(ll_energy, detail_energy)) in channel_energies.iter().enumerate() {
        if ll_energy > 0.0 {
            let ratio = detail_energy / ll_energy;
            energy_ratios.push(ratio);
            debug_energy_ratios.push((["R", "G", "B"][ch_idx], ratio));
        }
    }
    let mut debug_ratio_spread = None;
    if energy_ratios.len() >= 2 {
        let max_ratio = energy_ratios.iter().cloned().fold(f64::MIN, f64::max);
        let min_ratio = energy_ratios.iter().cloned().fold(f64::MAX, f64::min);
        let mean_ratio = energy_ratios.iter().sum::<f64>() / energy_ratios.len() as f64;
        if mean_ratio > 0.0 {
            let ratio_spread = (max_ratio - min_ratio) / mean_ratio;
            debug_ratio_spread = Some(ratio_spread);
            details.push((
                "energy_ratio_spread".to_string(),
                format!("{:.4}", ratio_spread),
            ));
            if ratio_spread > ENERGY_RATIO_SPREAD_THRESHOLD {
                indicators.push("asymmetric DWT energy distribution");
                if ratio_spread > STRONG_ENERGY_SPREAD {
                    has_exceptionally_strong = true;
                }
            }
        }
    }

    let hit = if indicators.len() >= INVISIBLE_MIN_INDICATORS {
        let strong = indicators.len() >= 3 || (indicators.len() >= 2 && has_exceptionally_strong);
        let confidence = if strong {
            WatermarkConfidence::Medium
        } else {
            WatermarkConfidence::Low
        };
        Some(InvisibleWatermarkHit {
            confidence,
            strong,
            indicators,
            details,
        })
    } else {
        None
    };

    Some(InvisibleWatermarkReport {
        hit,
        debug: InvisibleWatermarkDebug {
            channel_noises: debug_channel_noises,
            best_agreement,
            best_q,
            energy_ratios: debug_energy_ratios,
            ratio_spread: debug_ratio_spread,
        },
    })
}

/// Estimate high-frequency RGB noise directly from RGBA bytes using exact integer
/// absolute Laplacians (`0..=1020`) tallied into stack-allocated histograms.
fn estimate_noise_levels_rgba(rgba: &[u8], width: usize, height: usize) -> [f64; 3] {
    if width < 3 || height < 3 {
        return [0.0; 3];
    }
    let Some(required) = width.checked_mul(height).and_then(|n| n.checked_mul(4)) else {
        return [0.0; 3];
    };
    if rgba.len() < required {
        return [0.0; 3];
    }

    let mut hists = [[0u32; 1021]; 3];
    let row_stride = width * 4;

    for y in 1..height - 1 {
        let prev_row = &rgba[(y - 1) * row_stride..y * row_stride];
        let curr_row = &rgba[y * row_stride..(y + 1) * row_stride];
        let next_row = &rgba[(y + 1) * row_stride..(y + 2) * row_stride];

        for x in 1..width - 1 {
            let base = x * 4;
            let prev_px = &prev_row[base..base + 3];
            let next_px = &next_row[base..base + 3];
            let curr_win = &curr_row[base - 4..base + 8];

            for c in 0..3 {
                let center = curr_win[4 + c] as i32;
                let top = prev_px[c] as i32;
                let bottom = next_px[c] as i32;
                let left = curr_win[c] as i32;
                let right = curr_win[8 + c] as i32;
                let lap = (4 * center - top - bottom - left - right).unsigned_abs() as usize;
                hists[c][lap] += 1;
            }
        }
    }

    let mid = ((width - 2) * (height - 2)) / 2;
    let mut noises = [0.0f64; 3];
    for c in 0..3 {
        let mut acc = 0usize;
        for (val, &count) in hists[c].iter().enumerate() {
            acc += count as usize;
            if acc > mid {
                noises[c] = val as f64 / 0.6745;
                break;
            }
        }
    }
    noises
}

/// Single-pass row-major 2D Haar DWT for one RGB channel directly from RGBA bytes.
/// Implicitly crops odd dimensions to `(2 * half_w, 2 * half_h)`, writes the LL
/// subband into `ll_out`, and returns `(ll_energy, detail_energy)` without
/// allocating intermediate or detail subband buffers.
fn haar_dwt_channel_rgba<const CH: usize>(
    rgba: &[u8],
    width: usize,
    half_w: usize,
    half_h: usize,
    ll_out: &mut [f64],
) -> (f64, f64) {
    debug_assert!(CH < 3);
    debug_assert!(ll_out.len() >= half_w * half_h);

    let row_stride = width * 4;
    let pair_bytes = half_w * 8;
    let inv_sqrt2 = 1.0 / std::f64::consts::SQRT_2;
    let mut ll_energy_x4 = 0u64;
    let mut detail_energy_x4 = 0u64;

    for y in 0..half_h {
        let row0_start = (2 * y) * row_stride;
        let row1_start = (2 * y + 1) * row_stride;
        let row0 = &rgba[row0_start..row0_start + pair_bytes];
        let row1 = &rgba[row1_start..row1_start + pair_bytes];
        let ll_row = &mut ll_out[y * half_w..(y + 1) * half_w];

        for ((p0, p1), ll_slot) in row0
            .chunks_exact(8)
            .zip(row1.chunks_exact(8))
            .zip(ll_row.iter_mut())
        {
            let a0 = p0[CH] as i32;
            let b0 = p0[CH + 4] as i32;
            let a1 = p1[CH] as i32;
            let b1 = p1[CH + 4] as i32;

            let row_low0 = a0 + b0;
            let row_low1 = a1 + b1;
            let row_high0 = a0 - b0;
            let row_high1 = a1 - b1;

            let ll2 = row_low0 + row_low1;
            let lh2 = row_low0 - row_low1;
            let hl2 = row_high0 + row_high1;
            let hh2 = row_high0 - row_high1;

            *ll_slot = (row_low0 as f64 * inv_sqrt2 + row_low1 as f64 * inv_sqrt2) * inv_sqrt2;
            ll_energy_x4 += (ll2 * ll2) as u64;
            detail_energy_x4 += (lh2 * lh2 + hl2 * hl2 + hh2 * hh2) as u64;
        }
    }

    (ll_energy_x4 as f64 * 0.25, detail_energy_x4 as f64 * 0.25)
}

#[cfg(test)]
fn extract_rgb_channels(rgba: &[u8], w: usize, h: usize) -> [Vec<f64>; 3] {
    let mut r = Vec::with_capacity(w * h);
    let mut g = Vec::with_capacity(w * h);
    let mut b = Vec::with_capacity(w * h);
    for pixel in rgba.chunks_exact(4).take(w * h) {
        r.push(pixel[0] as f64);
        g.push(pixel[1] as f64);
        b.push(pixel[2] as f64);
    }
    [r, g, b]
}

#[cfg(test)]
struct DwtSubbands {
    ll: Vec<f64>,
    lh: Vec<f64>,
    hl: Vec<f64>,
    hh: Vec<f64>,
}

#[cfg(test)]
fn haar_dwt_2d(data: &[f64], width: usize, height: usize) -> DwtSubbands {
    let half_w = width / 2;
    let half_h = height / 2;
    let inv_sqrt2 = 1.0 / std::f64::consts::SQRT_2;
    let mut row_low = vec![0.0; half_w * height];
    let mut row_high = vec![0.0; half_w * height];
    for y in 0..height {
        for x in 0..half_w {
            let a = data[y * width + 2 * x];
            let b = data[y * width + 2 * x + 1];
            row_low[y * half_w + x] = (a + b) * inv_sqrt2;
            row_high[y * half_w + x] = (a - b) * inv_sqrt2;
        }
    }
    let mut ll = vec![0.0; half_w * half_h];
    let mut lh = vec![0.0; half_w * half_h];
    let mut hl = vec![0.0; half_w * half_h];
    let mut hh = vec![0.0; half_w * half_h];
    for x in 0..half_w {
        for y in 0..half_h {
            let a_low = row_low[2 * y * half_w + x];
            let b_low = row_low[(2 * y + 1) * half_w + x];
            ll[y * half_w + x] = (a_low + b_low) * inv_sqrt2;
            lh[y * half_w + x] = (a_low - b_low) * inv_sqrt2;
            let a_high = row_high[2 * y * half_w + x];
            let b_high = row_high[(2 * y + 1) * half_w + x];
            hl[y * half_w + x] = (a_high + b_high) * inv_sqrt2;
            hh[y * half_w + x] = (a_high - b_high) * inv_sqrt2;
        }
    }
    DwtSubbands { ll, lh, hl, hh }
}

// ---------------------------------------------------------------------------
// Visible corner-text watermark detection
// ---------------------------------------------------------------------------

/// Maximum image dimension — higher than invisible watermark detector since we need spatial detail.
#[allow(dead_code)]
pub(crate) const VISIBLE_MAX_DIM: u32 = 2048;
/// Images smaller than this are unlikely to have meaningful visible watermarks.
pub(crate) const VISIBLE_MIN_DIM: u32 = 200;

// Corner region sizing (fraction of image dimensions)
const CORNER_WIDTH_FRAC: f64 = 0.22;
const CORNER_HEIGHT_FRAC: f64 = 0.12;
const CORNER_MIN_WIDTH_PX: u32 = 80;
const CORNER_MIN_HEIGHT_PX: u32 = 50;

// Text detection thresholds
/// Bright pixels must be this many luminance units above the corner region mean.
const BRIGHT_DELTA: f64 = 35.0;
/// Minimum valid horizontal run length for text-like patterns.
const MIN_RUN_LENGTH: u32 = 3;
/// Maximum valid horizontal run length for text-like patterns.
const MAX_RUN_LENGTH: u32 = 60;
/// A row needs at least this many valid bright runs to count as a "text row".
const MIN_RUNS_PER_ROW: u32 = 2;
/// Minimum fraction of rows within the text bounding box that must be text rows.
const MIN_TEXT_ROWS_FRACTION: f64 = 0.12;
/// Maximum bbox height as fraction of corner region height. Rejects non-compact matches.
const MAX_BBOX_HEIGHT_FRAC: f64 = 0.50;
/// Maximum gap (in rows) between consecutive text rows within a cluster.
const MAX_CLUSTER_GAP: u32 = 3;
/// Minimum bright pixel ratio within the text bounding box.
const MIN_BRIGHT_RATIO: f64 = 0.03;
/// Maximum bright pixel ratio within the text bounding box.
const MAX_BRIGHT_RATIO: f64 = 0.50;
/// Minimum number of text rows to consider a cluster valid.
const MIN_TEXT_ROW_COUNT: u32 = 3;
/// Minimum bounding box dimensions for a valid text cluster.
const MIN_BBOX_WIDTH: u32 = 30;
const MIN_BBOX_HEIGHT: u32 = 12;
/// Bimodal luminance check: minimum difference between cluster centers.
const BIMODAL_CENTER_DIFF: f64 = 50.0;

/// Minimum indicators required to report a visible watermark detection.
const VISIBLE_MIN_INDICATORS: usize = 2;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Corner {
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
}

impl Corner {
    pub(crate) fn name(&self) -> &'static str {
        match self {
            Corner::TopLeft => "top-left",
            Corner::TopRight => "top-right",
            Corner::BottomLeft => "bottom-left",
            Corner::BottomRight => "bottom-right",
        }
    }

    /// Top-left and bottom-right are known positions for Chinese AI disclosure watermarks.
    pub(crate) fn is_known_ai_position(&self) -> bool {
        matches!(self, Corner::TopLeft | Corner::BottomRight)
    }
}

/// Bounding box of detected text cluster within a corner region.
struct TextBbox {
    x0: u32,
    y0: u32,
    x1: u32,
    y1: u32,
}

struct TextCluster {
    start_row: u32,
    end_row: u32,
}

struct TextAnalysis {
    bright_ratio: f64,
    text_row_fraction: f64,
    is_bimodal: bool,
    mean_lum: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct VisibleWatermarkHit {
    pub corner: Corner,
    pub confidence: WatermarkConfidence,
    pub is_known_ai_badge: bool,
    pub region_mean_luminance: f64,
    pub bright_pixel_ratio: f64,
    pub text_row_fraction: f64,
    pub indicator_count: usize,
    pub indicators: Vec<String>,
}

#[derive(Debug, Clone, PartialEq)]
#[allow(dead_code)]
pub(crate) enum VisibleDebugEvent {
    InsufficientTextRows {
        corner: Corner,
        region_mean: f64,
        bright_threshold: u8,
        total_text_rows: u32,
    },
    ClusterEvaluated {
        corner: Corner,
        region_mean: f64,
        bbox_x0: u32,
        bbox_y0: u32,
        bbox_x1: u32,
        bbox_y1: u32,
        bright_ratio: f64,
        text_row_fraction: f64,
        is_bimodal: bool,
        indicator_count: usize,
    },
}

#[derive(Debug, Clone, PartialEq)]
#[allow(dead_code)]
pub(crate) struct VisibleWatermarkReport {
    pub detections: Vec<VisibleWatermarkHit>,
    pub debug_events: Vec<VisibleDebugEvent>,
}

#[allow(dead_code)]
pub(crate) fn detect_visible_gray(gray: &[u8], w: u32, h: u32) -> Vec<VisibleWatermarkHit> {
    analyze_visible_gray(gray, w, h).detections
}

pub(crate) fn analyze_visible_gray(gray: &[u8], w: u32, h: u32) -> VisibleWatermarkReport {
    let required_bytes = match (w as usize).checked_mul(h as usize) {
        Some(n) => n,
        None => {
            return VisibleWatermarkReport {
                detections: Vec::new(),
                debug_events: Vec::new(),
            };
        }
    };
    if gray.len() < required_bytes || w < VISIBLE_MIN_DIM || h < VISIBLE_MIN_DIM {
        return VisibleWatermarkReport {
            detections: Vec::new(),
            debug_events: Vec::new(),
        };
    }

    // Corner region dimensions
    let region_w = ((w as f64 * CORNER_WIDTH_FRAC) as u32)
        .max(CORNER_MIN_WIDTH_PX)
        .min(w / 2);
    let region_h = ((h as f64 * CORNER_HEIGHT_FRAC) as u32)
        .max(CORNER_MIN_HEIGHT_PX)
        .min(h / 2);

    let corners = [
        Corner::TopLeft,
        Corner::TopRight,
        Corner::BottomLeft,
        Corner::BottomRight,
    ];

    let mut detections = Vec::new();
    let mut debug_events = Vec::new();

    for &corner in &corners {
        let (ox, oy) = corner_offset(corner, w, h, region_w, region_h);
        let region = extract_region(gray, w, ox, oy, region_w, region_h);

        let region_mean = compute_mean(&region);
        let bright_threshold = (region_mean + BRIGHT_DELTA).min(255.0) as u8;

        // Step 1: Find text rows (rows with multiple bright pixel runs)
        let text_rows = find_text_rows(&region, region_w, region_h, bright_threshold);

        let total_text_rows = text_rows.iter().filter(|&&v| v).count() as u32;
        if total_text_rows < MIN_TEXT_ROW_COUNT {
            debug_events.push(VisibleDebugEvent::InsufficientTextRows {
                corner,
                region_mean,
                bright_threshold,
                total_text_rows,
            });
            continue;
        }

        // Step 2: Split text rows into compact clusters (groups separated by gaps)
        let clusters = find_text_clusters(&text_rows);

        for cluster in &clusters {
            let cluster_h = cluster.end_row - cluster.start_row;
            if cluster_h < MIN_BBOX_HEIGHT
                || cluster_h as f64 > region_h as f64 * MAX_BBOX_HEIGHT_FRAC
            {
                continue;
            }

            // Find bounding box of bright pixels within this cluster's row range
            let bbox = match find_cluster_bbox(
                &region,
                region_w,
                cluster.start_row,
                cluster.end_row,
                bright_threshold,
            ) {
                Some(b) => b,
                None => continue,
            };

            if bbox.x1 - bbox.x0 < MIN_BBOX_WIDTH {
                continue;
            }

            // Step 3: Analyze text characteristics within bounding box
            let analysis = analyze_text_cluster(&region, region_w, &bbox, bright_threshold);

            let mut indicator_count = 0usize;
            let mut indicators = Vec::new();

            if analysis.bright_ratio >= MIN_BRIGHT_RATIO
                && analysis.bright_ratio <= MAX_BRIGHT_RATIO
            {
                indicator_count += 1;
                indicators.push(format!(
                    "bright pixel ratio {:.0}%",
                    analysis.bright_ratio * 100.0
                ));
            }

            if analysis.text_row_fraction >= MIN_TEXT_ROWS_FRACTION {
                indicator_count += 1;
                indicators.push("horizontal text runs".to_string());
            }

            if analysis.is_bimodal {
                indicator_count += 1;
                indicators.push("bimodal luminance".to_string());
            }

            debug_events.push(VisibleDebugEvent::ClusterEvaluated {
                corner,
                region_mean,
                bbox_x0: bbox.x0 + ox,
                bbox_y0: bbox.y0 + oy,
                bbox_x1: bbox.x1 + ox,
                bbox_y1: bbox.y1 + oy,
                bright_ratio: analysis.bright_ratio,
                text_row_fraction: analysis.text_row_fraction,
                is_bimodal: analysis.is_bimodal,
                indicator_count,
            });

            if indicator_count < VISIBLE_MIN_INDICATORS {
                continue;
            }

            let is_known_ai_badge = corner.is_known_ai_position() && indicator_count >= 3;
            let confidence = if is_known_ai_badge {
                WatermarkConfidence::Medium
            } else {
                WatermarkConfidence::Low
            };

            detections.push(VisibleWatermarkHit {
                corner,
                confidence,
                is_known_ai_badge,
                region_mean_luminance: analysis.mean_lum,
                bright_pixel_ratio: analysis.bright_ratio,
                text_row_fraction: analysis.text_row_fraction,
                indicator_count,
                indicators,
            });

            // One detection per corner is enough
            break;
        }
    }

    VisibleWatermarkReport {
        detections,
        debug_events,
    }
}

/// Compute the top-left origin of a corner region.
fn corner_offset(corner: Corner, w: u32, h: u32, rw: u32, rh: u32) -> (u32, u32) {
    match corner {
        Corner::TopLeft => (0, 0),
        Corner::TopRight => (w.saturating_sub(rw), 0),
        Corner::BottomLeft => (0, h.saturating_sub(rh)),
        Corner::BottomRight => (w.saturating_sub(rw), h.saturating_sub(rh)),
    }
}

/// Extract a rectangular region of grayscale pixels.
fn extract_region(gray: &[u8], width: u32, ox: u32, oy: u32, rw: u32, rh: u32) -> Vec<u8> {
    let mut region = Vec::with_capacity((rw * rh) as usize);
    for y in oy..oy + rh {
        for x in ox..ox + rw {
            region.push(gray[(y * width + x) as usize]);
        }
    }
    region
}

/// Compute mean luminance of a region.
fn compute_mean(region: &[u8]) -> f64 {
    if region.is_empty() {
        return 128.0;
    }
    let sum: u64 = region.iter().map(|&v| v as u64).sum();
    sum as f64 / region.len() as f64
}

/// Identify which rows contain text-like bright pixel runs.
/// Returns a boolean per row.
fn find_text_rows(region: &[u8], rw: u32, rh: u32, bright_threshold: u8) -> Vec<bool> {
    let mut text_rows = Vec::with_capacity(rh as usize);
    for y in 0..rh {
        let mut run_len = 0u32;
        let mut runs_in_row = 0u32;
        for x in 0..rw {
            if region[(y * rw + x) as usize] >= bright_threshold {
                run_len += 1;
            } else {
                if (MIN_RUN_LENGTH..=MAX_RUN_LENGTH).contains(&run_len) {
                    runs_in_row += 1;
                }
                run_len = 0;
            }
        }
        // Check final run
        if (MIN_RUN_LENGTH..=MAX_RUN_LENGTH).contains(&run_len) {
            runs_in_row += 1;
        }
        text_rows.push(runs_in_row >= MIN_RUNS_PER_ROW);
    }
    text_rows
}

/// Split text rows into compact clusters separated by gaps of non-text rows.
/// Each cluster is a contiguous (or near-contiguous) group of text rows.
fn find_text_clusters(text_rows: &[bool]) -> Vec<TextCluster> {
    let mut clusters = Vec::new();
    let mut start: Option<u32> = None;
    let mut gap = 0u32;

    for (y, &is_text) in text_rows.iter().enumerate() {
        let y = y as u32;
        if is_text {
            if start.is_none() {
                start = Some(y);
            }
            gap = 0;
        } else if let Some(s) = start {
            gap += 1;
            if gap > MAX_CLUSTER_GAP {
                let end = y - gap;
                if end > s + MIN_TEXT_ROW_COUNT {
                    clusters.push(TextCluster {
                        start_row: s,
                        end_row: end,
                    });
                }
                start = None;
                gap = 0;
            }
        }
    }

    // Final cluster
    if let Some(s) = start {
        let end = text_rows.len() as u32 - gap;
        if end > s + MIN_TEXT_ROW_COUNT {
            clusters.push(TextCluster {
                start_row: s,
                end_row: end,
            });
        }
    }

    // Sort by size (largest first — most likely to be the real watermark)
    clusters.sort_by(|a, b| {
        let a_size = a.end_row - a.start_row;
        let b_size = b.end_row - b.start_row;
        b_size.cmp(&a_size)
    });

    clusters
}

/// Find the bounding box of bright pixels within a row range.
fn find_cluster_bbox(
    region: &[u8],
    rw: u32,
    start_row: u32,
    end_row: u32,
    bright_threshold: u8,
) -> Option<TextBbox> {
    let mut min_x = rw;
    let mut max_x = 0u32;

    for y in start_row..end_row {
        for x in 0..rw {
            if region[(y * rw + x) as usize] >= bright_threshold {
                min_x = min_x.min(x);
                max_x = max_x.max(x);
            }
        }
    }

    if max_x > min_x {
        let pad_x = ((max_x - min_x) / 10).max(2);
        let pad_y = ((end_row - start_row) / 10).max(1);
        Some(TextBbox {
            x0: min_x.saturating_sub(pad_x),
            y0: start_row.saturating_sub(pad_y),
            x1: (max_x + pad_x).min(rw),
            y1: (end_row + pad_y).min(region.len() as u32 / rw),
        })
    } else {
        None
    }
}

/// Analyze text characteristics within the text cluster bounding box.
fn analyze_text_cluster(
    region: &[u8],
    rw: u32,
    bbox: &TextBbox,
    bright_threshold: u8,
) -> TextAnalysis {
    let bw = bbox.x1 - bbox.x0;
    let bh = bbox.y1 - bbox.y0;

    // Bright pixel ratio within bbox
    let mut bright_count = 0u32;
    let mut sum_lum = 0u64;
    let total = bw * bh;
    for y in bbox.y0..bbox.y1 {
        for x in bbox.x0..bbox.x1 {
            let v = region[(y * rw + x) as usize];
            sum_lum += v as u64;
            if v >= bright_threshold {
                bright_count += 1;
            }
        }
    }
    let bright_ratio = if total > 0 {
        bright_count as f64 / total as f64
    } else {
        0.0
    };
    let mean_lum = if total > 0 {
        sum_lum as f64 / total as f64
    } else {
        0.0
    };

    // Text row fraction within bbox
    let mut text_rows_in_bbox = 0u32;
    for y in bbox.y0..bbox.y1 {
        let mut run_len = 0u32;
        let mut runs = 0u32;
        for x in bbox.x0..bbox.x1 {
            if region[(y * rw + x) as usize] >= bright_threshold {
                run_len += 1;
            } else {
                if (MIN_RUN_LENGTH..=MAX_RUN_LENGTH).contains(&run_len) {
                    runs += 1;
                }
                run_len = 0;
            }
        }
        if (MIN_RUN_LENGTH..=MAX_RUN_LENGTH).contains(&run_len) {
            runs += 1;
        }
        if runs >= MIN_RUNS_PER_ROW {
            text_rows_in_bbox += 1;
        }
    }
    let text_row_fraction = if bh > 0 {
        text_rows_in_bbox as f64 / bh as f64
    } else {
        0.0
    };

    // Bimodal luminance check
    let is_bimodal = check_bimodal(region, rw, bbox, bright_threshold);

    TextAnalysis {
        bright_ratio,
        text_row_fraction,
        is_bimodal,
        mean_lum,
    }
}

/// Check if the bounding box has a bimodal luminance distribution (background + text).
fn check_bimodal(region: &[u8], rw: u32, bbox: &TextBbox, threshold: u8) -> bool {
    let mut dark_sum = 0u64;
    let mut dark_count = 0u64;
    let mut bright_sum = 0u64;
    let mut bright_count = 0u64;

    for y in bbox.y0..bbox.y1 {
        for x in bbox.x0..bbox.x1 {
            let v = region[(y * rw + x) as usize] as u64;
            if v >= threshold as u64 {
                bright_sum += v;
                bright_count += 1;
            } else {
                dark_sum += v;
                dark_count += 1;
            }
        }
    }

    if dark_count == 0 || bright_count == 0 {
        return false;
    }

    let dark_mean = dark_sum as f64 / dark_count as f64;
    let bright_mean = bright_sum as f64 / bright_count as f64;
    let total = (dark_count + bright_count) as f64;
    let smaller = dark_count.min(bright_count) as f64;

    // Two clusters far apart, smaller cluster is 3-50% of total
    (bright_mean - dark_mean) > BIMODAL_CENTER_DIFF
        && smaller / total >= 0.03
        && smaller / total <= 0.50
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reference_2d_dct_ortho(block: &mut [f64], size: usize) {
        let n = size as f64;
        for row in 0..size {
            let start = row * size;
            let input: Vec<f64> = block[start..start + size].to_vec();
            for k in 0..size {
                let mut sum = 0.0;
                for (i, val) in input.iter().enumerate() {
                    sum += val
                        * (std::f64::consts::PI * (2.0 * i as f64 + 1.0) * k as f64 / (2.0 * n))
                            .cos();
                }
                let scale = if k == 0 {
                    (1.0 / n).sqrt()
                } else {
                    (2.0 / n).sqrt()
                };
                block[start + k] = sum * scale;
            }
        }
        for col in 0..size {
            let input: Vec<f64> = (0..size).map(|row| block[row * size + col]).collect();
            for k in 0..size {
                let mut sum = 0.0;
                for (i, val) in input.iter().enumerate() {
                    sum += val
                        * (std::f64::consts::PI * (2.0 * i as f64 + 1.0) * k as f64 / (2.0 * n))
                            .cos();
                }
                let scale = if k == 0 {
                    (1.0 / n).sqrt()
                } else {
                    (2.0 / n).sqrt()
                };
                block[k * size + col] = sum * scale;
            }
        }
    }

    fn reference_estimate_noise_level(channel: &[f64], width: usize, height: usize) -> f64 {
        if width < 3 || height < 3 {
            return 0.0;
        }
        let mut laplacian_values = Vec::new();
        for y in 1..height - 1 {
            for x in 1..width - 1 {
                let center = channel[y * width + x];
                let top = channel[(y - 1) * width + x];
                let bottom = channel[(y + 1) * width + x];
                let left = channel[y * width + (x - 1)];
                let right = channel[y * width + (x + 1)];
                laplacian_values.push((4.0 * center - top - bottom - left - right).abs());
            }
        }
        if laplacian_values.is_empty() {
            return 0.0;
        }
        laplacian_values.sort_by(|a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal));
        laplacian_values[laplacian_values.len() / 2] / 0.6745
    }

    fn reference_extract_bits(
        ll_subband: &[f64],
        width: usize,
        height: usize,
        quant_step: f64,
        coeff_indices: &[usize],
    ) -> Vec<u8> {
        let blocks_x = width / DWT_BLOCK;
        let blocks_y = height / DWT_BLOCK;
        if blocks_x * blocks_y < 32 {
            return vec![];
        }
        let mut bits = Vec::new();
        for by in 0..blocks_y {
            for bx in 0..blocks_x {
                let mut block = [0.0f64; 16];
                for row in 0..DWT_BLOCK {
                    for col in 0..DWT_BLOCK {
                        let y = by * DWT_BLOCK + row;
                        let x = bx * DWT_BLOCK + col;
                        if y < height && x < width {
                            block[row * DWT_BLOCK + col] = ll_subband[y * width + x];
                        }
                    }
                }
                reference_2d_dct_ortho(&mut block, DWT_BLOCK);
                for &idx in coeff_indices {
                    if idx < 16 {
                        let coeff = block[idx];
                        let q = (coeff / quant_step).round() as i64;
                        bits.push((q.abs() % 2) as u8);
                    }
                }
            }
        }
        bits
    }

    #[test]
    fn test_apply_2d_dct_4x4_matches_reference() {
        let cases: [[f64; 16]; 4] = [
            [
                1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 11.0, 12.0, 13.0, 14.0, 15.0,
                16.0,
            ],
            [
                255.0, 0.0, 128.5, 64.25, 12.0, 240.0, 33.3, 199.7, 77.7, 11.1, 202.2, 88.8, 0.5,
                254.5, 100.0, 50.0,
            ],
            [
                -100.0, 50.0, -25.0, 12.5, 6.25, -3.125, 1.5, -0.75, 42.0, -42.0, 17.0, -17.0, 9.0,
                -9.0, 3.0, -3.0,
            ],
            [128.0; 16],
        ];

        for input in cases {
            let mut fast = input;
            let mut expected = input;
            apply_2d_dct_4x4(&mut fast);
            reference_2d_dct_ortho(&mut expected, 4);

            for i in 0..16 {
                let diff = (fast[i] - expected[i]).abs();
                assert!(
                    diff < 1e-12,
                    "mismatch at index {}: fast={}, expected={}, diff={}",
                    i,
                    fast[i],
                    expected[i],
                    diff
                );
            }
        }
    }

    #[test]
    fn test_estimate_noise_level_constant_small_and_mixed() {
        // Constant input
        let constant = vec![128.0; 64 * 64];
        assert_eq!(estimate_noise_level(&constant, 64, 64), 0.0);

        // Small inputs (< 3 in either dimension)
        assert_eq!(estimate_noise_level(&[1.0, 2.0, 3.0, 4.0], 2, 2), 0.0);
        assert_eq!(estimate_noise_level(&[1.0; 20], 2, 10), 0.0);
        assert_eq!(estimate_noise_level(&[1.0; 20], 10, 2), 0.0);

        // Mixed deterministic inputs (both odd and even interior counts)
        for &(w, h) in &[(3, 3), (4, 4), (17, 19), (64, 64)] {
            let mut channel = Vec::with_capacity(w * h);
            for y in 0..h {
                for x in 0..w {
                    let val = ((x * 37 + y * 17) ^ (x * 13)) % 256;
                    channel.push(val as f64);
                }
            }
            let actual = estimate_noise_level(&channel, w, h);
            let expected = reference_estimate_noise_level(&channel, w, h);
            assert!(
                (actual - expected).abs() < 1e-12,
                "noise mismatch for {}x{}: actual={}, expected={}",
                w,
                h,
                actual,
                expected
            );
        }

        // Non-finite values must not panic
        let mut with_nan = vec![10.0; 5 * 5];
        with_nan[12] = f64::NAN;
        let _ = estimate_noise_level(&with_nan, 5, 5);
    }

    #[test]
    fn test_extract_dct_coeffs_guards_small_and_out_of_bounds_indices() {
        // 16x16 => 4*4 = 16 blocks (< 32) => empty
        let small = vec![10.0; 16 * 16];
        assert!(extract_dct_coeffs(&small, 16, 16, &[1, 2, 10, 11]).is_empty());

        // 32x16 => 8*4 = 32 blocks (>= 32), out-of-bounds indices ignored
        let ok = vec![10.0; 32 * 16];
        let coeffs = extract_dct_coeffs(&ok, 32, 16, &[1, 16, 2, 99]);
        assert_eq!(coeffs.len(), 32 * 2);
    }

    #[test]
    fn test_best_cross_channel_agreement_matches_reference_across_all_q_steps() {
        let width = 64;
        let height = 64;
        let embed_indices = &[1, 2, 10, 11];
        let quant_steps = &[36.0, 25.0, 30.0, 40.0, 50.0];

        let mut channels = Vec::with_capacity(3);
        for c in 0..3usize {
            let mut subband = Vec::with_capacity(width * height);
            for y in 0..height {
                for x in 0..width {
                    let base = ((x * 29 + y * 19 + c * 11) % 256) as f64;
                    let wave = ((x as f64 * 0.3) + (y as f64 * 0.2)).sin() * 40.0;
                    subband.push(base + wave);
                }
            }
            channels.push(subband);
        }

        // Reference per-step computation
        let mut expected_best_agreement = 0.0f64;
        let mut expected_best_q = 0.0f64;
        for &q_step in quant_steps {
            let channel_bits: Vec<Vec<u8>> = channels
                .iter()
                .map(|sb| reference_extract_bits(sb, width, height, q_step, embed_indices))
                .collect();
            let min_len = channel_bits.iter().map(|b| b.len()).min().unwrap_or(0);
            let mut total_agree = 0usize;
            let mut total_compared = 0usize;
            for i in 0..3 {
                for j in (i + 1)..3 {
                    for (bi, bj) in channel_bits[i]
                        .iter()
                        .zip(channel_bits[j].iter())
                        .take(min_len)
                    {
                        if bi == bj {
                            total_agree += 1;
                        }
                        total_compared += 1;
                    }
                }
            }
            let agreement = total_agree as f64 / total_compared as f64;
            if agreement > expected_best_agreement {
                expected_best_agreement = agreement;
                expected_best_q = q_step;
            }
        }

        // Hoisted computation
        let channel_coeffs: Vec<Vec<f64>> = channels
            .iter()
            .map(|sb| extract_dct_coeffs(sb, width, height, embed_indices))
            .collect();
        let (actual_best_agreement, actual_best_q) =
            best_cross_channel_agreement(&channel_coeffs, quant_steps);

        assert_eq!(actual_best_agreement, expected_best_agreement);
        assert_eq!(actual_best_q, expected_best_q);
    }

    fn extract_bits(
        ll_subband: &[f64],
        width: usize,
        height: usize,
        quant_step: f64,
        coeff_indices: &[usize],
    ) -> Vec<u8> {
        extract_dct_coeffs(ll_subband, width, height, coeff_indices)
            .into_iter()
            .map(|coeff| quantize_bit(coeff, quant_step))
            .collect()
    }

    fn rgba_uniform(width: usize, height: usize, value: u8) -> Vec<u8> {
        let mut out = Vec::with_capacity(width * height * 4);
        for _ in 0..width * height {
            out.extend_from_slice(&[value, value, value, 255]);
        }
        out
    }

    #[allow(clippy::too_many_arguments)]
    fn gray_with_text_overlay(
        width: u32,
        height: u32,
        bg_lum: u8,
        text_lum: u8,
        text_x: u32,
        text_y: u32,
        text_w: u32,
        text_h: u32,
    ) -> Vec<u8> {
        let mut gray = vec![bg_lum; (width * height) as usize];
        for y in text_y..text_y + text_h {
            if y >= height {
                break;
            }
            let mut x = text_x + 2;
            while x + 5 < text_x + text_w && x + 5 < width {
                for dx in 0..4 {
                    gray[(y * width + x + dx) as usize] = text_lum;
                }
                x += 7;
            }
        }
        gray
    }

    #[test]
    fn test_haar_dwt_2d_identity() {
        let data = vec![100.0; 16];
        let result = haar_dwt_2d(&data, 4, 4);
        for v in &result.lh {
            assert!(v.abs() < 1e-10);
        }
        for v in &result.hl {
            assert!(v.abs() < 1e-10);
        }
        for v in &result.hh {
            assert!(v.abs() < 1e-10);
        }
        assert!(result.ll[0] > 0.0);
    }

    #[test]
    fn test_haar_dwt_2d_edge() {
        let mut data = vec![0.0; 64];
        for y in 0..8 {
            for x in (1..8).step_by(2) {
                data[y * 8 + x] = 200.0;
            }
        }
        let result = haar_dwt_2d(&data, 8, 8);
        let hl_energy: f64 = result.hl.iter().map(|v| v * v).sum();
        assert!(hl_energy > 0.0);
    }

    #[test]
    fn test_dct_ortho_energy_preservation() {
        let mut block = [
            1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 11.0, 12.0, 13.0, 14.0, 15.0, 16.0,
        ];
        let energy_before: f64 = block.iter().map(|x| x * x).sum();
        apply_2d_dct_4x4(&mut block);
        let energy_after: f64 = block.iter().map(|x| x * x).sum();
        assert!(
            (energy_before - energy_after).abs() < 0.1,
            "before={:.1}, after={:.1}",
            energy_before,
            energy_after
        );
    }

    #[test]
    fn test_noise_level_constant() {
        let data = vec![128.0; 100 * 100];
        let noise = estimate_noise_level(&data, 100, 100);
        assert!(noise < 0.1, "got {}", noise);
    }

    #[test]
    fn test_extract_bits_deterministic() {
        let data = vec![42.0; 128 * 128];
        let bits1 = extract_bits(&data, 128, 128, 36.0, &[1, 2]);
        let bits2 = extract_bits(&data, 128, 128, 36.0, &[1, 2]);
        assert_eq!(bits1, bits2);
        assert!(!bits1.is_empty());
    }

    #[test]
    fn test_mean_computation() {
        let data = vec![100u8; 100];
        let mean = compute_mean(&data);
        assert!((mean - 100.0).abs() < 0.01);
    }

    #[test]
    fn raw_rgba_watermark_skips_tiny_frames() {
        let pixels = rgba_uniform(32, 32, 128);
        assert!(detect_invisible_rgba(&pixels, 32, 32).is_none());
        // Short buffer is also safely skipped
        assert!(detect_invisible_rgba(&pixels[..16], 64, 64).is_none());
    }

    #[test]
    fn raw_rgba_visible_watermark_does_not_flag_uniform_frame() {
        let gray = vec![128u8; 800 * 600];
        let hits = detect_visible_gray(&gray, 800, 600);
        assert!(hits.is_empty());
        // Short buffer and small dimensions are safely skipped
        assert!(detect_visible_gray(&gray[..100], 800, 600).is_empty());
        assert!(detect_visible_gray(&vec![128u8; 100 * 100], 100, 100).is_empty());
    }

    #[test]
    fn visible_watermark_detects_synthetic_corner_text() {
        let top_left = gray_with_text_overlay(800, 600, 100, 220, 10, 10, 100, 30);
        let hits = detect_visible_gray(&top_left, 800, 600);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].corner, Corner::TopLeft);
        assert_eq!(hits[0].confidence, WatermarkConfidence::Medium);
        assert!(hits[0].is_known_ai_badge);

        let bottom_right = gray_with_text_overlay(800, 600, 80, 230, 690, 565, 100, 25);
        let hits = detect_visible_gray(&bottom_right, 800, 600);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].corner, Corner::BottomRight);
        assert_eq!(hits[0].confidence, WatermarkConfidence::Medium);
        assert!(hits[0].is_known_ai_badge);
    }

    fn rgba_pattern(width: usize, height: usize) -> Vec<u8> {
        let mut out = Vec::with_capacity(width * height * 4);
        for y in 0..height {
            for x in 0..width {
                let r = ((x.wrapping_mul(37) ^ y.wrapping_mul(17)) + (x / 4)) as u8;
                let g = ((x.wrapping_mul(13) + y.wrapping_mul(29)) ^ (y / 3)) as u8;
                let b = ((x.wrapping_mul(7) ^ y.wrapping_mul(43)) + ((x + y) / 8)) as u8;
                out.extend_from_slice(&[r, g, b, 255]);
            }
        }
        out
    }

    fn rgba_synthetic_watermark(width: usize, height: usize) -> Vec<u8> {
        let mut out = Vec::with_capacity(width * height * 4);
        for y in 0..height {
            for x in 0..width {
                let block_val = if ((x / 8) + (y / 8)) % 2 == 0 {
                    180u8
                } else {
                    80u8
                };
                // Asymmetric high-frequency perturbation across channels
                let r = block_val.saturating_add(if (x + y) % 2 == 0 { 18 } else { 0 });
                let g = block_val.saturating_add(if (x ^ y) % 3 == 0 { 4 } else { 0 });
                let b = block_val;
                out.extend_from_slice(&[r, g, b, 255]);
            }
        }
        out
    }

    fn reference_analyze_invisible_rgba(
        rgba: &[u8],
        width: u32,
        height: u32,
    ) -> Option<InvisibleWatermarkReport> {
        let w = width as usize;
        let h = height as usize;
        let required_bytes = w.checked_mul(h)?.checked_mul(4)?;
        if rgba.len() < required_bytes || w < INVISIBLE_MIN_DIM || h < INVISIBLE_MIN_DIM {
            return None;
        }
        let cw = w - (w % 2);
        let ch = h - (h % 2);
        if cw < DWT_BLOCK * 4 || ch < DWT_BLOCK * 4 {
            return None;
        }

        let channels = extract_rgb_channels(rgba, w, h);
        let channel_pixels: Vec<Vec<f64>> = channels
            .iter()
            .map(|channel| {
                channel
                    .iter()
                    .take(ch * w)
                    .enumerate()
                    .filter_map(|(i, &v)| if i % w < cw { Some(v) } else { None })
                    .collect()
            })
            .collect();
        let channel_subbands: Vec<DwtSubbands> = channel_pixels
            .iter()
            .map(|px| haar_dwt_2d(px, cw, ch))
            .collect();
        let sub_w = cw / 2;
        let sub_h = ch / 2;

        let mut indicators: Vec<&'static str> = Vec::new();
        let mut details = Vec::new();
        let mut has_exceptionally_strong = false;

        let channel_noises = [
            estimate_noise_level(&channels[0], w, h),
            estimate_noise_level(&channels[1], w, h),
            estimate_noise_level(&channels[2], w, h),
        ];
        let mean_noise = channel_noises.iter().sum::<f64>() / 3.0;
        let mut debug_channel_noises = None;
        if mean_noise > 0.01 {
            let max_noise = channel_noises.iter().cloned().fold(f64::MIN, f64::max);
            let min_noise = channel_noises.iter().cloned().fold(f64::MAX, f64::min);
            let asymmetry = (max_noise - min_noise) / mean_noise;
            debug_channel_noises = Some((channel_noises, asymmetry));
            details.push(("noise_asymmetry".to_string(), format!("{:.3}", asymmetry)));
            if asymmetry > NOISE_ASYMMETRY_THRESHOLD {
                indicators.push("channel noise asymmetry");
                if asymmetry > STRONG_NOISE_ASYMMETRY {
                    has_exceptionally_strong = true;
                }
            }
        }

        let all_quant_steps: Vec<f64> = std::iter::once(QUANT_STEP)
            .chain(ALT_QUANT_STEPS.iter().copied())
            .collect();
        let channel_coeffs: Vec<Vec<f64>> = channel_subbands
            .iter()
            .map(|sb| extract_dct_coeffs(&sb.ll, sub_w, sub_h, EMBED_INDICES))
            .collect();
        let (best_agreement, best_q) =
            best_cross_channel_agreement(&channel_coeffs, &all_quant_steps);
        details.push((
            "cross_channel_agreement".to_string(),
            format!("{:.3}", best_agreement),
        ));
        if best_agreement > BIT_AGREEMENT_THRESHOLD {
            indicators.push("cross-channel bit consistency");
            details.push(("best_quant_step".to_string(), format!("{:.0}", best_q)));
            if best_agreement > STRONG_BIT_AGREEMENT {
                has_exceptionally_strong = true;
            }
        }

        let mut energy_ratios = Vec::new();
        let mut debug_energy_ratios = Vec::new();
        for (ch_idx, sb) in channel_subbands.iter().enumerate() {
            let ll_energy: f64 = sb.ll.iter().map(|v| v * v).sum::<f64>();
            let detail_energy: f64 = sb.lh.iter().map(|v| v * v).sum::<f64>()
                + sb.hl.iter().map(|v| v * v).sum::<f64>()
                + sb.hh.iter().map(|v| v * v).sum::<f64>();
            if ll_energy > 0.0 {
                let ratio = detail_energy / ll_energy;
                energy_ratios.push(ratio);
                debug_energy_ratios.push((["R", "G", "B"][ch_idx], ratio));
            }
        }
        let mut debug_ratio_spread = None;
        if energy_ratios.len() >= 2 {
            let max_ratio = energy_ratios.iter().cloned().fold(f64::MIN, f64::max);
            let min_ratio = energy_ratios.iter().cloned().fold(f64::MAX, f64::min);
            let mean_ratio = energy_ratios.iter().sum::<f64>() / energy_ratios.len() as f64;
            if mean_ratio > 0.0 {
                let ratio_spread = (max_ratio - min_ratio) / mean_ratio;
                debug_ratio_spread = Some(ratio_spread);
                details.push((
                    "energy_ratio_spread".to_string(),
                    format!("{:.4}", ratio_spread),
                ));
                if ratio_spread > ENERGY_RATIO_SPREAD_THRESHOLD {
                    indicators.push("asymmetric DWT energy distribution");
                    if ratio_spread > STRONG_ENERGY_SPREAD {
                        has_exceptionally_strong = true;
                    }
                }
            }
        }

        let hit = if indicators.len() >= INVISIBLE_MIN_INDICATORS {
            let strong =
                indicators.len() >= 3 || (indicators.len() >= 2 && has_exceptionally_strong);
            let confidence = if strong {
                WatermarkConfidence::Medium
            } else {
                WatermarkConfidence::Low
            };
            Some(InvisibleWatermarkHit {
                confidence,
                strong,
                indicators,
                details,
            })
        } else {
            None
        };

        Some(InvisibleWatermarkReport {
            hit,
            debug: InvisibleWatermarkDebug {
                channel_noises: debug_channel_noises,
                best_agreement,
                best_q,
                energy_ratios: debug_energy_ratios,
                ratio_spread: debug_ratio_spread,
            },
        })
    }

    #[test]
    fn test_fused_haar_dwt_matches_reference() {
        let cases: Vec<(&str, usize, usize, Vec<u8>)> = vec![
            ("even_128x128", 128, 128, rgba_pattern(128, 128)),
            ("odd_127x129", 127, 129, rgba_pattern(127, 129)),
            ("constant_128x128", 128, 128, rgba_uniform(128, 128, 128)),
            ("constant_zero", 64, 64, rgba_uniform(64, 64, 0)),
            (
                "synthetic_watermark_128x128",
                128,
                128,
                rgba_synthetic_watermark(128, 128),
            ),
            (
                "synthetic_watermark_127x129",
                127,
                129,
                rgba_synthetic_watermark(127, 129),
            ),
        ];

        for (name, w, h, rgba) in cases {
            let cw = w - (w % 2);
            let ch = h - (h % 2);
            let sub_w = cw / 2;
            let sub_h = ch / 2;
            let channels = extract_rgb_channels(&rgba, w, h);

            let mut ll_buf = vec![0.0f64; sub_w * sub_h];
            for (c, channel) in channels.iter().enumerate() {
                let cropped: Vec<f64> = channel
                    .iter()
                    .take(ch * w)
                    .enumerate()
                    .filter_map(|(i, &v)| if i % w < cw { Some(v) } else { None })
                    .collect();
                let expected = haar_dwt_2d(&cropped, cw, ch);
                let expected_ll_energy: f64 = expected.ll.iter().map(|v| v * v).sum();
                let expected_detail_energy: f64 = expected.lh.iter().map(|v| v * v).sum::<f64>()
                    + expected.hl.iter().map(|v| v * v).sum::<f64>()
                    + expected.hh.iter().map(|v| v * v).sum::<f64>();

                let (actual_ll_energy, actual_detail_energy) = match c {
                    0 => haar_dwt_channel_rgba::<0>(&rgba, w, sub_w, sub_h, &mut ll_buf),
                    1 => haar_dwt_channel_rgba::<1>(&rgba, w, sub_w, sub_h, &mut ll_buf),
                    _ => haar_dwt_channel_rgba::<2>(&rgba, w, sub_w, sub_h, &mut ll_buf),
                };

                for (idx, (&a, &e)) in ll_buf.iter().zip(expected.ll.iter()).enumerate() {
                    assert!(
                        (a - e).abs() < 1e-12,
                        "{name} ch={c} ll[{idx}] mismatch: actual={a}, expected={e}"
                    );
                }

                let ll_rel = if expected_ll_energy > 0.0 {
                    (actual_ll_energy - expected_ll_energy).abs() / expected_ll_energy
                } else {
                    (actual_ll_energy - expected_ll_energy).abs()
                };
                let detail_rel = if expected_detail_energy > 0.0 {
                    (actual_detail_energy - expected_detail_energy).abs() / expected_detail_energy
                } else {
                    (actual_detail_energy - expected_detail_energy).abs()
                };
                assert!(
                    ll_rel < 1e-12,
                    "{name} ch={c} ll_energy mismatch: actual={actual_ll_energy}, expected={expected_ll_energy}"
                );
                assert!(
                    detail_rel < 1e-12,
                    "{name} ch={c} detail_energy mismatch: actual={actual_detail_energy}, expected={expected_detail_energy}"
                );
            }
        }
    }

    #[test]
    fn test_estimate_noise_levels_rgba_matches_reference() {
        // Small / short-buffer guards
        assert_eq!(estimate_noise_levels_rgba(&[0u8; 16], 2, 2), [0.0; 3]);
        assert_eq!(estimate_noise_levels_rgba(&[0u8; 80], 2, 10), [0.0; 3]);
        assert_eq!(estimate_noise_levels_rgba(&[0u8; 16], 10, 10), [0.0; 3]);

        let cases: Vec<(&str, usize, usize, Vec<u8>)> = vec![
            ("tiny_3x3", 3, 3, rgba_pattern(3, 3)),
            ("even_128x128", 128, 128, rgba_pattern(128, 128)),
            ("odd_127x129", 127, 129, rgba_pattern(127, 129)),
            ("constant_128x128", 128, 128, rgba_uniform(128, 128, 128)),
            (
                "synthetic_watermark_128x128",
                128,
                128,
                rgba_synthetic_watermark(128, 128),
            ),
            (
                "synthetic_watermark_127x129",
                127,
                129,
                rgba_synthetic_watermark(127, 129),
            ),
        ];

        for (name, w, h, rgba) in cases {
            let channels = extract_rgb_channels(&rgba, w, h);
            let actual = estimate_noise_levels_rgba(&rgba, w, h);
            for c in 0..3 {
                let expected = estimate_noise_level(&channels[c], w, h);
                assert!(
                    (actual[c] - expected).abs() < 1e-12,
                    "{name} ch={c} noise mismatch: actual={}, expected={}",
                    actual[c],
                    expected
                );
            }
        }
    }

    #[test]
    fn test_analyze_invisible_rgba_matches_reference_pipeline() {
        let cases: Vec<(&str, u32, u32, Vec<u8>)> = vec![
            ("even_128x128", 128, 128, rgba_pattern(128, 128)),
            ("odd_127x129", 127, 129, rgba_pattern(127, 129)),
            ("constant_128x128", 128, 128, rgba_uniform(128, 128, 128)),
            ("constant_zero", 64, 64, rgba_uniform(64, 64, 0)),
            (
                "synthetic_watermark_128x128",
                128,
                128,
                rgba_synthetic_watermark(128, 128),
            ),
            (
                "synthetic_watermark_127x129",
                127,
                129,
                rgba_synthetic_watermark(127, 129),
            ),
        ];

        for (name, w, h, rgba) in cases {
            let actual = analyze_invisible_rgba(&rgba, w, h).expect("expected Some report");
            let expected =
                reference_analyze_invisible_rgba(&rgba, w, h).expect("expected Some report");

            assert_eq!(actual.hit, expected.hit, "{name} hit mismatch");
            assert_eq!(
                actual.debug.best_q, expected.debug.best_q,
                "{name} best_q mismatch"
            );
            assert!(
                (actual.debug.best_agreement - expected.debug.best_agreement).abs() < 1e-12,
                "{name} best_agreement mismatch"
            );
            match (actual.debug.channel_noises, expected.debug.channel_noises) {
                (Some((an, aa)), Some((en, ea))) => {
                    for c in 0..3 {
                        assert!(
                            (an[c] - en[c]).abs() < 1e-12,
                            "{name} channel_noises[{c}] mismatch"
                        );
                    }
                    assert!((aa - ea).abs() < 1e-12, "{name} asymmetry mismatch");
                }
                (None, None) => {}
                other => panic!("{name} channel_noises option mismatch: {other:?}"),
            }
            assert_eq!(
                actual.debug.energy_ratios.len(),
                expected.debug.energy_ratios.len(),
                "{name} energy_ratios len mismatch"
            );
            for ((ac, ar), (ec, er)) in actual
                .debug
                .energy_ratios
                .iter()
                .zip(expected.debug.energy_ratios.iter())
            {
                assert_eq!(ac, ec, "{name} energy_ratio channel mismatch");
                assert!(
                    (ar - er).abs() < 1e-12,
                    "{name} energy_ratio {ac} mismatch: actual={ar}, expected={er}"
                );
            }
            match (actual.debug.ratio_spread, expected.debug.ratio_spread) {
                (Some(a), Some(e)) => {
                    assert!(
                        (a - e).abs() < 1e-12,
                        "{name} ratio_spread mismatch: actual={a}, expected={e}"
                    );
                }
                (None, None) => {}
                other => panic!("{name} ratio_spread option mismatch: {other:?}"),
            }
        }
    }
}
