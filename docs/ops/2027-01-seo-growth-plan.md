# AICheck365 SEO & Growth Implementation Plan (January 2027)

- **Site:** `https://www.aicheck365.com` (`sc-domain:aicheck365.com`)
- **Stack:** Astro 5 static site (`web/`) + Cloudflare Worker (`web/worker.js`, `wrangler.toml`) + Rust/WebAssembly detection engine (`src/web.rs` -> `web/public/pkg/aicheck_bg.wasm`)
- **License:** GNU AGPL-3.0 (`LICENSE`, fork of `MatrixA/aicheck`)
- **Created:** 2027-01-01
- **Status:** Plan ready for phased execution

---

## Executive Summary & Key Codebase Findings

Investigation of the repository, git history, Astro templates, Cloudflare Worker, Rust/WASM detector, and Playwright/SEO QA suites surfaced six critical facts that shape this plan:

1. **No commits landed on `main` between 2026-12-10 (`1c3796e`) and 2026-12-22 (`568005a`).** The December traffic drop (12-15 on `/ja/ai-illust-checker/`, 12-19+ site-wide) was **not** caused by a mid-December commit. However, `1c3796e` (2026-12-10 23:06 +0800) directly introduced `/ja/ai-image-checker/` (causing JA keyword cannibalization until `1754ac8` on 2026-12-30) **and** pruned 70 localized platform shells (50 `noindex, follow` + 20 301-redirected) while leaving internal links to `noindex` platform pages intact on homepages (`PlatformFingerprint.astro`) and platform hubs (`LocalizedContentPage.astro`).
2. **Homepages `/zh-TW/`, `/ja/`, `/en/` are technically indexable, but leak crawl equity into `noindex` pages and carry untranslated English data blocks.** Canonical, robots, reciprocal 9-locale `hreflang` (`x-default -> /en/`), and `sitemap-0.xml` are all valid. However, `PlatformFingerprint.astro` links to **8/10 `noindex` pages on `/zh-TW/`** and **4/10 `noindex` pages on `/ja/`**, and `SampleExperience.astro` / `LatestExperiments.astro` render English-only strings from `samples.json` / `experiments.json` on all non-English homepages.
3. **Video frame analysis IS real in code — but it is watermark-only fallback, not a neural pixel classifier.** `web/src/scripts/detect.js` runs `analyzeVideoFrames()` **only** when container/C2PA/XMP/filename detection finds 0 signals (`shouldAnalyzeVideoFrames`). It extracts 3 frames (25%, 50%, 75% duration) at `320×180` RGBA via native `<video>` + `<canvas>` first, falling back to `@ffmpeg/ffmpeg` (`ffmpeg.wasm`), and runs `analyzeVideoFrameRgba()` (`src/web.rs` -> `src/watermark_core.rs`) for **visible corner watermarks** and **invisible DWT-DCT watermarks**. Copy must accurately distinguish this from both metadata-only tools and neural classifiers (Hive, isthisvideoreal, FauxLens).
4. **Title-length normalization pitfall in `Base.astro` and `seo-qa.mjs`.** Both `web/src/layouts/Base.astro` (`normalizeMetaTitle`) and `web/scripts/seo-qa.mjs` strip ` | AICheck365` from any `<title>` longer than 70 characters. The requested `/en/ai-video-detector/` title is 78 chars (normalizes to 65 chars without the brand suffix); the requested `/en/platforms/comfyui/` title is 62 chars (emitted verbatim).
5. **`/blog/what-is-c2pa/` (zh-CN) and `/zh-TW/blog/what-is-c2pa/` have valid, reciprocal canonical/hreflang tags.** Zero clicks on zh-CN (233 impr) vs 2.5% CTR on zh-TW (396 impr) is driven by zh-CN's academic title/description (no "免费在线验证工具" hook) and missing C2PA validator CTAs (the zh-CN article body never links to `/tools/c2pa-validator/` or `/tools/c2pa-viewer/`).
6. **Existing export infrastructure is rich and should be extended, not duplicated.** Single-report receipt exports (Text, Citation, JSON, Canvas PNG, Print/PDF) already live in `web/public/scripts/receipt.js`, and batch CSV/JSON exports live in `web/src/scripts/batch-export.js`. History (`web/src/scripts/history.js`) simply needs history-level CSV/JSON export, per-row PNG/JSON/share-link actions, and a local URL-fragment `#receipt=...` share mechanism.

---

## Item 1: Traffic Drop Diagnosis Support (Code Side) + Diagnosis Doc

### Current State Found

- **GSC & live fetch facts (2026-12 to 2027-01-01):**
  - Site clicks fell `742 -> 599` (28d vs prior 28d); daily clicks dropped from `30 / 24 / 29 / 22` (12-15..12-18) to `12` on 12-19 and mostly `10–23` afterward; impressions dropped from `~400–650/day` to `~215–320/day` after 12-24.
  - Country drop is broad-based across all top markets: before 12-19 `twn 112, jpn 94, kor 83, deu 56, usa 29`; after (12 days) `twn 46, kor 26, jpn 23, deu 19, usa 4`.
  - Brand query `"aicheck365"` impressions fell (`8/14 -> 2/4`) while average position **improved**.
  - `/ja/ai-illust-checker/` collapsed earlier: `~30–86` impr/day until 12-14 -> `4–16`/day from 12-15, position `~8 -> 10–24`. Commit `1754ac8` (2026-12-30) resolved JA keyword cannibalization; **do NOT retitle `/ja/ai-illust-checker/` now**.
  - Live fetches on 2027-01-01 and GSC URL inspection confirm `/zh-TW/`, `/ja/`, `/en/`, and `/ja/ai-illust-checker/` return HTTP 200, `index, follow`, self-canonical, full 9-locale reciprocal `hreflang` (`x-default -> /en/`), are listed in `sitemap-0.xml` (226 URLs), are `Submitted and indexed`, Google canonical = user canonical, last crawl 2026-12-30.
  - Cloudflare bot challenge returns `403 "Just a moment"` to non-browser fetches from some networks.
- **Git history & deploy workflow findings:**
  - `git log` confirms **zero commits on `main` between `1c3796e` (2026-12-10 23:06 +0800) and `568005a` (2026-12-22 11:28 +0800)**.
  - Commit `1c3796e` (*"seo(web): prune 70 platform shells, align ToolBase, minify public assets, add metadata viewer and JA image checker"*) made two high-impact SEO changes 5–9 days before the drops:
    1. Added `web/src/pages/ja/ai-image-checker.astro` (`AI画像判定ツール`) with overlapping Stable Diffusion / ComfyUI / NovelAI / illustration copy and linked it from `web/src/pages/index.astro` (`/ja/`) ahead of `/ja/ai-illust-checker/` — directly explaining the 12-15 collapse on `/ja/ai-illust-checker/` (addressed 2026-12-30 in `1754ac8`).
    2. Added `web/src/data/platform-indexing.js`, marking **50 localized platform pages `noindex, follow`** (and stripping them from `sitemap-0.xml` and `hreflang`), plus **301-redirecting 20 platform shell URLs** in `web/worker.js` via `resolveMovedPath()`.
  - `.github/workflows/deploy-web.yml` was only introduced on **2026-12-28** (`16f72bd`) and guarded on secrets on **2026-12-31** (`269e65a`). Deploys prior to 12-28 happened manually or via Cloudflare Git integration; if `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` are unset in the GitHub `production` environment, pushes to `main` currently skip Worker deployment with a warning.
- **Real code-side indexability / internal-linking / duplication issues found:**
  1. **`web/src/components/PlatformFingerprint.astro` (lines 10–35):** Hardcodes 10 platform capsules (`dall-e`, `gemini`, `midjourney`, `firefly`, `stable-diffusion`, `comfyui`, `sora`, `kling`, `runway`, `flux`) linked to `${prefix}/platforms/${p.slug}/` without consulting `isNoindexPlatform(lang, slug)` or `isRedirectedPlatform(lang, slug)`.
     - On `/zh-TW/`: **8 of 10** homepage platform links point to `noindex, follow` pages (`dall-e`, `gemini`, `firefly`, `stable-diffusion`, `sora`, `kling`, `runway`, `flux`), and `/zh-TW/platforms/imagen/` (which *is* indexable) is omitted.
     - On `/ja/`: **4 of 10** homepage platform links point to `noindex, follow` pages (`dall-e`, `kling`, `runway`, `flux`).
     - Similar leakage occurs on `/ko/`, `/de/`, `/fr/`, `/es/`, `/pt-BR/`.
  2. **`web/src/components/LocalizedContentPage.astro` (lines 834–843):** `visiblePlatforms` and `relatedPlatforms` only filter `!isRedirectedPlatform(lang, item.slug)` and do **not** filter `!isNoindexPlatform(lang, item.slug)`. As a result, `/zh-TW/platforms/`, `/ja/platforms/`, and other localized hubs still link heavily to `noindex` platform shells.
  3. **`web/src/components/MarketHomePage.astro` (line 239):** Loads `<script type="module" src="/scripts/market-analytics.js"></script>` a second time even though `web/src/layouts/Base.astro` (line 618) already loads it on every page.
  4. **`web/src/components/SampleExperience.astro` & `web/src/components/LatestExperiments.astro`:** Both render English-only prose (`title`, `source`, `knownLimits`, `mainFindings`) from `web/public/data/samples.json` and `web/public/data/experiments.json` on all 9 localized homepages, diluting target-locale language signals on `/zh-TW/`, `/ja/`, `/ko/`, `/de/`.
  5. **Homepage title changes on 12-30 (`1754ac8`):** `/zh-TW/`, `/ja/`, `/ko/`, `/de/` homepages received new CTR-sharpened `<title>` and `<meta description>` on 2026-12-30 (after the drop had already started on 12-19). Monitor rather than churn again.

### Exact Changes

1. **Create `docs/ops/2027-01-traffic-drop-diagnosis.md`** with clearly separated sections:
   - **Verified Facts (GSC + Live Crawl + Git History):** exact metrics, dates, country split, brand query trend, live 200/canonical/hreflang/sitemap verification, commit timeline (`1c3796e` 12-10 -> 12-day gap -> `568005a` 12-22 -> `deploy-web.yml` 12-28 -> `1754ac8` 12-30), and the `PlatformFingerprint.astro` / `LocalizedContentPage.astro` `noindex`-link findings.
   - **Ranked Hypotheses (Clearly Labeled as Hypotheses):**
     - *High confidence (explains `/ja/ai-illust-checker/` 12-15 drop):* JA keyword cannibalization introduced by `1c3796e` (`/ja/ai-image-checker/`); fixed 12-30 in `1754ac8` — hold steady for 14–28 days.
     - *High confidence (explains broad 5-country + brand-impression drop with improved rank):* Year-end holiday seasonality (Dec 19–31) and/or Google Search volatility affecting all markets simultaneously.
     - *Moderate confidence (contributing factor on `/zh-TW/` and `/ja/`):* Site-wide 70-page pruning (`1c3796e`) combined with homepage/hub internal links still pointing to `noindex` platform shells.
     - *Needs owner verification:* Cloudflare Bot Fight Mode / Managed Challenge (`403 "Just a moment"`) intermittently challenging Googlebot, Bingbot, or AI search crawlers; and whether `1754ac8` (12-30) has actually deployed to production if GitHub `production` secrets are missing.
   - **Non-Code Owner Follow-Up Checklist:**
     1. Check **Cloudflare Dashboard -> Security -> Events & Bots**: verify Bot Fight Mode / Super Bot Fight Mode / WAF rules do not challenge verified `Googlebot`, `Bingbot`, `Applebot`, `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `PerplexityBot`; inspect 403 challenge rates Dec 10–31.
     2. Check **GSC -> Settings -> Crawl stats** (Dec 1–31): look for spikes in 403/5xx responses or drop in crawl requests around Dec 10–24.
     3. Check **GSC -> Indexing -> Pages** and **Manual actions / Security issues**: confirm the 50 `noindex` and 20 redirected platform shells are moving cleanly to "Excluded by noindex" / "Page with redirect" without unexpected exclusions on `/zh-TW/`, `/ja/`, `/en/`.
     4. Check **GSC -> Sitemaps**: confirm `https://www.aicheck365.com/sitemap-index.xml` is submitted and last-read after 2026-12-30 (resolving why `/en/ai-video-detector/` inspection showed no referring sitemap despite being in `sitemap-0.xml`).
     5. Check **GitHub Actions -> Deploy Web Worker** (`deploy-web.yml`) and **Cloudflare Workers -> Deployments**: confirm exact production deployment timestamps for `1c3796e` and `1754ac8`, and configure `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` in GitHub `production` environment if still missing.
     6. Do **not** touch `/ja/ai-illust-checker/` title/H1 until at least 2027-01-20; re-measure 14d and 28d post-`1754ac8`.
2. **Fix `noindex` internal link leakage in `web/src/components/PlatformFingerprint.astro`:**
   - Import `isNoindexPlatform`, `isRedirectedPlatform` from `../data/platform-indexing.js`.
   - Resolve `const lang = resolveLang(Astro.url.pathname);`.
   - Include `{ name: 'Google Imagen', slug: 'imagen' }` and `{ name: 'Google Veo', slug: 'veo' }` as eligible candidates, then filter `platforms` to entries where `!isNoindexPlatform(lang, p.slug) && !isRedirectedPlatform(lang, p.slug)` (and `p.slug !== 'veo' || lang === 'en'`).
   - Result: `/zh-TW/` links only to its 3 indexable guides (`ComfyUI`, `Midjourney`, `Google Imagen`); `/ja/` links only to its 6 indexable guides (`Gemini`, `Midjourney`, `Adobe Firefly`, `Stable Diffusion`, `ComfyUI`, `Sora`); `/en/` and `/` keep all indexable guides; zero homepage links point to `noindex` pages.
3. **Fix `noindex` internal link leakage in `web/src/components/LocalizedContentPage.astro`:**
   - Update `visiblePlatforms` (line 837) and `relatedPlatforms` (line 834) to filter `!isRedirectedPlatform(lang, item.slug) && !isNoindexPlatform(lang, item.slug)` so localized `/<lang>/platforms/` hubs and platform pages only link to indexable sibling platform guides (with a fallback link to `/en/platforms/` if a locale has fewer than 3 indexable platforms).
4. **Remove redundant script tag in `web/src/components/MarketHomePage.astro`:**
   - Delete duplicate `<script type="module" src="/scripts/market-analytics.js"></script>` on line 239 (`Base.astro` line 618 already loads it).
5. **Update `web/src/data/sitemap-lastmod.json` & `dateModified` only for routes whose rendered content actually changes.**

### Files to Touch

- `docs/ops/2027-01-traffic-drop-diagnosis.md` *(new)*
- `web/src/components/PlatformFingerprint.astro`
- `web/src/components/LocalizedContentPage.astro`
- `web/src/components/MarketHomePage.astro`
- `web/tests/p0-semrush-optimizations.spec.js` *(add assertion that `/zh-TW/` and `/ja/` homepages contain zero links to `noindex` platform shells)*

### Acceptance Criteria

- `docs/ops/2027-01-traffic-drop-diagnosis.md` exists and explicitly separates verified facts, ranked hypotheses, and owner-only non-code checks.
- Built HTML for `/zh-TW/`, `/ja/`, `/ko/`, `/de/`, `/fr/`, `/es/`, `/pt-BR/` homepages and `/<lang>/platforms/` hubs contains **zero** `<a href>` links pointing to any `isNoindexPlatform` or `isRedirectedPlatform` URL.
- `/zh-TW/`, `/ja/`, `/en/` preserve 200 status, `index, follow`, self-canonical, full 9-locale reciprocal `hreflang`, and inclusion in `sitemap-0.xml`.
- `/ja/ai-illust-checker/` `<title>` and `<h1>` remain completely untouched.
- `npm run build` (including `seo-qa.mjs`) and Playwright tests pass.

### Risks

- Removing `noindex` links from localized `/platforms/` hubs reduces the card count on smaller locales (e.g. `zh-TW` shows 3 cards: `ComfyUI`, `Midjourney`, `Imagen`); keep a localized link to English full platform guides (`/en/platforms/`) or `/<lang>/tools/` so users don't hit a sparse page.
- Avoid rewriting homepage `<title>`/`<meta description>` again right after `1754ac8` (2026-12-30) so GSC A/B attribution stays clean.

---

## Item 2: `/en/ai-video-detector/` — Title, Accurate Frame-Analysis Copy & Internal Linking

### Current State Found

- **File:** `web/src/pages/en/ai-video-detector.astro` (registered in `web/src/data/content/tools.json` as `ai-video-detector-en`).
- **Current title:** `'Free AI Video Detector: Check MP4 & MOV Files Online | AICheck365'` (65 chars).
- **Current hreflang:** `alternatePaths={{ en: '/en/ai-video-detector/', es: '/es/detector-de-videos-ia/' }}` (`x-default -> /en/ai-video-detector/`).
  - **Verified localized equivalent check:** Only `en` (`/en/ai-video-detector/`) and `es` (`/es/detector-de-videos-ia/`) have dedicated AI video detector tool pages. Other locales only have informational guides (`/<lang>/blog/how-to-detect-ai-videos/`) or raw container inspectors (`/<lang>/tools/mp4-metadata-inspector/`). Keeping `en`/`es`/`x-default` hreflang is **correct** and passes `seo-qa.mjs` reciprocity rules — do not point hreflang to non-equivalent pages.
- **Verified code-side video analysis behavior (`web/src/scripts/detect.js:868–1089`, `src/web.rs:387–424`, `src/watermark_core.rs`):**
  1. **Pass 1 — Container & Provenance (`analyzeMedia` in Rust/WASM):** Checks C2PA/JUMBF manifests (BMFF `uuid` box + signature/hash verification), MP4/MOV container atoms (`ftyp`, `udta/meta/ilst`, `©too`, encoder, Chinese AIGC `ProduceID` labels), H.264/H.265 SEI markers, XMP, and filename heuristics.
  2. **Pass 2 — Local Sampled Frame Watermark Fallback (`shouldAnalyzeVideoFrames` -> `analyzeVideoFrames`):** Triggers automatically when Pass 1 finds **0 signals** (`!(report.signals || []).length`).
     - Extracts **3 sampled frames** at `25%`, `50%`, `75%` of video duration (or `1s, 2s, 3s` if duration is unknown), scaled to `320×180` RGBA.
     - Uses **native browser HTML5 `<video>` + 2D `<canvas>`** (`extractVideoFramesNative`) first; if native decode fails (e.g. unsupported codec), automatically falls back to **`@ffmpeg/ffmpeg` (`ffmpeg.wasm`)** (`extractVideoFramesWithFfmpeg`).
     - Sends each RGBA frame to `analyzeVideoFrameRgba()` in Rust/WASM (`src/web.rs`), which executes:
       - `detect_visible_watermark_rgba()` (`src/watermark_core.rs:664`): scans all 4 frame corners for bright, bimodal horizontal text clusters characteristic of visible corner watermarks.
       - `detect_invisible_watermark_rgba()` (`src/watermark_core.rs:223`): runs 4×4 Haar DWT + DCT coefficient parity analysis for DWT-DCT invisible watermarks.
     - **Important accuracy boundary:** It does **NOT** run a neural-network / diffusion-artifact / motion-physics pixel classifier (unlike Hive, isthisvideoreal, or FauxLens). Frame signals are labeled `evidence_level: "heuristic"` and never falsely upgraded to `declared`.
- **Stale FAQ caught during investigation:** Lines 134–137 currently say `"Can I paste a link instead of a file?" -> "No. The detector reads the file itself..."`, even though `Detector.astro` now includes `#url-fetch-form` (added 2026-12-30/31) for loading direct public `https://` video file URLs locally in the browser (subject to CORS; TikTok/YouTube webpage links still require downloading the video file first).
- **Duplicate script caught:** Line 369 repeats `<script type="module" src="/scripts/market-analytics.js"></script>` (already loaded in `Base.astro:618`).

### Exact Changes

1. **Title & Description (`web/src/pages/en/ai-video-detector.astro` + `web/src/data/content/tools.json`):**
   - Set `title` to `'Free AI Video Detector Online: Check if a Video Is AI (No Upload) | AICheck365'` in both `web/src/pages/en/ai-video-detector.astro` and `web/src/data/content/tools.json` (`ai-video-detector-en`).
   - **Pitfall note (`normalizeMetaTitle`):** Because `Base.astro` (line 182) and `seo-qa.mjs` (line 141) strip ` | AICheck365` when `title.length > 70`, the 78-char source string renders as `<title>Free AI Video Detector Online: Check if a Video Is AI (No Upload)</title>` (65 chars). Both `Base.astro` and `seo-qa.mjs` run identical normalization so SEO QA passes automatically. Update `web/tests/seo-intent-ownership.spec.js` (line 138) to match the normalized 65-char rendered `<title>` (or, if the owner prefers keeping `| AICheck365` visible in `<title>`, shorten to a ≤70-char variant such as `Free AI Video Detector Online: Is a Video AI? (No Upload) | AICheck365` [70 chars] — default to the exact requested title).
   - Update `description` (≤170 chars) to highlight both local container/C2PA inspection and local video frame watermark analysis with no upload:
     `'Free AI video detector online with no upload: checks MP4/MOV/WebM for C2PA, Sora/Veo/Kling/Runway metadata, SEI markers, and local video frame watermarks.'` (154 chars).
   - Update `updatedAt` to `'2027-01-01'` (in both `ai-video-detector.astro` and `tools.json`, so `seo-qa.mjs` sitemap `lastmod` === JSON-LD `dateModified` check passes).
2. **Accurate Frame-Analysis & Metadata-Only Comparison Copy (`web/src/pages/en/ai-video-detector.astro`):**
   - Update hero `<h1>` / `.lead` to state clearly that the detector checks container provenance (C2PA, MP4/MOV atoms, SEI markers) **and** analyzes sampled video frames locally in the browser when metadata is missing — with zero server upload.
   - Update the `signals` table row for `'Frame watermarks'` to match the exact implementation: *"When C2PA and container metadata are absent, AICheck365 samples 3 frames (25%, 50%, 75%) locally using your browser's native `<video>` + `<canvas>` (falling back to `ffmpeg.wasm` if needed) and scans them in WebAssembly for visible corner watermarks and DWT-DCT invisible watermarks."*
   - Add a concise dedicated comparison section (**"Beyond metadata-only checkers — and how this differs from neural classifiers"**) expanding the `methods` table to contrast three approaches:
     1. **Metadata-only checkers** (e.g., ExifTool / raw MP4 box viewers): stop immediately if container tags were stripped.
     2. **AICheck365 (Provenance + local frame watermark fallback)**: reads C2PA/container/SEI first, then falls back to local 3-frame watermark scanning (visible corner + DWT-DCT) — always reporting the exact field or watermark heuristic found, never uploading the video.
     3. **Frame-level neural classifiers** (e.g., Hive, isthisvideoreal, FauxLens): upload video or frames to a server and run ML classifiers on visual/temporal artifacts to return a probability % — useful when no metadata or watermark exists, but probabilistic and prone to false positives on re-encoded or heavily edited real footage.
   - Update the stale FAQ item `"Can I paste a link instead of a file?"` to accurately explain that direct public `https://` MP4/MOV/WebM file URLs can be fetched locally in the browser (when the host allows CORS), while webpage URLs (TikTok, YouTube, Instagram) must be downloaded first.
   - Remove the duplicate `<script type="module" src="/scripts/market-analytics.js"></script>` at line 369.
3. **Internal Links Pointing to `/en/ai-video-detector/`:**
   - `/en/` (`web/src/components/MarketHomePage.astro`): already listed first in `cluster`; add an inline link in the `direct` answer paragraph or hero secondary CTA area pointing to `/en/ai-video-detector/` (`Check an MP4/MOV video`).
   - `/en/blog/how-to-verify-deepfake-video/` (`web/src/data/deepfake-video-guide.js`): ensure English `cta` / `related` links directly to `/en/ai-video-detector/` with anchor `"Free AI video detector online"`.
   - `/en/blog/synthid-detector/` (`web/src/components/SynthIDDetectorArticle.astro`): add `/en/ai-video-detector/` to `ctas` in the English article.
   - `/en/platforms/sora/`, `/en/platforms/kling/`, `/en/platforms/runway/` (`web/src/components/LocalizedContentPage.astro`): ensure the English priority profiles include a direct CTA/related link to `/en/ai-video-detector/` (check existing `ctas` / `related` blocks).
   - New Item 5 English comparison article (`metadata-vs-ai-classifier-detection`): link prominently to `/en/ai-video-detector/`.
   - **Also fix stale FAQ on `/es/detector-de-videos-ia/`** (`web/src/pages/es/detector-de-videos-ia.astro`) for URL paste consistency (optional extra).

### Files to Touch

- `web/src/pages/en/ai-video-detector.astro`
- `web/src/data/content/tools.json` (`ai-video-detector-en`)
- `web/src/components/MarketHomePage.astro`
- `web/src/data/deepfake-video-guide.js`
- `web/src/components/SynthIDDetectorArticle.astro`
- `web/src/components/LocalizedContentPage.astro` *(English Sora/Kling/Runway related links)*
- `web/tests/seo-intent-ownership.spec.js` *(update expected title assertion on line 138 + add assertions for new frame-analysis comparison copy and internal links)*

### Acceptance Criteria

- `/en/ai-video-detector/` rendered `<title>` matches normalized requested title; `tools.json` and `seo-qa.mjs` pass with 0 errors.
- Page copy accurately describes native `<video>`+`<canvas>` + `ffmpeg.wasm` fallback 3-frame sampling for visible corner and DWT-DCT watermarks, and never claims neural/pixel-classifier scoring.
- Hreflang remains exact reciprocal `en` / `es` / `x-default -> /en/ai-video-detector/`.
- Internal links from `/en/`, `/en/blog/how-to-detect-ai-videos/`, `/en/blog/how-to-verify-deepfake-video/`, `/en/blog/synthid-detector/`, `/en/platforms/veo/`, `/en/platforms/sora/`, `/en/platforms/kling/`, `/en/platforms/runway/` all resolve (200) and appear in built HTML.
- `web/tests/seo-intent-ownership.spec.js` and `web/tests/video-frame-extraction.spec.js` pass.

### Risks

- Over-claiming "AI video frame analysis" could mislead users into expecting a pixel-level deepfake classifier; mitigated by explicitly naming **visible corner + DWT-DCT watermarks** and showing the 3-way comparison table.
- Title > 70 chars triggers `normalizeMetaTitle` suffix stripping; verify rendered `<title>` in built `web/dist/en/ai-video-detector/index.html` and match Playwright test accordingly.

---

## Item 3: `/en/platforms/comfyui/` — Metadata Viewer Retitle, Matching H1 & First-Screen Upload Tool

### Current State Found

- **Files:** `web/src/pages/en/platforms/comfyui.astro` -> `web/src/components/seo/EnglishIntentPlatformPage.astro` (`slug="comfyui"`), registered in `web/src/data/content/platforms.json` (`comfyui-en-priority`).
- **Current title:** `'ComfyUI Workflow from Image: PNG Metadata Viewer (Free) | AICheck365'` (68 chars).
- **Current H1:** `'ComfyUI EXIF Explained: Where Prompt and Workflow Metadata Actually Live'` (informational framing; mismatch with searchers looking for a `"ComfyUI metadata viewer"`).
- **Current layout:** Pure static guide with a CTA link to `/en/tools/png-parameter-extractor/`; **no upload tool on the page**.
- **Existing inspector architecture:** `web/src/components/seo/EnglishPngParameterToolPage.astro` renders `#tool-inspector` (`data-tool="png-parameter-extractor"`) backed by `web/src/scripts/tool-inspector.js` + `TOOL_LOCALES.en` / `TOOL_TECH['png-parameter-extractor']` (`web/src/data/localized-tools.js`), supporting drag-and-drop PNG upload, direct `https://` URL fetch with cancel, bundled ComfyUI SDXL sample button (`/samples/generation-parameters.png`), field search filter, safe copy, and raw JSON export.
- **Tests currently locking old behavior:**
  - `web/tests/seo-intent-ownership.spec.js` (lines 4–57, 105–107): asserts `title: 'ComfyUI Workflow from Image'`, `h1: 'ComfyUI EXIF Explained'`, `data-seo-intent="informational-guide"`, and `expect(page.locator('#tool-file-input')).toHaveCount(0)`.
  - `web/tests/seo-priority.spec.js` (lines 31–41): asserts `expect(page.locator('h1')).toContainText('ComfyUI EXIF')`.

### Exact Changes

1. **Extract reusable PNG inspector component `web/src/components/tools/PngInspectorWidget.astro`:**
   - Extract the `#tool-inspector` (`data-tool="png-parameter-extractor"`) dropzone, URL fetch form (`#tool-url-form`), sample trigger button (`data-sample-url="/samples/generation-parameters.png"`), status region (`#tool-status`), toolbar (`#tool-filter`, `#tool-copy`, `#tool-export`), `#tool-output`, `<noscript>` notice, `#tool-i18n` JSON script, and `<script>import '../../scripts/tool-inspector.js';</script>` into `web/src/components/tools/PngInspectorWidget.astro` accepting props `{ heading, uploadZoneLabel, formatsLabel, sampleLabel?, lang? }`.
   - Reuse `<PngInspectorWidget />` in **both** `web/src/components/seo/EnglishPngParameterToolPage.astro` and `web/src/components/seo/EnglishIntentPlatformPage.astro` (when `slug === 'comfyui'`), avoiding duplicated DOM IDs or divergent JS behavior.
2. **Update `/en/platforms/comfyui/` (`web/src/components/seo/EnglishIntentPlatformPage.astro`):**
   - `title`: `'ComfyUI Metadata Viewer: See Workflow & Prompt from PNG (Free)'` (62 chars — untouched by `normalizeMetaTitle`).
   - `h1`: `'ComfyUI Metadata Viewer: See Workflow & Prompt from PNG'` (matches title and `"metadata viewer"` intent).
   - `description`: `'Free ComfyUI metadata viewer in your browser: drop a PNG to inspect workflow JSON, prompt, node graph, seed, sampler, CFG and model locally — no upload.'` (153 chars).
   - `lead`: Keep crisp (2 sentences max) so the upload widget sits **above the fold on desktop and mobile**: confirm it extracts ComfyUI `prompt` and `workflow` PNG text chunks locally without upload, and note that what people call `"ComfyUI EXIF"` actually lives in PNG `tEXt`/`iTXt`/`zTXt` chunks rather than camera EXIF.
   - **First-screen layout (`slug === 'comfyui'`):** Render `<PngInspectorWidget />` immediately below `<p class="lead-text">` (before `directAnswer` and guide tables), with a prominent `"Try real ComfyUI SDXL sample"` button pre-wired to `/samples/generation-parameters.png`.
   - Update `data-seo-intent` on `comfyui` from `'informational-guide'` to `'transactional-tool'` (and add `data-tool-owner="comfyui-metadata-viewer"`).
   - Add a `WebApplication` / `SoftwareApplication` JSON-LD block alongside `TechArticle`, `BreadcrumbList`, and `FAQPage` for `slug === 'comfyui'`, and update `updatedAt` to `'2027-01-01'`.
   - Keep the existing `ownershipRows` / guide section below the fold clearly differentiated from `/en/tools/png-parameter-extractor/` (which handles A1111 + NovelAI + generic Stable Diffusion PNG Info alongside ComfyUI).
3. **Sync Content Registry & Tests:**
   - Update `web/src/data/content/platforms.json` (`comfyui-en-priority`): `title`, `description`, `primaryKeyword: "ComfyUI metadata viewer"`, `updatedAt: "2027-01-01"`.
   - Update `web/tests/seo-intent-ownership.spec.js` and `web/tests/seo-priority.spec.js` to assert the new ComfyUI title, H1, above-the-fold `#tool-file-input`, and live sample extraction (`/samples/generation-parameters.png` -> `prompt` / `workflow` visible in `#tool-output`).
   - Verify `web/tests/consent-ads.spec.js` constraint: never place any `<AdSlot>` inside `#tool-inspector`.

### Files to Touch

- `web/src/components/tools/PngInspectorWidget.astro` *(new)*
- `web/src/components/seo/EnglishPngParameterToolPage.astro`
- `web/src/components/seo/EnglishIntentPlatformPage.astro`
- `web/src/data/content/platforms.json` (`comfyui-en-priority`)
- `web/tests/seo-intent-ownership.spec.js`
- `web/tests/seo-priority.spec.js`

### Acceptance Criteria

- `/en/platforms/comfyui/` renders exact `<title>ComfyUI Metadata Viewer: See Workflow & Prompt from PNG (Free)</title>` and `<h1>ComfyUI Metadata Viewer: See Workflow & Prompt from PNG</h1>`.
- On initial viewport load (1280×800 desktop and 390×844 mobile), `#tool-drop-zone` and `#tool-file-input` are visible in the first screen without scrolling past long prose.
- Clicking the bundled ComfyUI sample button extracts and displays `prompt` and `workflow` chunks locally in `#tool-output`, and `#tool-filter`, `#tool-copy`, `#tool-export` become enabled and functional.
- `/en/tools/png-parameter-extractor/` continues to pass all existing tests (`tools.spec.js`, `seo-intent-ownership.spec.js`).
- `npm run build` (`seo-qa.mjs`) passes with matching `lastmod` and JSON-LD `dateModified`.

### Risks

- **Potential cannibalization with `/en/tools/png-parameter-extractor/`:** Mitigate by keeping `/en/platforms/comfyui/` laser-focused on `"ComfyUI Metadata Viewer / workflow & prompt JSON"`, while `/en/tools/png-parameter-extractor/` stays focused on `"PNG Info Online: Parameter Extractor for ComfyUI & A1111"` (multi-frontend A1111/SD/NovelAI). Cross-link both clearly.
- **Layout CSS:** `EnglishIntentPlatformPage.astro` uses `Base.astro` (not `ToolBase.astro`). Verify `.tool-card`, `.tool-drop-zone`, `.tool-toolbar`, `.tool-output` styles live in global `web/public/style.css` / `polish.css` (not scoped to `ToolBase.astro`) and visually inspect rendered layout in Playwright.

---

## Item 4: `/blog/what-is-c2pa/` (zh-CN) vs `/zh-TW/blog/what-is-c2pa/` — Canonical/Hreflang Check, CTR & Tool CTA

### Current State Found

- **Canonical & Hreflang Verification (`Base.astro`, `what-is-c2pa.astro`, `LocalizedContentPage.astro`, `seo-qa.mjs`):**
  - `web/src/pages/blog/what-is-c2pa.astro` (`zh-CN`) emits `canonical="https://www.aicheck365.com/blog/what-is-c2pa/"` and full 9-locale reciprocal `hreflang` (`zh-CN`, `zh-TW`, `en`, `ja`, `ko`, `de`, `fr`, `es`, `pt-BR`, `x-default -> /en/blog/what-is-c2pa/`).
  - `/zh-TW/blog/what-is-c2pa/` (`web/src/components/LocalizedContentPage.astro:6382`) emits `canonical="https://www.aicheck365.com/zh-TW/blog/what-is-c2pa/"` and the exact reciprocal 9-locale `hreflang` set.
  - **Conclusion:** There is **no** broken canonical or hreflang configuration between zh-CN and zh-TW; both are independently indexed with Google canonical = user canonical.
- **Root causes of zh-CN 0% CTR (233 impr, 0 clicks) vs zh-TW 2.5% CTR (396 impr):**
  1. **Title lacks tool/action hook:** zh-CN title is `"C2PA 是什么？AI 图片/视频溯源标准完整解读 | AICheck365"` (purely encyclopedic), whereas zh-TW title is `"C2PA 是什麼？數位內容憑證認證詳解與免費線上檢測工具 | AICheck365"` (explicitly promises a free online checker).
  2. **Description leads with jargon:** zh-CN description opens with `"从 JUMBF 容器、manifest 结构、COSE 签名到 digitalSourceType 词表..."` rather than answering "what is C2PA" + offering free browser-local verification.
  3. **Missing C2PA tool entry & above-the-fold CTA:** The zh-CN article body (`web/src/pages/blog/what-is-c2pa.astro`) has **zero** links to `/tools/c2pa-validator/` or `/tools/c2pa-viewer/` (even though `articles.json` declares `/tools/c2pa-validator/` in `internalLinks`), and its only CTA sits at the very bottom (line 350) pointing generically to `/`.
  4. **Metadata date drift:** `web/src/data/content/articles.json` (`what-is-c2pa-zh`) still lists `updatedAt: "2026-07-10"`, while `what-is-c2pa.astro` and `sitemap-lastmod.json` say `"2026-12-26"`.

### Exact Changes

1. **Sharpen zh-CN Title & Meta Description (`web/src/pages/blog/what-is-c2pa.astro` + `web/src/data/content/articles.json`):**
   - `<title>`: `'C2PA 是什么？AI 内容凭证标准详解与免费在线验证工具 | AICheck365'` (39 chars — passes `normalizeMetaTitle` cleanly, mirrors zh-TW's proven CTR pattern in natural Simplified Chinese).
   - `<meta description>`: `'C2PA 是什么？一文读懂 Content Credentials 数字签名、digitalSourceType 与支持平台，附免费浏览器本地 C2PA 在线验证工具，不上传文件直接检查图片与视频。'` (97 chars — within `[35, 170]` for `zh-CN`).
   - Update `Article` JSON-LD `headline`, `description`, `dateModified: '2027-01-01'`, and sync `web/src/data/content/articles.json` (`what-is-c2pa-zh`) + `web/src/data/sitemap-lastmod.json` (`exact["/blog/what-is-c2pa/"]: "2027-01-01"`).
2. **Add Above-the-Fold Detector / Validator Entry CTA (`web/src/pages/blog/what-is-c2pa.astro`):**
   - Insert a concise `.cta-box` immediately after `.lead-text` (above the first `<h2>`) with 3 clear local tool links:
     - Primary button: `<a href="/tools/c2pa-validator/" class="primary cta-btn">免费在线验证 C2PA 签名 →</a>`
     - Secondary links: `<a href="/tools/c2pa-viewer/">查看原始 C2PA JSON →</a>` and `<a href="/">检测图片/视频全部 AI 线索 →</a>`
   - Upgrade the bottom `.cta-box` (line 350) to also link directly to `/tools/c2pa-validator/` alongside `/`.
   - Add `/tools/c2pa-validator/` and `/tools/c2pa-viewer/` to the `.related-platforms` block at the bottom of the page.
3. **Sync zh-CN Blog Index (`web/src/pages/blog/index.astro`):**
   - Update the `what-is-c2pa` card title/description/date in `web/src/pages/blog/index.astro` (lines 45–51) and `dateModified` so the blog index reflects the refreshed guide and tool entry.
4. **Verify zh-TW Reciprocity (`web/src/components/LocalizedContentPage.astro`):**
   - Keep `/zh-TW/blog/what-is-c2pa/` title/description intact (already performing at 2.5% CTR); verify `localize-tool-links.mjs` rewrites its `/en/tools/c2pa-validator/` CTA to `/zh-TW/tools/c2pa-validator/` in `dist/`.

### Files to Touch

- `web/src/pages/blog/what-is-c2pa.astro`
- `web/src/pages/blog/index.astro`
- `web/src/data/content/articles.json` (`what-is-c2pa-zh`)
- `web/src/data/sitemap-lastmod.json` (`exact["/blog/what-is-c2pa/"]`)
- `web/tests/technical-seo.spec.js` *(add regression test verifying `/blog/what-is-c2pa/` and `/zh-TW/blog/what-is-c2pa/` have distinct self-canonicals, reciprocal `zh-CN`/`zh-TW`/`x-default` hreflang, and zh-CN links directly to `/tools/c2pa-validator/`)*

### Acceptance Criteria

- Both `/blog/what-is-c2pa/` and `/zh-TW/blog/what-is-c2pa/` retain self-canonicals and full reciprocal hreflang (`seo-qa.mjs` passes).
- `/blog/what-is-c2pa/` renders the updated CTR title/description and exposes `/tools/c2pa-validator/` CTA above the fold.
- `articles.json`, `sitemap-lastmod.json`, and JSON-LD `dateModified` all agree on `'2027-01-01'`.

### Risks

- Changing zh-CN title could briefly fluctuate rankings while Google re-indexes; keep primary keyword `"C2PA 是什么"` at position 0 of both `<title>` and `<h1>` to preserve ranking relevance.

---

## Item 5: Differentiated Content — Metadata/Evidence-Based Detection vs Classifier Scoring (`en`, `zh-TW`, `ja`)

### Current State Found

- **Proven multi-locale article pattern:** `web/src/pages/[lang]/blog/how-to-verify-deepfake-video.astro` backed by `web/src/data/deepfake-video-guide.js` generates localized pages for a subset of locales (`GUIDE_LANGS`) with automatic reciprocal `hreflang` (`alternateLangs={GUIDE_LANGS}`), JSON-LD `@graph` (`BreadcrumbList` + `Article` + `FAQPage`), `<AdSlot placement="article-inline" />`, and `seo-qa.mjs` compatibility.
- **Blog index architecture (3 places to update for `en`, `zh-TW`, `ja`):**
  - `/en/blog/` and `/zh-TW/blog/`: `web/src/components/LocalizedBlogIndexPage.astro` (hardcoded `data.en.articles` and `data['zh-TW'].articles`).
  - `/ja/blog/`: `web/src/components/LocalizedContentPage.astro` (lines 11602–11625, `articles` array — currently appends `DEEPFAKE_GUIDE` conditionally for supported langs; can append our new guide the exact same way!).
- **What the AICheck365 browser engine ACTUALLY reports (verified in `src/web.rs`, `src/attribution_core.rs`, `web/public/scripts/render.js`, `web/public/scripts/state.js`):**
  - **4 Evidence States:** `A` (verifiable signed provenance, e.g. valid C2PA declaring AI), `B` (unsigned AI metadata or heuristic clues — with separate copy when heuristic-only), `C` (no recognizable signals — explicitly *not* proof of human creation), `D` (signature invalid/expired or conflicting fields).
  - **Exact structured fields listed per signal:** `source` (`C2PA`, `EXIF`, `XMP`, `PNG`, `MP4`, `ID3`, `WAV`, `AUDIO_SPECTRAL`, `WATERMARK`, `Filename`), `confidence` (`HIGH` / `MEDIUM` / `LOW`), `evidence_level` (`declared` vs `heuristic` vs `none`), `tool`, `model`, `evidence_field`, `raw_value`, and `details` key/value pairs, plus `C2PA` signer details, action timeline, and ingredient tree (`web/public/scripts/c2pa-provenance.js`).
  - **Media & signal coverage:**
    - Images (JPEG, PNG, WebP, GIF, BMP, TIFF): C2PA/JUMBF, EXIF, XMP/IPTC, PNG `tEXt`/`iTXt`/`zTXt` (ComfyUI `prompt`/`workflow`, A1111 `parameters`, NovelAI), filename heuristics.
    - Videos (MP4, MOV, M4V, WebM, AVI): C2PA/JUMBF, MP4/MOV atoms (`ftyp`, `udta/meta/ilst`, `©too`, AIGC `ProduceID`), H.264/H.265 SEI markers, XMP, filename heuristics, plus **3-frame local watermark fallback** (native `<video>`+`<canvas>` / `ffmpeg.wasm` for visible corner & DWT-DCT watermarks when container metadata is empty).
    - Audio (MP3, WAV, M4A — added in `91a1586`): C2PA, MP3 ID3 tags, WAV RIFF INFO, M4A container metadata, and 16-bit PCM WAV spectral FFT heuristic.
  - **Strict honesty boundaries (must be stated accurately in the article):**
    - Browser C2PA verifies COSE signatures and content hashes, **but has no built-in trust root list** (valid signatures show `valid`, not `trusted`).
    - AICheck365 **does not** decode Google's proprietary SynthID watermark (it can only report if a C2PA manifest *claims* SynthID was applied, and links out to `synthid.com` as a next step).
    - AICheck365 **never** outputs a neural `"92% AI"` score.

### Exact Changes

1. **Create `web/src/data/metadata-vs-classifier-guide.js`:**
   - Export `SLUG = 'metadata-vs-ai-classifier-detection'`, `GUIDE_LANGS = ['en', 'zh-TW', 'ja']`, `PUBLISHED_AT = '2027-01-01'`, `UPDATED_AT = '2027-01-01'`, `SOURCES` (C2PA 2.2 spec, IPTC DigitalSourceType news codes, Google SynthID Detector docs/FAQ, Hive Moderation public docs, AICheck365 `/en/methodology/` & `/data/samples.json`).
   - Author native, idiomatic content (not mechanical translations) for `en`, `zh-TW`, and `ja`:
     - **`en` title:** `'Metadata vs AI Classifier Detectors: C2PA, SynthID & Hive | AICheck365'` (70 chars — exact fit, keeps brand suffix!).
     - **`zh-TW` title:** `'AI 檢測原理比較：元數據驗證 vs 機率分類器（Hive、SynthID）| AICheck365'` (44 chars).
     - **`ja` title:** `'AI判定の違い：メタデータ証拠 vs 確率スコア分類器（Hive・SynthID比較）| AICheck365'` (48 chars).
   - Required article sections (matching `how-to-verify-deepfake-video.astro` structure):
     1. **Direct answer:** Why `"87% AI"` probability scores and field-level provenance evidence answer fundamentally different questions.
     2. **Three detection paradigms compared (structured table):**
        - *Evidence / Provenance Inspection (AICheck365)* — exact fields audited (C2PA, EXIF/XMP, PNG workflows, MP4/SEI, audio ID3/WAV, 3-frame watermark fallback), 100% browser-local, verifiable fields, blind spot = stripped copies.
        - *Probability Classifiers (e.g., Hive Moderation, Sightengine, Winston AI)* — neural pixel/frequency/motion scoring, works after metadata stripping, blind spots = false positives on edited/anime/recompressed real media, model drift, unexplainable black-box %, server upload required.
        - *Proprietary Watermark Verification (Google DeepMind SynthID Detector / Gemini)* — imperceptible pixel/frame/audio watermark across Google, OpenAI, NVIDIA, Kakao; survives social compression; blind spots = partner-only coverage, requires sign-in + upload to Google, binary yes/no without prompt/workflow/tool breakdown.
     3. **What AICheck365 actually prints on screen:** Concrete walkthrough of Evidence States A/B/C/D and the exact evidence fields (`evidence_field`, `claim_generator`, `digitalSourceType`, `tEXt:workflow`, `©too`, `SEI`, etc.) backed by the bundled real samples (`/samples/verified-ai-credentials.jpg`, `/samples/unboxing-video.mp4`, `/samples/generation-parameters.png`, `/samples/tampered-signature.jpg`).
     4. **Recommended layered verification workflow:** Local provenance check first (zero upload) -> SynthID Detector if stripped & possibly Google/OpenAI/NVIDIA/Kakao -> source/reverse-search -> treat classifier % as weak secondary context only.
     5. **FAQ (4–5 localized Q&As)** + **Related links** + **Sources**.
2. **Create `web/src/pages/[lang]/blog/metadata-vs-ai-classifier-detection.astro`:**
   - Mirror `web/src/pages/[lang]/blog/how-to-verify-deepfake-video.astro`: `getStaticPaths()` over `GUIDE_LANGS`, `<Base alternateLangs={GUIDE_LANGS} ...>` (emits reciprocal `en`, `zh-TW`, `ja`, `x-default -> /en/...`), JSON-LD `@graph` (`BreadcrumbList`, `Article`, `FAQPage`), `<AdSlot placement="article-inline" variant="in-article" lang={lang} />`, and direct CTA box to `/${lang}/` (and `/en/ai-video-detector/` on `en`, `/ja/ai-image-checker/` + `/ja/ai-illust-checker/` on `ja`, `/zh-TW/ai-image-checker/` on `zh-TW`).
3. **Register in Data Files, Sitemap, Blog Indexes & Internal Links:**
   - `web/src/data/content/articles.json`: add 3 entries (`metadata-vs-classifier-en`, `metadata-vs-classifier-zh-tw`, `metadata-vs-classifier-ja`) with matching `title`, `description`, `canonical`, `updatedAt: "2027-01-01"`, and verified `internalLinks`.
   - `web/src/data/sitemap-lastmod.json`: add `"/blog/metadata-vs-ai-classifier-detection/": "2027-01-01"` under `allLocales` (and update `exact` for `/en/blog/`, `/zh-TW/blog/`, `/ja/blog/` to `"2027-01-01"`).
   - `web/src/components/LocalizedBlogIndexPage.astro`: add the new article card to `data.en.articles` and `data['zh-TW'].articles`.
   - `web/src/components/LocalizedContentPage.astro`: import `metadata-vs-classifier-guide.js` and append it to the `articles` array for `ja` (`/ja/blog/`).
   - Add contextual internal links from:
     - `/en/` (`MarketHomePage.astro` `cluster`) and `/en/ai-video-detector/` (`related-links`)
     - `/zh-TW/` and `/ja/` (`web/src/pages/index.astro` SEO/related link line)
     - `/ja/ai-illust-checker/` (`related-links` section only — **do NOT touch title/H1!**)
     - `/en/blog/synthid-detector/` (`SynthIDDetectorArticle.astro`)
   - Note: `astro.config.mjs` automatically includes all 3 URLs in `sitemap-0.xml`, and `web/scripts/build-llms.mjs` automatically indexes the English article (including its comparison table and FAQ) into `/llms.txt` and `/llms-full.txt`.

### Files to Touch

- `web/src/data/metadata-vs-classifier-guide.js` *(new)*
- `web/src/pages/[lang]/blog/metadata-vs-ai-classifier-detection.astro` *(new)*
- `web/src/data/content/articles.json`
- `web/src/data/sitemap-lastmod.json`
- `web/src/components/LocalizedBlogIndexPage.astro`
- `web/src/components/LocalizedContentPage.astro`
- `web/src/components/MarketHomePage.astro`
- `web/src/pages/index.astro`
- `web/src/pages/en/ai-video-detector.astro`
- `web/src/pages/ja/ai-illust-checker.astro` *(related link only)*
- `web/src/components/SynthIDDetectorArticle.astro`
- `web/tests/metadata-vs-classifier-article.spec.js` *(new Playwright test modeled on `synthid-detector-article.spec.js`)*

### Acceptance Criteria

- All 3 routes build cleanly (`/en/`, `/zh-TW/`, `/ja/`), have reciprocal `hreflang` (`en`, `zh-TW`, `ja`, `x-default -> /en/...`), appear in `sitemap-0.xml`, and pass `seo-qa.mjs` (including non-CJK check on `en`).
- All 3 blog indexes (`/en/blog/`, `/zh-TW/blog/`, `/ja/blog/`) list the article and have synchronized `lastmod` / `dateModified`.
- Every factual claim about AICheck365 matches `src/web.rs`, `web/src/scripts/detect.js`, and `web/public/scripts/state.js` (zero fabricated capabilities).
- `/llms.txt` and `/llms-full.txt` include the English article and its Markdown comparison table.

### Risks

- Making unsupported claims about third-party classifiers (Hive, SynthID) could hurt credibility; cite primary documentation in `SOURCES` and use precise, dated wording ("as documented in 2026–2027").
- Remember to update `sitemap-lastmod.json` for `/en/blog/`, `/zh-TW/blog/`, and `/ja/blog/` because `LocalizedBlogIndexPage.astro` computes JSON-LD `dateModified` from the newest article in its list, and `seo-qa.mjs` fails if sitemap `lastmod` !== JSON-LD `dateModified`!

---

## Item 6: Retention — Enhanced "Recent Checks" History Export & Local Share Link

### Current State Found

- **Single-report receipt export (`web/public/scripts/receipt.js`, mounted by `render.js` line 330):**
  - Already supports 5 actions for any displayed single report (including recalled history items):
    1. `text`: Copy plain-text summary (`receiptToText`)
    2. `cite`: Copy citation line (`receiptToCitation`)
    3. `json`: Download `aicheck365-receipt.json` (`receiptToJSON`)
    4. `png`: Download `aicheck365-receipt.png` (Canvas 720px dynamic-height PNG via `receiptToPngBlob`)
    5. `print`: `window.print()` (Print / Save as PDF — **no dedicated `@media print` CSS currently exists in `style.css`**)
  - Crucially, `buildReceiptModel(report)` intentionally strips sensitive/raw private fields (verified by `web/tests/receipt.spec.js`: no GPS, no raw prompt dump).
- **Batch export (`web/src/scripts/batch-export.js` + `detect.js`):**
  - Already provides `buildBatchCsv`, `buildBatchJson`, `downloadBlob`, verdict/confidence filters, and `#share-btn` copy report.
- **History (`web/src/scripts/history.js` + `web/src/components/Detector.astro`):**
  - Persists up to `HISTORY_MAX = 10` entries in `localStorage['aicheck_history']`, each containing `{ name, size, confidence, ai, signals, ts, report }`.
  - Current UI only offers `Save local history` switch (`#history-toggle`), `Clear all` (`#history-clear`), click row to recall into `#report`, and `×` delete (`.history-delete`).
  - Missing: (1) direct per-row export (PNG / JSON / Share link) without extra clicks, (2) bulk history export (CSV / JSON) across all saved recent checks, (3) a 100%-local **shareable summary link** (`#receipt=...`) that lets users send a verifiable summary URL without uploading any media file, and (4) clean `@media print` styling for PDF export.

### Exact Changes

1. **Local URL-Fragment Share Link (`web/public/scripts/receipt.js` + `web/src/scripts/detect.js` + `web/public/scripts/render.js`):**
   - Add two pure, side-effect-free helpers in `web/public/scripts/receipt.js`:
     - `encodeShareReceipt(report)`: builds the sanitized `buildReceiptModel(report)` (v1 schema: `{ v: 1, file, checked, state, sig, gen, dst, origin, signals, heuristic, expired }`, **zero raw EXIF/GPS/prompt/file bytes**), UTF-8 encodes to URL-safe Base64, and returns `${origin}${pathname}#receipt=<token>`. Enforce a max encoded token cap (e.g. 2,048 chars; truncate long filenames/strings cleanly).
     - `decodeShareReceipt(hash)`: parses `#receipt=<token>`, rejects tokens > 4,096 chars or invalid JSON/schema, validates `state ∈ {'A','B','C','D'}` and primitive field types, and returns a normalized `receiptModel` or `null` (never throws, never injects raw HTML — all fields rendered through `esc()`).
   - Add a 6th button `['share-link', 'receipt.btn.share_link', '复制分享链接']` inside `mountReceipt()` in `web/public/scripts/receipt.js`: copies `encodeShareReceipt(report)` to clipboard, triggers existing `showCopyFeedback()` + `ga('report_exported', { format: 'share_link' })`.
   - Add `renderSharedReceipt(container, receiptModel)` in `web/public/scripts/render.js`: renders a read-only receipt card when a visitor opens a `#receipt=...` URL, showing the decoded receipt lines, conclusion, explicit banner *"Shared local summary decoded from URL fragment — no media file was uploaded. Run AICheck365 on the original file to verify independently."*, plus `"Download PNG"` / `"Download JSON"` / `"Print / PDF"` / `"Check a file now"` buttons.
   - In `web/src/scripts/detect.js` (`initDetector()`): on initial load (and `hashchange`), check `decodeShareReceipt(location.hash)`. If valid, show the shared receipt in `#report` (hiding `#empty-state`) **without** writing it to `localStorage['aicheck_history']`.
2. **History-Level & Per-Row Exports (`web/src/components/Detector.astro`, `web/src/scripts/history.js`, `web/src/scripts/detect.js`):**
   - **History header controls (`web/src/components/Detector.astro` `.history-controls`):** Add two compact buttons beside `#history-clear` (both disabled when history is empty):
     - `#history-export-csv` (`data-i18n="history.export_csv"`, `"Export CSV"`)
     - `#history-export-json` (`data-i18n="history.export_json"`, `"Export JSON"`)
   - Wire both buttons in `web/src/scripts/detect.js` by mapping `loadHistoryRaw()` items into `{ file: { name: item.name, size: item.size, type: item.report?.mime_type || '' }, report: item.report }` and calling the **existing** `buildBatchCsv()` / `buildBatchJson()` / `downloadBlob()` from `web/src/scripts/batch-export.js` (`aicheck365-history-YYYY-MM-DD.csv` / `.json`), firing `ga('report_exported', { format: 'history_csv' | 'history_json' })`.
   - **Per-row quick actions (`web/src/scripts/history.js` `renderHistory()`):** Add a `.history-row-actions` group beside `.history-delete` for each history row:
     - `.history-export-png` (downloads Canvas PNG receipt via `receipt.js` `receiptToPngBlob(buildReceiptModel(item.report))`)
     - `.history-export-json` (downloads JSON receipt via `receipt.js` `receiptToJSON(buildReceiptModel(item.report))`)
     - `.history-share-link` (copies `#receipt=...` URL via `receipt.js` `encodeShareReceipt(item.report)` with inline/status announcement)
   - Keep keyboard focus management in `history.js` intact (deleting a row still focuses next `.history-delete` or `#history-toggle` so `history-controls.spec.js` and `accessibility-keyboard.spec.js` remain green).
3. **Print / PDF Stylesheet (`web/public/style.css`):**
   - Add `@media print` rules hiding `.site-header`, `.site-footer`, `.upload-card`, `.history-section`, `.ad-slot`, `.signal-ticker`, `.hero`, `.receipt-actions`, and non-result marketing sections, while formatting `#result-card` with crisp light background, dark ink text, and clean page breaks so `Print / PDF` produces a clean shareable PDF report.
4. **Full 9-Language i18n (`web/public/scripts/i18n.js` + `web/tests/i18n-coverage.spec.js`):**
   - Add localized strings in all 9 languages for:
     - `receipt.btn.share_link`, `receipt.share_banner`, `receipt.share_verify_cta`
     - `history.export_csv`, `history.export_json`, `history.row.png`, `history.row.json`, `history.row.share`, `history.exported`
   - Register all new keys in `CRITICAL_KEYS` in `web/tests/i18n-coverage.spec.js`.

### Files to Touch

- `web/public/scripts/receipt.js`
- `web/public/scripts/render.js`
- `web/src/scripts/history.js`
- `web/src/scripts/detect.js`
- `web/src/components/Detector.astro`
- `web/public/style.css` *(history action styles + `@media print` PDF layout)*
- `web/public/scripts/i18n.js` *(all 9 languages)*
- `web/tests/receipt.spec.js` *(share-link encode/decode, privacy omission, malformed hash safety)*
- `web/tests/history-controls.spec.js` *(history CSV/JSON export, per-row PNG/JSON/share actions, disabled-when-empty)*
- `web/tests/i18n-coverage.spec.js` *(add new keys to `CRITICAL_KEYS`)*

### Acceptance Criteria

- Clicking `Copy share link` (from a single report or history row) copies a `#receipt=...` URL that contains **zero** GPS/raw prompt/file bytes and decodes into a read-only receipt view on reload with zero network upload.
- Malformed, oversized, or XSS-crafted `#receipt=...` hashes fail closed (ignored cleanly, zero console errors, zero script execution).
- History header `Export CSV` and `Export JSON` download valid files reusing `batch-export.js` and stay disabled when history is empty.
- Per-row `PNG`, `JSON`, and `Share` actions work offline/locally and fire `report_exported` GA4 events without PII.
- All 9 languages pass `web/tests/i18n-coverage.spec.js`; existing `receipt.spec.js`, `history-controls.spec.js`, `batch-export-copy.spec.js`, and `accessibility-keyboard.spec.js` pass.

### Risks

- **URL fragment privacy:** Even though fragments are not sent in HTTP requests, users may paste the URL in chat/email. Mitigated by encoding **only** the stripped `buildReceiptModel()` summary (file name, date, state A/B/C/D, signature status, claim generator, digitalSourceType, declared origin, signal count) and never raw EXIF/GPS/prompts/workflow JSON.
- **`history.js` bundle/import boundary:** `receipt.js` lives in `web/public/scripts/` (loaded via runtime `/scripts/receipt.js` dynamic import, matching `detect.js` lines 31–44). Import `/scripts/receipt.js` dynamically inside `history.js` or inject export callbacks from `detect.js` so Astro/Vite build doesn't fail on `/scripts/` static imports.

---

## Item 7: Monetization — Configurable AdSense & `/ads.txt`, Per-Platform Affiliate Toggle & AGPL Obligations

### Current State Found

- **AdSense placeholders:**
  - `web/src/layouts/Base.astro` (line 490): commented-out `adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX`.
  - `web/src/components/AdSlot.astro` (lines 36–45): commented-out `<ins class="adsbygoogle" data-ad-client="ca-pub-XXXXXXXXXXXXXXXX" data-ad-slot="XXXXXXXXXX">`. Empty slots correctly render `data-ad-state="empty"` (`display: none` in `polish.css`, skipped by `lang-init.js` `ad_viewable` observer, verified by `web/tests/consent-ads.spec.js`).
- **`/ads.txt`:** Missing (`web/public/ads.txt` does not exist; `web/worker.js` does not intercept `/ads.txt` -> returns 404).
- **Affiliates (`/go/<slug>`):**
  - `web/worker.js` + `web/affiliate-links.js` implement fail-closed `/go/<slug>` redirects (`adobe-firefly`, `canva`, `elevenlabs` all `enabled: false, url: ''`), runtime-overridable via Cloudflare Worker secret `AFFILIATE_LINKS_JSON`, with `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store, private`, and `sanitizeSubId()`.
  - `web/src/components/AffiliateDisclosure.astro` provides 9-language FTC/EU disclosures; `web/public/scripts/market-analytics.js` already tracks `affiliate_click`; `web/public/scripts/consent.js` already gates Impact.com STAT tag on EEA consent.
  - **Gap:** There is no single declarative per-platform config/component to toggle an affiliate card on/off per platform page cleanly.
- **AGPL-3.0 (`LICENSE`):**
  - Root `LICENSE` is **GNU Affero General Public License v3** (`Copyright (c) 2025 MatrixA`, `Copyright (c) 2026 nasa1024`).
  - `web/src/components/LegalTrustPages.astro` (line 230) links to `https://github.com/nasa1024/zhaoyaojing` and `MatrixA/aicheck` on `/about/`, but says only *"under its applicable open-source license"* without explicitly naming **GNU AGPL-3.0**, and `Base.astro` footer has **no** site-wide source-code link (relevant to AGPL-3.0 §13 Remote Network Interaction).

### Exact Changes

1. **Configurable AdSense (`web/src/config/monetization.js` + `Base.astro` + `AdSlot.astro`):**
   - Create `web/src/config/monetization.js`:
     - Read `import.meta.env.PUBLIC_ADSENSE_CLIENT` (strictly validated against `/^ca-pub-\d{16}$/`; returns `''` if unset or placeholder `ca-pub-XXXX...`).
     - Read per-placement slot IDs from env (`PUBLIC_ADSENSE_SLOT_AFTER_DETECTOR`, `PUBLIC_ADSENSE_SLOT_AFTER_METHODOLOGY`, `PUBLIC_ADSENSE_SLOT_ARTICLE_RAIL`, `PUBLIC_ADSENSE_SLOT_ARTICLE_INLINE`), each validated against `/^\d{8,14}$/`.
     - Include a prominent top-of-file comment: `// TODO(owner): After Google AdSense approval, set PUBLIC_ADSENSE_CLIENT (ca-pub-<16 digits>) and PUBLIC_ADSENSE_SLOT_* in GitHub repository variables (Settings -> Secrets and variables -> Actions -> Variables) and ADSENSE_PUBLISHER_ID in Cloudflare Worker vars/secrets. Do NOT commit placeholder IDs as live values.`
   - Update `web/src/layouts/Base.astro`:
     - Import `getAdsenseClient` from `../config/monetization.js`.
     - Remove the hardcoded `ca-pub-XXXXXXXXXXXXXXXX` HTML comment.
     - Only emit `<script async src={...} crossorigin="anonymous"></script>` when `getAdsenseClient()` returns a valid `ca-pub-<16 digits>` string (placed **after** the Consent Mode v2 default-deny inline script so EEA consent gating remains intact).
   - Update `web/src/components/AdSlot.astro`:
     - Import `getAdsenseClient`, `getAdsenseSlot` from `../config/monetization.js`.
     - Remove the hardcoded `ca-pub-XXXXXXXXXXXXXXXX` comment.
     - When `renderedSlot` is non-empty OR both `adsenseClient` and `slotId` (prop or env map for `placement`) are valid, emit `data-ad-state="active"` and render the real `<ins class="adsbygoogle" ...>` + push script; otherwise emit `data-ad-state="empty"` (stays hidden, preserving `consent-ads.spec.js`).
   - Update `.github/workflows/deploy-web.yml`: pass `PUBLIC_ADSENSE_CLIENT: ${{ vars.PUBLIC_ADSENSE_CLIENT }}` and `PUBLIC_ADSENSE_SLOT_*` into the `npm run build` step env (safe if empty).
2. **Dynamic `/ads.txt` via Worker Config (`web/worker.js` + `wrangler.toml` + `web/tests/worker.test.js`):**
   - Add `adsTxtResponse(request, env)` in `web/worker.js` right after `canonicalRedirect(request)`:
     - Match `/ads.txt` (`GET` / `HEAD`; return `405` with `Allow: GET, HEAD` for other methods).
     - Read `env?.ADSENSE_PUBLISHER_ID`, accept either `pub-\d{16}` or `ca-pub-\d{16}` (normalize to `pub-\d{16}`), reject placeholders/malformed strings.
     - If valid, build `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n` plus any validated non-empty lines from optional `env?.ADS_TXT_EXTRA_LINES` (e.g., future ad networks), and return `200 OK` with `Content-Type: text/plain; charset=utf-8`, `Cache-Control: public, max-age=3600`, `X-Content-Type-Options: nosniff`, `X-Robots-Tag: noindex`, and HSTS on production host.
     - If unset or invalid (default today), return `404 Not Found` (`text/plain; charset=utf-8`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`) so we **never** serve a fake publisher ID to Google's `ads.txt` crawler.
   - Add commented `# TODO(owner): ADSENSE_PUBLISHER_ID = "pub-XXXXXXXXXXXXXXXX"` documentation in `wrangler.toml` `[vars]` and update `docs/seo/ad-placement.md` with exact activation steps.
   - Add unit tests in `web/tests/worker.test.js` covering: unset -> 404, placeholder `ca-pub-XXXXXXXXXXXXXXXX` -> 404, valid `ca-pub-1234567890123456` -> 200 with normalized `pub-1234567890123456`, valid `pub-1234567890123456` + `ADS_TXT_EXTRA_LINES` -> 200, `HEAD` -> 200 empty body, `POST` -> 405.
3. **Easy Per-Platform Affiliate Activation (Default OFF):**
   - Create `web/src/data/platform-affiliates.js`: declarative map keyed by platform slug (e.g. `firefly` -> `{ partnerSlug: 'adobe-firefly', enabled: false, placement: 'platform-guide', copy: { en: {...}, 'zh-TW': {...}, ja: {...}, ... } }`, plus commented templates for future partners). **Every entry ships `enabled: false`.**
   - Create `web/src/components/PlatformAffiliateCard.astro`: looks up `PLATFORM_AFFILIATES[slug]`; returns nothing when missing or `enabled !== true`. When enabled, renders `<AffiliateDisclosure lang={lang} compact />` + a compact partner card with `<a href="/go/${partnerSlug}?locale=${lang}&placement=${placement}" target="_blank" rel="sponsored noopener noreferrer" data-affiliate-partner={partnerSlug} data-affiliate-placement={placement}>`.
   - Mount `<PlatformAffiliateCard slug={slug} lang={lang} />` in `web/src/components/seo/EnglishIntentPlatformPage.astro` and `web/src/components/LocalizedContentPage.astro` (only for platform pages, placed below the main guide and far from any upload controls).
   - Update `docs/seo/impact-affiliate-setup.md` with the 2-step per-platform enablement checklist: (1) set `AFFILIATE_LINKS_JSON` Worker secret via `npx wrangler secret put AFFILIATE_LINKS_JSON`, (2) flip `enabled: true` for the desired slug in `web/src/data/platform-affiliates.js`.
4. **AGPL-3.0 Compliance & Commercialization Documentation:**
   - Create `docs/ops/agpl-compliance-checklist.md` documenting all GNU AGPL-3.0 obligations when monetizing AICheck365:
     - **Commercial monetization is permitted:** AGPL-3.0 explicitly permits commercial use, AdSense advertising, affiliate commissions, sponsorships, and paid services.
     - **§13 Remote Network Interaction (Corresponding Source):** Because users interact with the modified AGPL-3.0 software over a network (`www.aicheck365.com`), the site **must prominently offer** all users a way to obtain the **Corresponding Source** of the currently deployed version (all Rust `src/`, Astro `web/src/`, `web/worker.js`, `wrangler.toml`, build scripts) at no charge via a standard network server (`https://github.com/nasa1024/zhaoyaojing`).
     - **§6 Object Code / WASM Distribution:** Delivering `aicheck_bg.wasm` + `aicheck.js` to browsers is distribution of object code; keep `web/public/pkg/LICENSE` (full AGPL-3.0 text) and source repository link accessible and synchronized with every deployed WASM build.
     - **§4–§5 Attribution & Modification Notices:** Preserve upstream copyright notices (`Copyright (c) 2025 MatrixA`, `Copyright (c) 2026 nasa1024`), keep the full AGPL-3.0 `LICENSE` file in the repo, and do not impose additional legal/technical restrictions contradicting AGPL-3.0.
     - **Secrets & Config Separation:** Runtime credentials (`AFFILIATE_LINKS_JSON`, `ADSENSE_PUBLISHER_ID`, `CLOUDFLARE_API_TOKEN`) are deployment secrets/data, not source code — keep them in Cloudflare Worker secrets / GitHub environment variables, never committed to git.
     - **Private Fork Risk:** Never deploy private/unpushed modifications to `www.aicheck365.com` without publishing the corresponding source commits (ideally deploy exclusively from public `main` via `.github/workflows/deploy-web.yml`).
   - Add a prominent, localized `"Source Code (AGPL-3.0)"` link pointing to `https://github.com/nasa1024/zhaoyaojing` in `web/src/layouts/Base.astro` footer (so every page satisfies AGPL-3.0 §13 prominent offer) and explicitly name **GNU AGPL-3.0** + `LICENSE` link in `web/src/components/LegalTrustPages.astro` (all 9 locales) and `web/src/pages/about.astro`.

### Files to Touch

- `web/src/config/monetization.js` *(new)*
- `web/src/data/platform-affiliates.js` *(new)*
- `web/src/components/PlatformAffiliateCard.astro` *(new)*
- `docs/ops/agpl-compliance-checklist.md` *(new)*
- `web/src/layouts/Base.astro`
- `web/src/components/AdSlot.astro`
- `web/worker.js`
- `wrangler.toml`
- `.github/workflows/deploy-web.yml`
- `web/src/components/seo/EnglishIntentPlatformPage.astro`
- `web/src/components/LocalizedContentPage.astro`
- `web/src/components/LegalTrustPages.astro`
- `web/src/pages/about.astro`
- `docs/seo/ad-placement.md`
- `docs/seo/impact-affiliate-setup.md`
- `web/tests/worker.test.js`
- `web/tests/consent-ads.spec.js`
- `web/tests/legal-trust.spec.js` *(assert AGPL-3.0 source link presence in footer and About page)*

### Acceptance Criteria

- With default env (no `PUBLIC_ADSENSE_CLIENT`, no `ADSENSE_PUBLISHER_ID`):
  - Zero `ca-pub-XXXX` strings exist in built HTML or `Base.astro` / `AdSlot.astro`.
  - Zero requests to `pagead2.googlesyndication.com` occur.
  - All `<AdSlot>` elements stay `data-ad-state="empty"` (`display: none`).
  - `/ads.txt` returns `404 Not Found` (fail-closed).
  - All `/go/<slug>` routes return `404` and zero affiliate cards render on platform pages.
- With test env (`ADSENSE_PUBLISHER_ID=ca-pub-1234567890123456`):
  - `worker.fetch` on `/ads.txt` returns `200 OK` with `google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0`.
- Footer on every page includes a prominent link to `https://github.com/nasa1024/zhaoyaojing` naming AGPL-3.0; `docs/ops/agpl-compliance-checklist.md` is complete.
- `npm run test:worker`, `npm run check:worker`, `consent-ads.spec.js`, `impact-consent.spec.js`, and `legal-trust.spec.js` all pass.

### Risks

- **Accidental live placeholder ID:** Mitigated by strict regex validation (`/^(?:ca-)?pub-\d{16}$/` and `/^\d{8,14}$/`) plus unit tests confirming `ca-pub-XXXXXXXXXXXXXXXX` fails closed.
- **EEA GDPR/Consent Mode violation:** AdSense script must remain ordered *after* the Consent Mode v2 default-deny block in `Base.astro`; verify in `consent-ads.spec.js`.

---

## Item 8: General Consistency, Test Updates & Verification Commands

### Cross-Cutting Consistency Checks

- **Content Registries (`web/src/data/content/tools.json`, `platforms.json`, `articles.json`):** Every changed or newly created priority page must have exact matching `title`, `description`, `canonical`, `updatedAt`, and valid `internalLinks` so `web/scripts/seo-qa.mjs` passes with 0 failures.
- **Sitemap & Freshness Sync (`web/src/data/sitemap-lastmod.json` + JSON-LD `dateModified`):** Every page modified in Items 1–5 must have matching `sitemap-lastmod.json` (or registry `updatedAt`) and JSON-LD `dateModified`, because `seo-qa.mjs` strictly fails on mismatches or future dates.
- **Hreflang Reciprocity:**
  - `/zh-TW/`, `/ja/`, `/en/`: 9-locale full set (`x-default -> /en/`).
  - `/en/ai-video-detector/` <-> `/es/detector-de-videos-ia/`: 2-locale set (`x-default -> /en/ai-video-detector/`).
  - `/en/platforms/comfyui/`: `indexableLangsForPlatform('comfyui')` (all 9 locales, `x-default -> /en/platforms/comfyui/`).
  - `/blog/what-is-c2pa/` <-> `/zh-TW/blog/what-is-c2pa/` (and 7 other locales): full 9-locale set (`x-default -> /en/blog/what-is-c2pa/`).
  - `/<lang>/blog/metadata-vs-ai-classifier-detection/`: 3-locale set (`en`, `zh-TW`, `ja`, `x-default -> /en/blog/metadata-vs-ai-classifier-detection/`).
- **Post-Build Pipeline (`npm run build`):** Automatically runs `astro build` -> `minify-public-assets.mjs` -> `localize-tool-links.mjs` -> `build-llms.mjs` -> `seo-qa.mjs`. Check `minify-public-assets.mjs` if any new JS file is added under `web/public/scripts/` (if we keep share-link logic inside existing `web/public/scripts/receipt.js`, it is already covered automatically!).

### Test Suite Updates Map

| Test File | Updates Needed |
| --- | --- |
| `web/tests/p0-semrush-optimizations.spec.js` | Assert `/zh-TW/` and `/ja/` homepages contain zero links to `noindex` platform shells |
| `web/tests/seo-intent-ownership.spec.js` | Update `/en/ai-video-detector/` expected title + frame-analysis copy assertions; update `/en/platforms/comfyui/` title, H1, first-screen `#tool-file-input`, and live sample extraction |
| `web/tests/seo-priority.spec.js` | Update ComfyUI H1 assertion to `'ComfyUI Metadata Viewer'` while preserving `'not camera EXIF'` lead check |
| `web/tests/technical-seo.spec.js` | Add `/blog/what-is-c2pa/` <-> `/zh-TW/blog/what-is-c2pa/` self-canonical, reciprocal hreflang, and zh-CN `/tools/c2pa-validator/` CTA check |
| `web/tests/metadata-vs-classifier-article.spec.js` *(new)* | Verify `en`/`zh-TW`/`ja` rendering, reciprocal hreflang, sitemap inclusion, blog index listing, and honest comparison table |
| `web/tests/receipt.spec.js` | Add unit/browser tests for `encodeShareReceipt` / `decodeShareReceipt`, PII omission, and malformed `#receipt=` safety |
| `web/tests/history-controls.spec.js` | Test `#history-export-csv`, `#history-export-json`, per-row PNG/JSON/share actions, and empty-state disabling |
| `web/tests/i18n-coverage.spec.js` | Add all new receipt/share/history export keys to `CRITICAL_KEYS` across all 9 languages |
| `web/tests/worker.test.js` | Test `/ads.txt` configured, placeholder-rejected, unset (404), `HEAD`, `POST` (405), and `ADS_TXT_EXTRA_LINES` |
| `web/tests/consent-ads.spec.js` | Confirm zero AdSense requests when `PUBLIC_ADSENSE_CLIENT` is unset and `#tool-inspector` on `/en/platforms/comfyui/` has zero `.ad-slot` |
| `web/tests/legal-trust.spec.js` | Verify prominent AGPL-3.0 source-code link in footer and About page |

### Verification Commands (from `AGENTS.md`)

Run from `web/` (required for all web/Worker changes in this plan):

```bash
cd web
npm ci
npm run lint
npm run format:check
npm run check
npm run build
npm run test:worker
npm run check:worker
npm run test:market-report
npm test
```

Run from repository root (only if any Rust file is touched — none planned in Items 1–8, included for completeness):

```bash
cargo fmt -- --check
cargo clippy --all-targets -- -D warnings
cargo clippy --target wasm32-unknown-unknown --lib -- -D warnings
cargo test --lib --bins --test attribution --test audio_detection --test audio_id3 --test large_media_perf
cargo build --release
cargo publish --dry-run --locked
```

---

## Ordered Implementation Checklist

Execute in 5 incremental, independently testable PRs/phases to minimize risk and isolate SEO impact:

- [ ] **Phase 1 — Diagnosis & Crawl-Equity Hygiene (Item 1)**
  1. Write `docs/ops/2027-01-traffic-drop-diagnosis.md` (facts vs hypotheses + owner checklist).
  2. Filter `noindex`/redirected platform links out of `PlatformFingerprint.astro` and `LocalizedContentPage.astro`.
  3. Remove duplicate `market-analytics.js` script tag in `MarketHomePage.astro`.
  4. Update `p0-semrush-optimizations.spec.js` and run full `web/` verification.
  5. Owner executes non-code checks (Cloudflare Bot Fight/WAF logs, GSC Crawl Stats/Sitemaps, GitHub `production` deploy secrets).
- [ ] **Phase 2 — High-ROI SERP CTR & Landing-Page Upgrades (Items 2, 3, 4)**
  1. Extract `PngInspectorWidget.astro`; update `/en/platforms/comfyui/` title, H1, description, first-screen upload widget, `platforms.json`, and tests.
  2. Update `/en/ai-video-detector/` title, description, accurate native-canvas/ffmpeg.wasm frame-watermark copy, 3-way comparison table, stale URL-paste FAQ, internal links, `tools.json`, and tests.
  3. Update `/blog/what-is-c2pa/` (zh-CN) title, description, above-the-fold `/tools/c2pa-validator/` CTA, `blog/index.astro`, `articles.json`, `sitemap-lastmod.json`, and `technical-seo.spec.js`.
  4. Run full `web/` verification (`lint`, `format:check`, `check`, `build`, `test:worker`, `check:worker`, `test`).
- [ ] **Phase 3 — Differentiated Evergreen Content (Item 5)**
  1. Author `web/src/data/metadata-vs-classifier-guide.js` (`en`, `zh-TW`, `ja`) and `web/src/pages/[lang]/blog/metadata-vs-ai-classifier-detection.astro`.
  2. Register in `articles.json`, `sitemap-lastmod.json`, `LocalizedBlogIndexPage.astro` (`en`, `zh-TW`), `LocalizedContentPage.astro` (`ja`), and add internal links from homepages, `/en/ai-video-detector/`, `/en/blog/synthid-detector/`, and `/ja/ai-illust-checker/` (related links only).
  3. Add `web/tests/metadata-vs-classifier-article.spec.js` and run full `web/` verification.
- [ ] **Phase 4 — Retention & Local Export/Share (Item 6)**
  1. Add `encodeShareReceipt` / `decodeShareReceipt` + `Copy share link` button in `web/public/scripts/receipt.js`, read-only shared view in `render.js`, and `#receipt=` bootstrap in `detect.js`.
  2. Add `#history-export-csv` / `#history-export-json` in `Detector.astro` + per-row PNG/JSON/Share buttons in `history.js` (reusing `batch-export.js` and `receipt.js`).
  3. Add `@media print` PDF styling in `web/public/style.css` and all 9-locale keys in `web/public/scripts/i18n.js`.
  4. Update `receipt.spec.js`, `history-controls.spec.js`, and `i18n-coverage.spec.js`; run full `web/` verification.
- [ ] **Phase 5 — Monetization Readiness & AGPL Compliance (Item 7)**
  1. Add `web/src/config/monetization.js`, wire conditional AdSense into `Base.astro` and `AdSlot.astro`, and wire `vars.PUBLIC_ADSENSE_*` in `.github/workflows/deploy-web.yml`.
  2. Add `adsTxtResponse` in `web/worker.js`, document `ADSENSE_PUBLISHER_ID` TODO in `wrangler.toml` & `docs/seo/ad-placement.md`, and add unit tests in `web/tests/worker.test.js`.
  3. Add `web/src/data/platform-affiliates.js` (all `enabled: false`) + `PlatformAffiliateCard.astro` mounted in `EnglishIntentPlatformPage.astro` and `LocalizedContentPage.astro`; update `docs/seo/impact-affiliate-setup.md`.
  4. Write `docs/ops/agpl-compliance-checklist.md`; add prominent AGPL-3.0 source link to `Base.astro` footer and explicit AGPL-3.0 attribution in `LegalTrustPages.astro` & `about.astro`; update `legal-trust.spec.js` and `consent-ads.spec.js`.
  5. Run full `web/` verification.

---

## Recommended Extras (High-Leverage Follow-Ups Spotted in Code)

1. **Localize `SampleExperience.astro` and `LatestExperiments.astro` sample copy for `zh-TW` / `ja` / `ko` / `de`:** Currently `web/public/data/samples.json` and `experiments.json` render ~500+ words of untranslated English on every non-English homepage, diluting locale signals. Adding optional `i18n` overrides per locale in those JSON files will make `/zh-TW/` and `/ja/` 100% native-language end-to-end.
2. **Fix the stale URL-paste FAQ on `/es/detector-de-videos-ia/` too:** `web/src/pages/es/detector-de-videos-ia.astro` (lines 111–114) has the same outdated *"¿Puedo pegar un enlace en lugar de subir el archivo? -> No"* answer as `/en/ai-video-detector/` after `#url-fetch-form` shipped.
3. **Add `<AdSlot placement="after-methodology" lang={lang} />` parity to `MarketHomePage.astro`:** `/en/` and `/de/` are the highest-RPM markets, yet `MarketHomePage.astro` currently omits the `after-methodology` ad slot that `index.astro` already has (stays `data-ad-state="empty"` / invisible until AdSense is approved).
4. **Submit updated & new URLs via existing `web/scripts/indexnow-submit.mjs` after deploy:** Accelerates Bing, DuckDuckGo, Yandex, and Naver (relevant for `ko` traffic!) re-crawling of `/en/ai-video-detector/`, `/en/platforms/comfyui/`, `/blog/what-is-c2pa/`, and the 3 new Item 5 articles.
5. **Schedule 14-day (2027-01-15) and 28-day (2027-01-29) GSC review checkpoints in `docs/ops/`:** Track `/ja/ai-illust-checker/` recovery post-`1754ac8`, `/zh-TW/` + `/ja/` + `/en/` homepage trend post-`PlatformFingerprint` fix, and CTR/position changes on `/en/ai-video-detector/`, `/en/platforms/comfyui/`, and `/blog/what-is-c2pa/`.
6. **Separate maintenance PR — clean up duplicate `web/pkg/` vs `web/public/pkg/`:** The repo currently contains both `web/pkg/` and `web/public/pkg/` with compiled `.wasm` artifacts; auditing whether `web/pkg/` is still needed (outside this SEO plan) will reduce repo bloat and prevent AGPL/WASM version drift.
