# AGENTS.md

This repository contains the `aicheck` Rust CLI/library (root) and the `aicheck365-web` Astro site and Cloudflare Worker (`web/`).

Run the checks below locally before committing or opening a pull request so local verification matches `.github/workflows/ci.yml`.

## Git Hooks Setup (Repository Root)

Enable the repository-managed pre-commit hook once per clone so staged Rust and `web/` changes are checked automatically before commit:

```bash
git config core.hooksPath .githooks
```

## Rust Checks (Repository Root)

Requires Rust 1.86+ with `rustfmt` and `clippy` components and the `wasm32-unknown-unknown` target installed (`rustup target add wasm32-unknown-unknown`).

```bash
# Install WASM target (once per environment, CI: wasm job)
rustup target add wasm32-unknown-unknown

# Formatting check (CI: lint job)
cargo fmt -- --check

# Strict Clippy lint across library, binary, and all test targets (CI: lint job)
cargo clippy --all-targets --all-features -- -D warnings

# Strict Clippy lint for the browser WASM library target (CI: wasm job)
cargo clippy --target wasm32-unknown-unknown --lib -- -D warnings

# Non-LFS test suite (CI: test (ubuntu-latest) job on PRs/pushes, test-macos on main pushes/weekly schedule)
# LFS-dependent integration tests are gated behind the `lfs-tests` Cargo feature,
# so `cargo test` runs all unit, binary, and non-LFS integration tests automatically.
cargo test

# Full test suite including LFS-dependent integration tests (requires local Git LFS fixtures)
cargo test --features lfs-tests

# Slow deep watermark tests (requires local Git LFS fixtures)
cargo test --features lfs-tests -- --ignored

# Release build verification (CI: test (ubuntu-latest) job)
cargo build --release

# Crate packaging and publish dry run (Release CI: verify job)
cargo publish --dry-run --locked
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

# Validate root wrangler.toml, web/worker.js bundle, and web/dist assets (dry-run, no Cloudflare credentials required)
npm run check:worker

# Run country performance report unit tests
npm run test:market-report

# Install Playwright Chromium browser and system dependencies (once per environment)
npx playwright install --with-deps chromium

# Run Playwright web regression tests
npm test
```

### Cloudflare Worker Deployment (`.github/workflows/deploy-web.yml`)

- Merges to `main` touching `web/**`, `wrangler.toml`, or `.github/workflows/deploy-web.yml` automatically build `web/dist`, run SEO QA, run `npm run test:worker` and `npm run check:worker`, and deploy the `aicheck365` Worker to `www.aicheck365.com` via the GitHub `production` environment.
- Maintainers can also trigger a manual redeploy via `workflow_dispatch` in GitHub Actions without pushing an empty commit.
- To enable production deployments, configure both required secrets in the GitHub `production` environment:
  1. Open the repository on GitHub and go to **Settings -> Environments -> `production`**.
  2. Under **Environment secrets**, click **Add environment secret** and create `CLOUDFLARE_API_TOKEN` (a Cloudflare API token with Workers Scripts edit permissions).
  3. Add a second environment secret named `CLOUDFLARE_ACCOUNT_ID` (your Cloudflare account ID).
- Until both `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are configured, `push` runs to `main` still run build, SEO QA, `npm run test:worker`, and `npm run check:worker`, then skip the Cloudflare deploy step with a `::warning::` annotation and job summary notice. Manual `workflow_dispatch` runs fail fast with an error listing the missing secret(s).
- Keep runtime Worker secrets such as `AFFILIATE_LINKS_JSON` managed in Cloudflare (`npx wrangler secret put AFFILIATE_LINKS_JSON`) rather than in this repository.
- Do not enable Cloudflare Git auto-deploys alongside `.github/workflows/deploy-web.yml` to avoid duplicate concurrent production deployments.

### Additional `web/package.json` Scripts

- `npm run dev` — Start the Astro development server.
- `npm run format` — Format `.astro`, `.js`, `.mjs`, and `.ts` files with Prettier.
- `npm run build:astro` — Run `astro build` without post-build asset/SEO steps.
- `npm run qa:seo` — Run `node scripts/seo-qa.mjs` against the built site.
- `npm run preview` — Preview the built Astro site locally.
- `npm run check:worker` — Run `wrangler deploy --dry-run --config ../wrangler.toml` after `npm run build` to validate Worker config, bundling, and assets.
- `npm run deploy:worker` — Deploy the built site and Worker to Cloudflare using `wrangler deploy --config ../wrangler.toml` (requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`).
- `npm run report:countries` — Generate the country performance report (`node scripts/build-country-performance-report.mjs`).
