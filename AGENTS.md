# AGENTS.md

This repository contains the `aicheck` Rust CLI/library (root) and the `aicheck365-web` Astro site and Cloudflare Worker (`web/`).

Run the checks below locally before committing or opening a pull request so local verification matches `.github/workflows/ci.yml`.

## Git Hooks Setup (Repository Root)

Enable the repository-managed pre-commit hook once per clone so staged Rust and `web/` changes are checked automatically before commit:

```bash
git config core.hooksPath .githooks
```

## Rust Checks (Repository Root)

Requires Rust 1.86+ with `rustfmt` and `clippy` components installed.

```bash
# Formatting check (CI: lint job)
cargo fmt -- --check

# Strict Clippy lint across library, binary, and test targets (CI: lint job)
cargo clippy --all-targets -- -D warnings

# Non-LFS test suite (CI: test (ubuntu-latest) job on PRs/pushes, test-macos on main pushes/weekly schedule)
# Git LFS fixtures (videos and most AI images) are not present on the remote,
# so CI runs only targets that use non-LFS fixtures.
cargo test --lib --bins --test attribution --test audio_detection --test audio_id3

# Release build verification (CI: test (ubuntu-latest) job)
cargo build --release
```

## Web Checks (`web/`)

Run these commands from the `web/` directory (matching the `web` job in `.github/workflows/ci.yml` and scripts in `web/package.json`):

```bash
cd web

# Install dependencies from lockfile
npm ci

# ESLint, Prettier format check, and Astro type/template diagnostics
npm run lint
npm run format:check
npm run check

# Build site, minify public assets, localize tool links, generate llms.txt, and run SEO QA
npm run build

# Run wasm engine, canonical-host Worker, tool-link localization, and llms.txt unit tests
npm run test:worker

# Run country performance report unit tests
npm run test:market-report

# Install Playwright Chromium browser and system dependencies (once per environment)
npx playwright install --with-deps chromium

# Run Playwright web regression tests
npm test
```

### Additional `web/package.json` Scripts

- `npm run dev` — Start the Astro development server.
- `npm run format` — Format `.astro`, `.js`, `.mjs`, and `.ts` files with Prettier.
- `npm run build:astro` — Run `astro build` without post-build asset/SEO steps.
- `npm run qa:seo` — Run `node scripts/seo-qa.mjs` against the built site.
- `npm run preview` — Preview the built Astro site locally.
- `npm run report:countries` — Generate the country performance report (`node scripts/build-country-performance-report.mjs`).
