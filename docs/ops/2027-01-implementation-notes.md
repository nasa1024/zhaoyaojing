# January 2027 SEO plan: implementation notes

Implements [`2027-01-seo-growth-plan.md`](2027-01-seo-growth-plan.md) on `ops/seo-growth-2027-01`.
Written 2027-01-01. Nothing is committed or deployed yet.

**Result:** Items 1–8 and extras 1, 2, 3 and 5 are done, and all checks pass. Extra 4 (IndexNow) and
extra 6 (`pkg` cleanup) were not run, as instructed.

## Decisions for the owner

1. **The visible corner watermark check never runs on videos.** The plan says sampled frames are
   checked for visible corner marks and for DWT-DCT. Frames are extracted at 320×180, but the engine
   skips the corner check when either side is under 200 px (`VISIBLE_MIN_DIM`,
   `src/watermark_core.rs`). In a direct test the same mark was found at 320×200 and missed at
   320×180. Only the DWT-DCT check runs.
   - All site copy that promised the corner check now mentions only the invisible one: the
     methodology page and shared locale text in every language, the video articles, and the Sora,
     Runway and Kling guides. These are one-phrase corrections, so page dates were not changed.
   - The engine and frame size are unchanged: larger frames cost memory and may add false positives.
     **If you want corner marks detected in the browser, raise the frame size and test it with real
     videos first.** This matters most for Chinese platforms, whose AI label is a corner mark.
2. **`LICENSE` is only the 18-line notice, not the AGPL text.** See the open items in
   [`agpl-compliance-checklist.md`](agpl-compliance-checklist.md).
3. **AdSense and affiliate accounts.** Every ID is still a `TODO(owner)`. Steps are in
   [`ad-placement.md`](../seo/ad-placement.md) and
   [`impact-affiliate-setup.md`](../seo/impact-affiliate-setup.md). The privacy policy and terms say
   AdSense is off, so they must change on the day it goes live.
4. **Hive may be renaming.** Its moderation site showed a "Hive is now Deploy" banner on 2027-01-01.
   The new articles still say Hive, as its documentation does.
5. **Drop diagnosis.** The Cloudflare, GSC and deploy checks in
   [`2027-01-traffic-drop-diagnosis.md`](2027-01-traffic-drop-diagnosis.md) need your logins.

## Status

| Item | Status | What changed |
| --- | --- | --- |
| 1. Traffic drop | Done | Diagnosis document. Homepages, platform hubs and About pages no longer link to `noindex` guides. Duplicate analytics script removed |
| 2. `/en/ai-video-detector/` | Done | Exact title, matching H1, accurate frame-check copy, method comparison, URL-paste FAQ, internal links |
| 3. `/en/platforms/comfyui/` | Done | Exact title, matching H1, PNG upload tool on the first screen (checked at 1280×800 and 390×844) |
| 4. `/blog/what-is-c2pa/` | Done | New title, description and H1; validator links at the top and bottom. Canonical and hreflang were already correct |
| 5. Metadata vs classifier article | Done | en, zh-TW and ja, with hreflang, sitemap, blog index and links from related pages |
| 6. History export and share link | Done | CSV/JSON export, per-row actions, `#receipt=` links, print layout, nine languages |
| 7. Monetization and AGPL | Done, all off | AdSense settings, `/ads.txt`, affiliate cards, source link in the footer, AGPL named on all About pages |
| 8. Consistency and tests | Done | See Verification |
| Extra 1. Sample copy | Done | zh-TW, ja, ko, de. zh-CN, fr, es and pt-BR still show English, as the plan did not include them |
| Extra 2. Spanish FAQ | Done | Also corrected the frame-check copy on that page |
| Extra 3. Ad slot | Done | `after-methodology` on `/en/` and `/de/`, hidden while AdSense is off |
| Extra 4. IndexNow | Skipped | Told not to run it |
| Extra 5. Review checkpoints | Done | [`2027-01-review-checkpoints.md`](2027-01-review-checkpoints.md), with a per-page baseline from GSC |
| Extra 6. `pkg` cleanup | Skipped | Told not to do it |

## Title decision for `/en/ai-video-detector/`

The requested title is 78 characters, and `normalizeMetaTitle` removes ` | AICheck365` above 70.
Raising the limit to 80 would also have retitled every other page between 71 and 80 characters. The
title is instead listed in `web/src/data/verbatim-meta-titles.js`, which `Base.astro` and
`seo-qa.mjs` both read. A comparison of all built titles before and after shows only the three
intended pages changed, plus the three new articles. Google will probably cut the end of a title this
long.

`/ja/ai-illust-checker/` keeps its title and H1. It gained one related link and nothing else.

## Share links

- The link contains: file name (80 characters at most), check date, result level, signature state,
  tool, distribution and origin labels, signal count, and the heuristic and expired flags. It has no
  GPS, prompts, raw metadata or image data, and nothing is uploaded.
- **The file name is visible to whoever gets the link**, as the plan specified, so that the recipient
  knows which file was checked. A note next to the share buttons says so in all nine languages.
- Malformed, oversized or contradictory links are rejected and the normal page loads.
- The shared view says it is a summary from a link and not a new check, because anyone can edit a
  link.
- Not in the plan: a small script removes `#receipt=` from the address bar before analytics or ad
  scripts run, so they cannot read it. It is kept in `history.state`, so reload still works.

## Other differences from the plan

- Sample translations are in `web/src/data/sample-copy-i18n.js` and not in the public JSON files, so
  browsers do not download them.
- `@media print` already existed; it was extended.
- The history export buttons have no `data-i18n`. For up to 8 days after a deploy a browser can hold
  an old `i18n.js`, which would show raw keys. Five old/new script combinations were tested: no
  errors, and new controls stay hidden when their labels are missing.
- The second button on `/en/` now leads to the video detector instead of the tools page.
- `ADSENSE_PUBLISHER_ID` belongs in `wrangler.toml`, because a deploy removes plain variables set only
  in the Cloudflare dashboard.
- AdSense units hidden at the current screen width are removed instead of requested, which avoids a
  known AdSense error.
- Affiliate cards cover the two templates named in the plan. The Simplified Chinese guides are
  separate pages and have no card slot.
- All About pages now name the license and are dated 2027-01-01.
- Correcting the corner-watermark claim outside the pages named in the plan.

## Known leftovers

- No indexable page links to a `noindex` guide from its body any more (102 pages did before this work).
- Several sample certificates expire during 2027. The affected samples will then show level D.
- Not included in the comparison because their claims could not be checked: isthisvideoreal, FauxLens,
  Winston AI, Sightengine. `synthid.com` could not be read either; SynthID facts reuse the sources of
  the existing SynthID article.

## Verification

First implementation round, run from `web/` on 2027-01-01. The current results are in
[Review round 2 fixes](#review-round-2-fixes).

| Command | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run format:check` | Pass |
| `npm run check` | 193 files, 0 errors, 0 warnings |
| `npm run build` | Pass; SEO QA passed for 280 pages and 108 registered pages |
| `npm run test:worker` | 84 passed |
| `npm run check:worker` | Pass (dry run) |
| `npm run test:market-report` | 3 passed |
| `npm test` | 277 passed (257 before this work) |

Also checked by hand:

- A temporary build with test IDs showed that AdSense loads after the consent defaults, that only
  configured slots become active, and that the Firefly card appears on its five language pages.
  The default build contains no publisher ID, ad script or partner card.
- Screenshots of the ComfyUI and C2PA first screens, the new article, the shared view, history rows,
  print layout, affiliate card and footer.

The Rust checks were not run, because no Rust or WebAssembly file changed.

## Files

New:

- `web/src/config/monetization.js`
- `web/src/components/PlatformAffiliateCard.astro`, `web/src/components/tools/PngInspectorWidget.astro`
- `web/src/data/`: `metadata-vs-classifier-guide.js`, `platform-affiliates.js`, `sample-copy-i18n.js`,
  `verbatim-meta-titles.js`
- `web/src/pages/[lang]/blog/metadata-vs-ai-classifier-detection.astro`
- `web/tests/metadata-vs-classifier-article.spec.js`
- `web/scripts/version-public-scripts.mjs`, `web/src/config/public-scripts.js`,
  `web/tests/script-versions.spec.js`, `web/tests/page-lang.js` (review round 2)
- `docs/ops/`: the diagnosis, review checkpoints, AGPL checklist and these notes

Changed:

- `.github/workflows/deploy-web.yml`
- `docs/seo/ad-placement.md`
- `docs/seo/impact-affiliate-setup.md`
- `web/public/scripts/i18n.js`
- `web/public/scripts/receipt.js`
- `web/public/scripts/render.js`
- `web/public/style.css`
- `web/scripts/seo-qa.mjs`
- `web/src/components/AdSlot.astro`
- `web/src/components/Detector.astro`
- `web/src/components/LatestExperiments.astro`
- `web/src/components/LegalTrustPages.astro`
- `web/src/components/LocalizedBlogIndexPage.astro`
- `web/src/components/LocalizedContentPage.astro`
- `web/src/components/MarketHomePage.astro`
- `web/src/components/PlatformFingerprint.astro`
- `web/src/components/SampleExperience.astro`
- `web/src/components/SynthIDDetectorArticle.astro`
- `web/src/components/seo/EnglishIntentPlatformPage.astro`
- `web/src/components/seo/EnglishPngParameterToolPage.astro`
- `web/src/data/content/articles.json`
- `web/src/data/content/platforms.json`
- `web/src/data/content/tools.json`
- `web/src/data/deepfake-video-guide.js`
- `web/src/data/localized-tools/de.json`, `ko.json` and `zh-TW.json`
- `web/src/data/site-chrome-i18n.js`
- `web/src/data/sitemap-lastmod.json`
- `web/src/layouts/Base.astro`
- `web/src/pages/about.astro`
- `web/src/pages/blog/how-to-detect-ai-videos.astro`
- `web/src/pages/blog/index.astro`
- `web/src/pages/blog/what-is-c2pa.astro`
- `web/src/pages/en/ai-video-detector.astro`
- `web/src/pages/es/detector-de-videos-ia.astro`
- `web/src/pages/index.astro`
- `web/src/pages/ja/ai-illust-checker.astro`
- `web/src/pages/methodology.astro`
- `web/src/pages/platforms/index.astro`
- `web/src/pages/platforms/kling.astro`
- `web/src/pages/platforms/runway.astro`
- `web/src/pages/platforms/sora.astro`
- `web/src/scripts/detect.js`
- `web/src/scripts/history.js`
- `web/src/scripts/tool-inspector.js`
- `web/astro.config.mjs`
- `web/tests/accessibility-keyboard.spec.js`, `active-view-state.spec.js`, `batch-export-copy.spec.js`,
  `frontend.spec.js` and `result-render.spec.js`
- `web/tests/consent-ads.spec.js`
- `web/tests/history-controls.spec.js`
- `web/tests/i18n-coverage.spec.js`
- `web/tests/legal-trust.spec.js`
- `web/tests/p0-semrush-optimizations.spec.js`
- `web/tests/receipt.spec.js`
- `web/tests/seo-intent-ownership.spec.js`
- `web/tests/seo-priority.spec.js`
- `web/tests/technical-seo.spec.js`
- `web/tests/worker.test.js`
- `web/worker.js`
- `wrangler.toml`

## Review round 1 fixes

All nine findings in the Codex review of the uncommitted diff were valid and are fixed.

| # | Finding | Fix |
| --- | --- | --- |
| 1 | Exports of a shared summary looked like real reports | PNG and text are titled `SHARED SUMMARY (NOT VERIFIED)`. The JSON has `source: "share_link"` and `verified: false`. Every export names the link as its source, says `Not checked here` instead of `Local browser only`, and carries a notice about editable links. The banner stays visible in print and PDF. Files are named `aicheck365-shared-summary` |
| 2 | History buttons could act on the wrong file | Entries have a stable ID, and view, delete, export and share all look it up. Entries saved earlier use their time, size and name as the key. The list refreshes when another tab changes it |
| 3 | Heuristic-only and expired results had the wrong shared headline | The shared view uses the same headline logic as a normal report. Tested for six different headlines in nine languages |
| 4 | Old reports were dated today | The time is fixed when the file is analyzed and used for receipt exports and share links, including when a report is reopened from the history. Retrying video frames keeps the original time. Dates are still in UTC. The CSV/JSON export of the whole history has no check date per file, only an export time in the JSON |
| 5 | Malformed links passed validation | State and date must be strings, the date must exist in the calendar, state B needs at least one signal, and a field conflict needs at least two. Validation finishes before the page changes |
| 6 | Frame analysis was described too absolutely | The en and es video pages and the three comparison articles now say: tried only when the first check finds no signal at all, up to three frames, typically at 25%, 50% and 75%, DWT-DCT only |
| 7 | `ads.txt` extra lines could contain placeholders | Google records need `pub-` plus 16 digits. Accounts made of `XXXX` or zeros are dropped for every network |
| 8 | Gemini's check was missing from the new article | New section in en, zh-TW and ja on what Gemini and SynthID Detector each cover, based on Google's help page and announcement, with the source linked |
| 9 | Nobody was told that the link contains the file name | The name stays, because the recipient needs to know which file was checked. A visible note sits by the share button in the report and above the history list, and screen readers announce it with each share button |

**Links to `noindex` guides:** all ten pages are fixed (11 links; the Korean Midjourney page had two).
Metadata tool pages now point to the image metadata guide, video tool pages to the Runway guide (de) or the
deepfake video guide (ko, zh-TW), the German video guide to Runway, and the Korean Midjourney page to
Firefly, which also signs its files. A new test covers these pages.

**For the owner:** Google's SynthID Detector announcement, updated on 2026-10-29, now names Apple as a
partner. The new article follows it. The existing SynthID article still says Apple is "soon", and a few
Chinese guides list only the four earlier partners. They were not changed, because `synthid.com` could not
be read to confirm that Apple is live.

### Verification

Run from `web/` on 2027-01-01, after the last source change.

| Command | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run format:check` | Pass |
| `npm run check` | 193 files, 0 errors, 0 warnings |
| `npm run build` | Pass; SEO QA passed for 280 pages and 108 registered pages |
| `npm run test:worker` | 85 passed |
| `npm run check:worker` | Pass (dry run) |
| `npm run test:market-report` | 3 passed |
| `npm test` | 282 passed, run as two parallel halves (142 and 140) against the build above |

Also checked: a scan of the built site found no body link from an indexable page to a `noindex` page, and
screenshots of the German history list, share note, shared view and exported PNG looked right.

The mixes of old and new cached scripts were not tested again after this round. The changes add no imports or
exports between `/scripts` files, the new arguments are optional, and the share note stays hidden when its
label is missing.

## Review round 2 fixes

All six findings in the second Codex review were valid and are fixed.

| # | Finding | Fix |
| --- | --- | --- |
| 1 | Old history entries with the same time, size and name could be mixed up | Entries without an ID get a unique one the first time the history is read, and it is saved. If the browser refuses to save, the same IDs are worked out again, so the buttons still work |
| 2 | Old and new cached scripts could run together | Every reference to a file in `/scripts/` now ends in `?v=<version>`, a hash of all public scripts. See below |
| 3 | Share links accepted contradictory results | A signed file whose manifest names an AI source can only be level A or D, and level A needs such a source. Unsigned files cannot carry manifest fields. A declared origin cannot come with level C or a heuristic-only result. All 8 bundled samples and 29 test fixtures were run through the real engine, and every result could still be shared |
| 4 | Links could be created that would not open | Creating and opening a link use the same checks and length limit. If a summary does not fit, for example with 1,000 signals, nothing is copied and the button shows "Copy failed" |
| 5 | All-zero AdSense IDs were accepted | Rejected for the publisher, client and ad slot IDs |
| 6 | Hive's C2PA output was described too broadly | en, zh-TW and ja now say it applies to images, and the answer adds that the documentation says nothing similar about video. The source link goes to the current page; the old address still worked, but only through a redirect |

A source type that is too long or has unusual characters is now shown as `…` in a shared summary. Before,
it was left out, which looked the same as a file without one.

### Script versions

- `web/scripts/version-public-scripts.mjs` runs in every production build. It changes the script tags and
  the imports between public scripts. The bundled detector and tool scripts get the version before
  bundling, because browsers keep those files permanently.
- The build fails if a reference has no version. A file loaded under two addresses would run twice, and
  the detector would not follow a language change.
- Changing any public script makes browsers download all of them again once.
- `style.css`, the other style sheets and `/pkg/` still have fixed addresses and are cached as before.

Checked with the site from `HEAD`, the new build and the cache headers used in production, reopening an
entry dated 2026-11-05:

| Situation | Result |
| --- | --- |
| Returning visitor with the old scripts in the browser cache | Only new scripts are used. Report and share link are dated 2026-11-05 |
| Page opened before the deploy that loads new scripts | No errors. It behaves like the old site, including today's date on reopened reports, until it is reloaded |
| New page, but the server still answers with the old `i18n.js` or `state.js` | No errors, correct dates. With the old `i18n.js` the row buttons stay hidden |
| New page, but the server still answers with the old `render.js` or `receipt.js` | No errors, but reopened reports show today's date. With the old `receipt.js`, row sharing says "Copy failed" |

The last two rows need a request to reach the previous version while a deploy is still spreading. That is
rare, but the browser could then keep the old file for up to 8 days. This was not changed.

### Tests

New tests cover identical old entries (view, share, delete, reload), a full browser storage, contradictory
links, 192 combinations of reports and all bundled samples that must open again after sharing, and pages that must never ask for an
unversioned script. Existing tests that intercept or import public scripts now use the versioned addresses.

### Verification

Run from `web/` on 2027-01-01, after the last source change.

| Command | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run format:check` | Pass |
| `npm run check` | 197 files, 0 errors, 0 warnings |
| `npm run build` | Pass; SEO QA passed for 280 pages and 108 registered pages |
| `npm run test:worker` | 85 passed |
| `npm run check:worker` | Pass (dry run) |
| `npm run test:market-report` | 3 passed |
| `npm test` | 286 passed, run as three parallel parts against the build above. One more test, for sharing the bundled samples, was added afterwards and passes with the rest of `receipt.spec.js` (14 passed) |

Two tests failed in earlier runs, and only the tests were changed:

- The new script version test waited for Google Analytics on a slow connection. It now blocks other sites.
- `mixed drop, duplicate skips, and busy-state drop` was already unreliable. Repeated 40 times under the
  same load, it failed 13 times on `HEAD` and 8 times here, because it dropped a file before the first
  progress message appeared. It now waits for that message, and 40 of 40 runs passed.

The Rust checks were not run, because no Rust or WebAssembly file changed.

## Review round 3 fixes

All four findings in the third Codex review were valid and are fixed.

| # | Finding | Fix |
| --- | --- | --- |
| 1 | With an old cached `style.css`, a printed report could include the names and results of other files checked in this browser | The print rules that hide the history, the upload card and the rest of the page are now inline in `Detector.astro`, so they always arrive with the page. The history is left out of every printout, also when no report is open and in browsers without `:has()` |
| 2 | A share link could pass the checks with "Open", a zero-width space and "AI", and then show "OpenAI" | Texts are cleaned first and the result is checked, both when a link is created and when it is opened. Invisible characters outside the Unicode control group, such as U+034F and Hangul fillers, are removed too |
| 3 | A shared summary could differ from the browser history entry | See below |
| 4 | The comparison article said that all WAV files get a spectrum check | en, zh-TW and ja now say uncompressed 16-bit PCM WAV with enough audio samples |

Look-alike letters, for example a Cyrillic "О" in "OpenAI", are still accepted in a share link. The summary
already says that anyone can edit such a link. Variation selectors are removed from shared file names, so
some emoji may look slightly different there.

### Shared summaries and browser history

- Back, forward and reload show the summary of that entry. If the entry has none, or its link is broken,
  the empty result card is shown.
- Links inside the page, such as "Check a file now" or the skip link, keep the summary on screen. For
  this, every page view stores a marker in `history.state`. The address does not change.
- The handler in `Base.astro` reads `history.state` instead of `event.state`. Both are the same during
  `popstate`, and the handler also serves `hashchange`, which has no state.
- Starting a check, or opening an item from the local history, removes the summary from the current entry.
  It does not come back after a reload, even if the check is cancelled.
- If the user goes back or forward during a check, the check continues. Its result replaces the summary of
  that entry. If the check is cancelled without a result, the summary of the entry is shown.
- Going back from an own result to an entry with a shared summary shows the summary. The own result is then
  only available in the local history, if saving is on.

`style.css` still has a fixed address. After a deploy, an old copy can still affect how a printout looks,
for example its colours in dark mode, but not which content it contains.

### Tests

- The print test uses the current style sheet with the print rules from before this branch, on four pages
  with the detector. It failed before the fix. The same check with the real `style.css` from `HEAD` on
  `/en/` also found no history in the printout.
- Eight invisible and bidi characters are each tested in a contradictory link, which must be rejected, and
  in a consistent one, which must open.
- Four tests cover back, forward and reload, links inside the page, starting a check or opening a history
  item, and going back during a check.

These ran in Chromium only.

### Verification

Run from `web/` on 2027-01-01, after the last source change.

| Command | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run format:check` | Pass |
| `npm run check` | 197 files, 0 errors, 0 warnings |
| `npm run build` | Pass; SEO QA passed for 280 pages and 108 registered pages |
| `npm run test:worker` | 85 passed |
| `npm run check:worker` | Pass (dry run) |
| `npm run test:market-report` | 3 passed |
| `npm test` | 293 passed, run as two parallel halves (147 and 146) against the build above |

The Rust checks were not run, because no Rust or WebAssembly file changed.
