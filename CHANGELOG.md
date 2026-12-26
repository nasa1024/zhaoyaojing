# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Detection changes marked (upstream) are ported from
[MatrixA/aicheck@407b055](https://github.com/MatrixA/aicheck/commit/407b055f69c688fbbfc71f8834e24fd0fa55b8b4).

### Added

- Model attribution from C2PA `c2pa.created` actions: Volcengine `parameters.model_name` (Seedream / Seedance backend IDs), OpenAI `softwareAgent.version` (`gpt-image-*`), BFL series, Luma and Ideogram backend versions, Kling vendor. Cross-checks `c2pa.ai-disclosure` and `com.ideogram.generation` in the same manifest. (upstream)
- `Signal` fields `model`, `scope`, `evidence_field`, `raw_value`, `evidence`; `FileReport` fields `attribution` and `evidence_level`; JSON summary counts `declared` / `heuristic_only`. (upstream)
- C2PA validation summary per signal (`invalid` / `valid_untrusted` / `valid` / `trusted`), shown next to the model in human output; ingredient manifests are marked and do not set the file's attribution scope. (upstream)
- TC260 AIGC labels in XMP (`http://www.tc260.org.cn/ns/AIGC/1.0/`, e.g. Qwen Image PNGs). (upstream)
- Shared AIGC label parser for EXIF, MP4 and XMP; producer mappings for MiniMax, Vidu and Kling; the shared Alibaba code maps to `wan` for videos and `qwen/wan` for images. (upstream)
- All of the above in the browser engine. The website shows the declared origin, its model and signature check in 9 languages, labels heuristic-only results, and adds both to receipts, copied reports and batch CSV / JSON exports.

### Changed

- A file whose only C2PA failure is an expired signing certificate is reported as `expired` and keeps its declared model. Upstream reports it as `invalid` and drops the model.
- Website: the evidence level of signed files reads "Valid digital signature" instead of "Verified origin", since the browser engine cannot confirm the signer.
- Website: a file whose only C2PA failure is an expired signing certificate is shown as "Signing certificate has expired" instead of a failed verification, also in the receipt. It stays in evidence state D, and changed files are still reported as failed.
- Website: when only a clue such as the file name mentions a SynthID partner, the SynthID section says so instead of "origin signals point to a SynthID partner".
- The CLI and the browser engine share the C2PA, AIGC and attribution code (`src/c2pa_core.rs`, `src/aigc_core.rs`, `src/attribution_core.rs`).
- The browser engine reads AI signals from the parsed C2PA manifest instead of searching the file's bytes for tool names. A byte search inside the C2PA container remains as a low-weight fallback for manifests that cannot be parsed.
- `repository` in `Cargo.toml`, the contributing guide and the security policy point to this repository.

### Fixed

- C2PA manifests are read by sniffed content type instead of file extension: Seedream JPEGs saved as `.png` were reported as "no signals". (upstream)
- SEI markers are confirmed inside H.264/H.265 SEI NAL units; raw byte matches are downgraded to a low-confidence heuristic. (upstream)
- Heuristic-only results (pixel watermark statistics, corner badges, TTS audio profile, filenames) are labelled as such and never produce a vendor attribution. (upstream)
- Browser: a signed non-AI video could be reported as AI when its media data happened to contain a short tool name such as `wan` or `veo`.
- Browser: file names are matched on whole words, so `taiwan-trip.jpg` no longer matches `wan`.
- Website: the status no longer stays on "Initializing…" when the language script loads after the detector.
- Website: the "no camera fields" hint is no longer treated as a camera record that conflicts with an AI tool.
- Website: the home page no longer scrolls sideways on narrow phones in French and German, or on phones and tablets in Japanese.
- EXIF text fields are decoded directly, so AIGC labels in `ImageDescription` and non-ASCII tool names are recognized.

## [0.2.0] - 2026-03-13

### Added

- 10 new AI tool recognitions: Grok, Gemini, Jimeng (即梦), Luma, Hailuo (海螺), Pixverse, Genmo, Haiper, Hume, Fish Audio (51 → 61 tools)
- Video frame watermark analysis: extracts keyframes via `ffmpeg` and runs DWT-DCT analysis on video content
- Creation software detection: displays non-AI tools (FFmpeg, Remotion, Premiere, etc.) as informational metadata
- 9 new MP4 SEI watermark markers: Sora, Runway, Pika, Luma, Hailuo, Pixverse, Vidu, Genmo, Haiper
- Metadata stripping hint when no signals are detected (all 7 languages)

### Fixed

- Udio pattern matching: `udio.com` → `udio` for broader text matching

## [0.1.0] - 2025-06-01

### Added

- CLI commands: `aic check [PATHS]` and `aic info <FILE>`
- C2PA manifest detection and validation
- XMP/IPTC metadata analysis for AI provenance signals
- EXIF heuristic analysis
- PNG text chunk inspection
- MP4 container metadata parsing
- ID3 audio tag detection
- WAV container metadata analysis
- Filename pattern matching for known AI tools
- Audio spectral analysis for synthetic content
- Invisible watermark detection (DWT-DCT)
- Confidence tiers: HIGH, MEDIUM, LOW
- Support for image formats: JPEG, PNG, WebP, AVIF, HEIF, TIFF, GIF, BMP
- Support for video formats: MP4, MOV, AVI, WebM
- Support for audio formats: MP3, M4A, WAV
- Support for document formats: PDF
- JSON output mode (`--json`)
- Quiet mode (`--quiet`)
- Deep analysis mode (`--deep`)
- Internationalization support for 7 languages (en, de, es, hi, ja, ko, zh-CN)
- Rustdoc documentation with GitHub Pages deployment
