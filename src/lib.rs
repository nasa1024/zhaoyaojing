//! # AICheck
//!
//! Detect AI-generated content via provenance signals — offline, with no API keys.
//!
//! AICheck analyzes images, videos, audio, and documents for signs of AI generation
//! by inspecting multiple metadata sources:
//!
//! - **C2PA manifests** — cryptographically signed provenance (highest confidence)
//! - **XMP / IPTC metadata** — embedded creator tool references
//! - **EXIF data** — camera and software fields
//! - **Container metadata** — MP4 iTunes atoms, ID3 tags, WAV RIFF chunks
//! - **Invisible watermarks** — DWT-DCT pixel-level analysis
//! - **Spectral analysis** — FFT-based frequency patterns in audio
//! - **Filename patterns** — known AI tool naming conventions
//!
//! ## Quick start
//!
//! ```rust,ignore
//! use std::path::Path;
//! use aicheck::detector;
//!
//! let report = detector::run_all_detectors(Path::new("image.png"), false);
//! println!("AI generated: {}", report.ai_generated);
//! for signal in &report.signals {
//!     println!("  [{:?}] {} (confidence: {:?})", signal.source, signal.description, signal.confidence);
//! }
//! ```

mod aigc_core;
mod attribution_core;
mod audio_spectral_core;
mod c2pa_core;
#[cfg(not(target_arch = "wasm32"))]
pub mod detector;
mod filename_core;
#[cfg(not(target_arch = "wasm32"))]
pub mod i18n;
mod id3_metadata_core;
pub mod known_tools;
mod metadata_core;
mod mp4_metadata_core;
mod png_text_core;
#[cfg(not(target_arch = "wasm32"))]
pub mod scanner;
#[cfg(test)]
pub(crate) mod test_fixtures;
mod watermark_core;
mod wav_metadata_core;
#[cfg(target_arch = "wasm32")]
pub mod web;
mod web_c2pa;
pub mod web_c2pa_verify;

#[cfg(not(target_arch = "wasm32"))]
rust_i18n::i18n!("locales", fallback = "en");
