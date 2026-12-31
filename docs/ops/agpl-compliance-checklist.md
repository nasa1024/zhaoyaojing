# AGPL-3.0 checklist for running and monetizing AICheck365

AICheck365 is a modified version of [`MatrixA/aicheck`](https://github.com/MatrixA/aicheck) and is
licensed under the GNU AGPL-3.0. This is a working checklist, not legal advice. The authoritative
text is <https://www.gnu.org/licenses/agpl-3.0.html>.

**Short version:** ads, affiliate links, sponsorship and paid services are all allowed. In return,
everyone who uses the site must be able to get the source code of the version that is running.

## Open items for the owner

- [ ] **Add the full license text.** `LICENSE` and `web/public/pkg/LICENSE` contain only the 18-line
      notice, not the AGPL-3.0 itself. Section 4 asks you to give recipients a copy of the license.
      The upstream repository has the same gap, and GitHub shows the license as "Other" because of
      it. Fix: put the text of <https://www.gnu.org/licenses/agpl-3.0.txt> in `LICENSE`, move the
      copyright lines to a `NOTICE` file or keep them above the text, and copy both to
      `web/public/pkg/`. This change was left to the owner because it edits the license file.
- [ ] **Keep the deployed version public.** Confirm that production is always built from a commit on
      the public `main` branch.
- [ ] **Decide on the FFmpeg credit.** The video fallback downloads `@ffmpeg/core` from a public CDN.
      That package is `GPL-2.0-or-later`; the `@ffmpeg/ffmpeg` wrapper is MIT. AICheck365 does not
      host the core file. If you ever serve it from this domain, you also have to offer its license
      and source.

## What the license asks for, and where it stands

| Section | Requirement | Status |
| --- | --- | --- |
| 13, network use | Users who interact with a modified version over a network must be prominently offered its Corresponding Source, free of charge | "Source Code (AGPL-3.0)" in the footer of every page links to `https://github.com/nasa1024/zhaoyaojing`; the About page names the license in all nine languages |
| 6, object code | The site sends compiled WebAssembly to browsers, which is distribution of object code, so its source must be available too | Rust source is in `src/`; the same repository link covers it. Rebuild and commit `web/public/pkg/` together with the Rust change it came from |
| 5, modified versions | Say that the work was modified and give a date; license the whole work under the AGPL | `LICENSE` carries `Copyright (c) 2026 nasa1024 (modifications and additions)`; Git history shows the dates |
| 4 and 5, notices | Keep upstream copyright notices and give recipients the license | Notices are kept; the full text is missing, see above |
| 10, no extra restrictions | Terms of Service may not take away rights the AGPL grants | The terms only forbid copying that breaks the license or the law. Keep it that way |

"Corresponding Source" covers everything needed to build and run the site: Rust `src/`, `web/src/`,
`web/public/`, `web/worker.js`, `web/affiliate-links.js`, `wrangler.toml`, the lockfiles and the build
scripts.

## What you may do

- Show AdSense or other ads, earn affiliate commission, take sponsors, sell paid services or support.
- Keep secrets private. API tokens and partner links are deployment data, not source code:
  `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `AFFILIATE_LINKS_JSON` stay in GitHub or
  Cloudflare secrets. The AdSense publisher ID is public anyway, because `/ads.txt` shows it.
- Keep the name and logo to yourself. The AGPL covers copyright; it does not hand over trademarks.

## What you may not do

- Run a modified version in production while its source is private. This includes a "pro" feature
  added to this codebase and served from the same site.
- Relicense the code as closed source. Parts of it belong to MatrixA, so that needs their agreement.
- Remove the source link from the footer, or hide it behind a login or payment.

## Before each deploy

- [ ] The commit being deployed is pushed to the public repository.
- [ ] If anything in `src/` that affects the browser build changed, `web/public/pkg/` was rebuilt in
      the same change.
- [ ] The footer link works without signing in.
- [ ] No secret is in the diff.
