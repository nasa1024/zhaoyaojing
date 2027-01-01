# December 2026 traffic drop: diagnosis

Written 2027-01-01. Traffic numbers come from the Google Search Console review recorded in
[`2027-01-seo-growth-plan.md`](2027-01-seo-growth-plan.md). Repository findings were checked again
against `git log` and the built site while implementing the plan.

**Short version:** two separate drops. `/ja/ai-illust-checker/` fell first (12-15), most likely
because a second Japanese checker page started competing with it. The whole site fell from 12-19, in
every main country at once, with no code change on `main` in the days before it. Seasonality or a
search-side change fits that pattern best, but a bot-protection block has not been ruled out and
only the owner can check it.

## 1. Verified facts

### Search Console

| Metric | Before | After |
| --- | --- | --- |
| Clicks, 28 days vs the 28 days before | 742 | 599 |
| Clicks per day | 30 / 24 / 29 / 22 (12-15 to 12-18) | 12 on 12-19, then mostly 10–23 |
| Impressions per day | about 400–650 | about 215–320 after 12-24 |
| Clicks by country (before 12-19 vs the 12 days after) | twn 112, jpn 94, kor 83, deu 56, usa 29 | twn 46, kor 26, jpn 23, deu 19, usa 4 |
| Brand query `aicheck365`, impressions | 8 / 14 | 2 / 4, with a better average position |
| `/ja/ai-illust-checker/`, impressions per day | about 30–86 until 12-14, position about 8 | 4–16 from 12-15, position 10–24 |

The country periods are not equally long, so compare the shape and not the totals: every market
fell, none held.

### Live site, 2027-01-01

- `/zh-TW/`, `/ja/`, `/en/` and `/ja/ai-illust-checker/` return 200 with `index, follow` and a
  self-canonical. The three homepages carry the full nine-language hreflang set.
- All four are in `sitemap-0.xml`. URL inspection reports "Submitted and indexed", the Google
  canonical equals ours, and the last crawl was 2026-12-30.
- Cloudflare answers some non-browser requests from some networks with `403 "Just a moment"`.

### Repository timeline

| Date | Event |
| --- | --- |
| 2026-12-10 23:06 +0800 | `1c3796e`: 50 localized platform pages set to `noindex, follow`, 20 redirected; `/ja/ai-image-checker/` added and linked from `/ja/` |
| 12-11 to 12-21 | No commits on `main` |
| 12-15 | `/ja/ai-illust-checker/` drops |
| 12-19 | Site-wide drop starts |
| 12-22 11:28 +0800 | `568005a`: next commit on `main` |
| 12-28 | `16f72bd`: `deploy-web.yml` added; earlier deploys were not run by this workflow |
| 12-30 | `1754ac8`: Japanese page overlap reduced, homepage titles for zh-TW/ja/ko/de rewritten |
| 12-31 | `269e65a`: deploy step skipped with a warning when Cloudflare secrets are missing |

### Site issues found, and what this change does

| Issue | Status |
| --- | --- |
| Homepage capsules linked to `noindex` guides: 8 of 10 on `/zh-TW/`, 4 of 10 on `/ja/`, similar on ko/de/fr/es/pt-BR | Fixed in `PlatformFingerprint.astro` |
| Localized `/platforms/` hubs, platform pages and About pages linked to the same guides | Fixed; hubs now link to the full English guide instead |
| `/zh-TW/platforms/imagen/` is indexable but had no homepage link | Fixed |
| Sample and experiment blocks were in English on every homepage | Localized for zh-TW, ja, ko and de |
| `market-analytics.js` was included twice on `/en/` and `/de/` | Removed. Browsers run the same module once, so this never double-counted events |

These issues predate the drop or arrived with `1c3796e`. None is proven to have caused it.

## 2. Hypotheses, most likely first

These are explanations, not findings.

1. **Two Japanese pages competing (likely; explains 12-15 on `/ja/ai-illust-checker/` only).**
   `1c3796e` published `/ja/ai-image-checker/` with overlapping wording and linked it from `/ja/`
   five days before the drop. `1754ac8` separated the two on 12-30.
   *Supported if* the illustration page recovers by the 28-day checkpoint with no further edits.
2. **Holiday season or a search-side change (likely; explains 12-19 onwards).** All five markets
   fell together, and brand impressions fell while brand position improved, which points to less
   searching and not to lost rankings.
   *Supported if* impressions return in January without changes. *Weakened if* non-brand positions
   also fell, or GSC crawl stats show errors.
3. **Pruning plus leftover links (possible contributor, mostly zh-TW and ja).** 70 pages left the
   index within days while homepages kept linking to them.
   *Supported if* the lost impressions belong to the pruned URLs. Filter GSC by `/platforms/`.
4. **Bot protection blocking crawlers (unverified).** A challenge that sometimes reaches Googlebot
   would hit every country at once. The 12-30 crawl succeeded, so a permanent block is ruled out; an
   intermittent one is not.
5. **Fixes not live (unverified; cannot explain the drop, but would delay recovery).** If the GitHub
   `production` secrets are missing, `1754ac8` may not have been deployed by the workflow.

## 3. Owner checks (cannot be done from the repository)

- [ ] **Cloudflare → Security → Events, 12-10 to 12-31.** Filter for challenged or blocked requests
      from verified bots: Googlebot, Bingbot, Applebot, GPTBot, OAI-SearchBot, ChatGPT-User,
      ClaudeBot, PerplexityBot. If any appear, exempt verified bots in Bot Fight Mode or the WAF rule.
- [ ] **GSC → Settings → Crawl stats, December.** Look for 403/5xx responses or a fall in crawl
      requests between 12-10 and 12-24.
- [ ] **GSC → Indexing → Pages, Manual actions, Security issues.** The pruned guides should sit under
      "Excluded by noindex" and "Page with redirect", with no homepage among them.
- [ ] **GSC → Sitemaps.** `sitemap-index.xml` should be submitted and read after 12-30. Inspection of
      `/en/ai-video-detector/` showed no referring sitemap although the URL is listed.
- [ ] **GSC → Performance, 12-05 to 12-18 vs 12-19 to 12-31, by page.** This separates hypotheses 2
      and 3.
- [ ] **GitHub Actions → Deploy Web Worker, and Cloudflare → Workers → Deployments.** Record when
      `1c3796e` and `1754ac8` went live. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to the
      `production` environment if they are missing.

Leave the title and H1 of `/ja/ai-illust-checker/` alone until at least 2027-01-20, otherwise the
12-30 fix cannot be judged. Dates and thresholds for the follow-up are in
[`2027-01-review-checkpoints.md`](2027-01-review-checkpoints.md).
