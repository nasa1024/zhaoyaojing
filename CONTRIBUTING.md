# Contributing to AICheck

Thanks for your interest in contributing! Here's how to get started.

## Development Setup

```bash
# Clone the repo
git clone https://github.com/nasa1024/zhaoyaojing.git
cd zhaoyaojing

# Enable repository-managed Git hooks (runs CI Rust & web checks on staged changes)
git config core.hooksPath .githooks

# Build
cargo build

# Run non-LFS tests
cargo test

# Run the CLI
cargo run -- check photo.jpg
```

Requires [**Rust 1.86+**](https://rust-lang.org/tools/install/) with `rustfmt` and `clippy` components installed, and Node.js for `web/` changes.

## Before Submitting a PR

Enable the native Git pre-commit hook once per clone:

```bash
git config core.hooksPath .githooks
```

Please make sure all local checks pass before pushing (matching `.github/workflows/ci.yml`):

### Rust Checks (Repository Root)

```bash
# Formatting check (CI: lint job)
cargo fmt -- --check

# Strict Clippy lint across library, binary, and all test targets (CI: lint job)
cargo clippy --all-targets --all-features -- -D warnings

# Non-LFS test suite (CI: test job)
cargo test

# Full test suite including LFS-dependent tests (requires local Git LFS fixtures)
cargo test --features lfs-tests

# Slow deep watermark tests (requires local Git LFS fixtures)
cargo test --features lfs-tests -- --ignored

# Release build verification (CI: test job)
cargo build --release
```

### Web Checks (`web/`)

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

### Cloudflare Worker Deployment

- `.github/workflows/deploy-web.yml` automatically deploys the `aicheck365` Worker (`www.aicheck365.com`) on pushes to `main` that modify `web/**`, `wrangler.toml`, or `.github/workflows/deploy-web.yml`, and supports manual redeploys via `workflow_dispatch`.
- The workflow runs `npm run build` (including SEO QA), `npm run test:worker`, `npm run check:worker`, and `npm run deploy:worker` in the GitHub `production` environment using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets.
- Runtime Worker secrets (such as `AFFILIATE_LINKS_JSON`) remain managed directly in Cloudflare rather than committed to the repository.

## Pull Request Process

1. Fork the repo and create a branch from `main`
2. Make your changes
3. Ensure all checks above pass
4. Open a PR with a clear description of what changed and why

## Adding a New AI Tool

To add detection for a new AI tool, update the pattern list in `src/known_tools.rs`. Each entry needs a case-insensitive pattern and a canonical tool name.

## Adding a New Detection Method

New detectors go in `src/detector/`. Implement detection logic, then register it in `src/detector/mod.rs` within `run_all_detectors()`.

## Reporting Bugs

Use the [bug report template](https://github.com/nasa1024/zhaoyaojing/issues/new?template=bug_report.md) and include:
- The file you tested (or a description if you can't share it)
- Expected vs actual output
- Your OS and Rust version

## License

By contributing, you agree that your contributions will be licensed under AGPL-3.0-or-later.
