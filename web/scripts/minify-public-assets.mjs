import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const CSS_FILES = ['tokens.css', 'style.css', 'polish.css'];
const FULL_MINIFY_JS_FILES = [
  'scripts/c2pa-provenance.js',
  'scripts/client-helpers.js',
  'scripts/consent.js',
  'scripts/header-controls.js',
  'scripts/hero-tilt.js',
  'scripts/lang-init.js',
  'scripts/market-analytics.js',
  'scripts/overlay-focus.js',
  'scripts/receipt.js',
  'scripts/render.js',
  'scripts/scroll-narrative.js',
  'scripts/state.js',
  'scripts/status-announcer.js',
];
// Preserve top-level `translations` identifier for tests/i18n-coverage.spec.js while
// stripping all comments, whitespace, and redundant syntax.
const PRESERVE_IDENTIFIERS_JS_FILES = ['scripts/i18n.js'];

export async function minifyDistAssets(distDir) {
  let savedBytes = 0;
  let processed = 0;

  for (const relPath of CSS_FILES) {
    const filePath = path.join(distDir, relPath);
    if (!existsSync(filePath)) continue;
    const source = await readFile(filePath, 'utf8');
    const result = await transform(source, { loader: 'css', minify: true });
    await writeFile(filePath, result.code, 'utf8');
    savedBytes += source.length - result.code.length;
    processed += 1;
  }

  for (const relPath of FULL_MINIFY_JS_FILES) {
    const filePath = path.join(distDir, relPath);
    if (!existsSync(filePath)) continue;
    const source = await readFile(filePath, 'utf8');
    const result = await transform(source, { loader: 'js', minify: true });
    await writeFile(filePath, result.code, 'utf8');
    savedBytes += source.length - result.code.length;
    processed += 1;
  }

  for (const relPath of PRESERVE_IDENTIFIERS_JS_FILES) {
    const filePath = path.join(distDir, relPath);
    if (!existsSync(filePath)) continue;
    const source = await readFile(filePath, 'utf8');
    const result = await transform(source, {
      loader: 'js',
      minifyWhitespace: true,
      minifySyntax: true,
      minifyIdentifiers: false,
    });
    await writeFile(filePath, result.code, 'utf8');
    savedBytes += source.length - result.code.length;
    processed += 1;
  }

  return { processed, savedBytes };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const distDir = path.resolve(rootDir, process.argv[2] ?? 'dist');
  const { processed, savedBytes } = await minifyDistAssets(distDir);
  console.log(`Minified ${processed} public asset(s) in dist (${savedBytes} bytes saved).`);
}
