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
}
