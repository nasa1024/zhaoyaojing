# January 2027 search review checkpoints

Two reviews: **2027-01-15** (14 days) and **2027-01-29** (28 days). They answer two questions: did
the December drop reverse, and did the January page changes help? Background is in
[`2027-01-traffic-drop-diagnosis.md`](2027-01-traffic-drop-diagnosis.md).

- [ ] **First, write down the production deploy date: ____________.** The January changes start to
      count on that day, not on 01-01. If it is later than 01-05, move both reviews by the same
      number of days. The 12-30 Japanese fix (`1754ac8`) has its own deploy date: ____________.

## How to measure

- GSC property `sc-domain:aicheck365.com`, search type Web, final data only (it lags 2–3 days).
- 01-15 review: 2027-01-01 to 01-12. 01-29 review: 2027-01-13 to 01-26.
- Compare **per-day** figures, because the windows differ in length.
- Use impressions and position first. Most of these pages get fewer than 20 clicks per window, so
  their CTR moves a lot by chance; do not act on CTR below about 200 impressions.
- Judge the site by top-10 impressions and clicks, not by average position, which long-tail queries
  distort.

## Baseline (GSC, pulled 2027-01-01)

"Before" is 12-05 to 12-18 (14 days). "After" is 12-19 to 12-29 (11 days of final data).

| Page | Before: impr/day, clicks/day, position | After: impr/day, clicks/day, position |
| --- | --- | --- |
| Whole site | 579, 29.7, – | 328, 14.5, – |
| `/zh-TW/` | 30.6, 5.0, 4.8 | 32.6, 3.2, 5.1 |
| `/ja/` | 14.4, 1.7, 8.6 | 12.0, 0.3, 7.3 |
| `/en/` | 5.1, 0.6, 10.0 | 3.9, 0.4, 8.8 |
| `/ko/` | 35.2, 3.4, 5.6 | 20.3, 1.3, 6.8 |
| `/de/` | 33.1, 2.8, 7.1 | 21.5, 1.4, 7.6 |
| `/ja/ai-illust-checker/` | 40.0, 1.8, 8.6 | 7.5, 0.6, 15.3 |
| `/ja/ai-image-checker/` | 3.2, 0.1, 12.1 | 2.9, 0.3, 12.2 |
| `/en/ai-video-detector/` | 58.9, 4.4, 12.8 | 49.1, 2.1, 16.8 |
| `/en/platforms/comfyui/` | 23.7, 0.5, 10.1 | 17.7, 0.2, 8.1 |
| `/blog/what-is-c2pa/` (zh-CN) | 233 impressions and 0 clicks over the plan's 28-day window | not pulled separately |
| `/zh-TW/blog/what-is-c2pa/` | 22.0, 0.4, 13.1 | 7.5, 0.5, 5.8 |
| `/{en,zh-TW,ja}/blog/metadata-vs-ai-classifier-detection/` | new | new |

## 2027-01-15

- [ ] **Site:** 450+ impressions per day means the holiday explanation is holding. Below 350 means it
      is not; do the Cloudflare and crawl-stats checks in the diagnosis document that day if they are
      still open.
- [ ] **`/ja/ai-illust-checker/`:** record only. Do not change its title or H1 before 2027-01-20.
- [ ] **New and changed URLs:** inspect `/en/ai-video-detector/`, `/en/platforms/comfyui/`,
      `/blog/what-is-c2pa/` and the three new articles. Each should be indexed, with a crawl date
      after the deploy and the new title in the result. If one has not been crawled, request
      indexing once.
- [ ] **Titles:** search for each changed page and note whether Google shows our title or rewrites
      it. `/en/ai-video-detector/` is 78 characters, so the end will probably be cut off.
- [ ] No other edits. Two weeks is too short to judge rankings.

## 2027-01-29

| Page | Working | Not working | Then |
| --- | --- | --- | --- |
| Whole site | 500+ impressions and 24+ clicks per day | under 400 impressions per day | Compare queries with the "Before" window and list the ones that lost position, not only volume |
| `/ja/ai-illust-checker/` | 25+ impressions per day, position 10 or better | under 12 per day | Check whether `/ja/ai-image-checker/` now ranks for the illustration queries. If so, merge the two; if not, rewrite the page content |
| `/zh-TW/`, `/ja/` | clicks per day back to 80% of "Before" | impressions are back but clicks are not | The 12-30 homepage titles are the likely cause; compare CTR for the top five queries |
| `/en/ai-video-detector/` | position 13 or better, CTR 6%+ | position is back but CTR stays under 5% | Shorten the title so the part that matters is not cut off |
| `/en/platforms/comfyui/` | CTR 3%+ at a similar position | CTR stays near 1–2% | Titles were changed in November and again now; stop editing them and look at who outranks the page |
| `/blog/what-is-c2pa/` | at least 1% CTR | 0 clicks after 200+ impressions | Check in Baidu and Google which results appear above it before editing again |
| New comparison articles | indexed, impressions for "metadata vs classifier" style queries | not indexed | Add internal links from the image checker pages |

Also check in GA4, filtered to hostname `www.aicheck365.com`: `analysis_completed` on
`/en/platforms/comfyui/`. The page had no upload tool before this change, so any number is new.

## Record

| Date | Finding | Decision |
| --- | --- | --- |
| 2027-01-15 | | |
| 2027-01-29 | | |
