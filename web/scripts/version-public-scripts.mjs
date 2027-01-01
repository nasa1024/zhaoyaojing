// Files in public/scripts keep fixed names and are cached for days, but they only
// work as a matching set: detect.js, render.js, receipt.js, i18n.js and state.js
// call each other. Every reference to them therefore carries the same
// ?v=<hash of all public scripts>, so a page never loads scripts from two deploys.
//
// All references must be covered: the same file under two URLs would run twice,
// each copy with its own state (for example the current language in i18n.js).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_DIR = fileURLToPath(new URL('../public/scripts/', import.meta.url));

export function publicScriptsVersion(dir = SOURCE_DIR) {
  const hash = createHash('sha256');
  const entries = readdirSync(dir, { recursive: true })
    .map((entry) => entry.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.js') || file.endsWith('.json'))
    .sort();
  for (const name of entries) {
    hash
      .update(`${name}\0`)
      .update(readFileSync(path.join(dir, name)))
      .update('\0');
  }
  return hash.digest('hex').slice(0, 10);
}

/** Adds the version to imports between public scripts. */
export function versionScriptImports(source, version) {
  return source.replace(
    /(\b(?:from|import)\s*\(?\s*)(['"])((?:\.|\/scripts)\/[\w-]+\.js)\2/g,
    (_match, keyword, quote, url) => `${keyword}${quote}${url}?v=${version}${quote}`,
  );
}

/** Adds the version to <script src="/scripts/..."> tags. */
export function versionScriptTags(html, version) {
  return html.replace(/(<script\b[^>]*\ssrc="\/scripts\/[\w-]+\.js)(?=")/g, `$1?v=${version}`);
}

const UNVERSIONED_ABSOLUTE = /["'`]\/scripts\/[\w-]+\.js["'`]/g;
// Only files in /scripts/ reach each other through "./"; bundles use it for chunks.
const UNVERSIONED_SIBLING = /["'`](?:\.|\/scripts)\/[\w-]+\.js["'`]/g;

function rewrite(file, transform) {
  const before = readFileSync(file, 'utf8');
  const after = transform(before);
  if (after !== before) writeFileSync(file, after);
  return after;
}

/** Astro integration: versions the public scripts in production builds. */
export function versionedPublicScripts() {
  const version = publicScriptsVersion();
  return {
    name: 'versioned-public-scripts',
    hooks: {
      'astro:config:setup': ({ command, updateConfig }) => {
        // Bundles in /_astro/ are cached forever under their content hash, so the
        // version has to be there before bundling. Editing them afterwards would
        // leave browsers with an old copy. The dev server uses plain URLs.
        updateConfig({
          vite: {
            define: {
              __PUBLIC_SCRIPTS_VERSION__: JSON.stringify(command === 'build' ? version : ''),
            },
          },
        });
      },
      'astro:build:done': ({ dir }) => {
        const root = fileURLToPath(dir);
        const missed = [];
        for (const name of readdirSync(root, { recursive: true })) {
          const file = path.join(root, name);
          let unversioned = [];
          if (name.endsWith('.html')) {
            const html = rewrite(file, (source) => versionScriptTags(source, version));
            unversioned = html.match(UNVERSIONED_ABSOLUTE);
          } else if (path.dirname(name) === 'scripts' && name.endsWith('.js')) {
            const script = rewrite(file, (source) => versionScriptImports(source, version));
            unversioned = script.match(UNVERSIONED_SIBLING);
          } else if (path.dirname(name) === '_astro' && name.endsWith('.js')) {
            unversioned = readFileSync(file, 'utf8').match(UNVERSIONED_ABSOLUTE);
          }
          for (const url of unversioned || []) missed.push(`${name}: ${url}`);
        }
        if (missed.length) {
          throw new Error(`Public scripts referenced without a version:\n${missed.join('\n')}`);
        }
      },
    },
  };
}
