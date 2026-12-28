import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  renderInspectorRaw,
  renderProvenanceRaw,
  safeHttpUrl,
} from '../src/scripts/tool-inspector.js';
import {
  SITE_CHROME_LANGS,
  SITE_CHROME_LOCALES,
  getSiteChrome,
} from '../src/data/site-chrome-i18n.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('safeHttpUrl allows only normalized http and https URLs', () => {
  assert.equal(safeHttpUrl('https://c2pa.org/specifications/'), 'https://c2pa.org/specifications/');
  assert.equal(safeHttpUrl('http://example.com/spec?a=1&b=2'), 'http://example.com/spec?a=1&b=2');
  assert.equal(safeHttpUrl('  HTTPS://EXAMPLE.COM/path  '), 'https://example.com/path');
});

test('safeHttpUrl rejects unsafe schemes, JUMBF URIs, and relative or malformed strings', () => {
  const rejected = [
    'javascript:void(0)',
    '   JaVaScRiPt:void(0) ',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://example.com/1234',
    'custom-scheme://evil.example/payload',
    'self#jumbf=/c2pa/urn:uuid:1234/c2pa.assertions/c2pa.hash.data',
    '/relative/path',
    '//evil.example/path',
    '',
    '   ',
    null,
    undefined,
    42,
  ];

  for (const input of rejected) {
    assert.equal(safeHttpUrl(input), null, `Expected null for ${JSON.stringify(input)}`);
  }
});

test('renderProvenanceRaw never emits anchor href for non-HTTP(S) validation URLs', () => {
  const report = {
    state: 'invalid',
    validation_status: [
      {
        code: 'ingredient.manifest.missing',
        url: 'javascript:void(0)',
        explanation: 'Ingredient manifest could not be resolved',
      },
      {
        code: 'ingredient.manifest.mixedCase',
        url: '   JaVaScRiPt:alert(1) ',
        explanation: 'Mixed-case javascript scheme',
      },
      {
        code: 'ingredient.manifest.data',
        url: 'data:text/html,<script>alert(1)</script>',
        explanation: 'Data URI payload',
      },
      {
        code: 'assertion.hashedURI.match',
        url: 'self#jumbf=/c2pa/urn:uuid:1234/c2pa.assertions/c2pa.hash.data',
        explanation: 'Internal JUMBF reference',
      },
      {
        code: 'spec.reference',
        url: 'https://c2pa.org/specifications/',
        explanation: 'External HTTPS reference',
      },
      {
        code: 'no.url',
        url: '   ',
        explanation: 'Blank URL should emit neither link nor code',
      },
    ],
  };

  const html = renderProvenanceRaw(report, {});

  // Must not contain any javascript:, data:, or self#jumbf anchor hrefs.
  assert.equal(html.match(/<a\s+[^>]*href="javascript:[^"]*"[^>]*>/i), null);
  assert.equal(html.match(/<a\s+[^>]*href="data:[^"]*"[^>]*>/i), null);
  assert.equal(html.match(/<a\s+[^>]*href="self#[^"]*"[^>]*>/i), null);

  // Every anchor href in the output must use http:// or https://.
  const hrefs = [...html.matchAll(/<a\s+[^>]*href="([^"]*)"/gi)].map((m) => m[1]);
  assert.deepEqual(hrefs, ['https://c2pa.org/specifications/']);

  // Validation codes and escaped non-HTTP(S) URLs are still rendered safely.
  assert.match(html, /ingredient\.manifest\.missing/);
  assert.match(html, /<code class="tool-raw-ref">javascript:void\(0\)<\/code>/);
  assert.match(html, /<code class="tool-raw-ref">JaVaScRiPt:alert\(1\)<\/code>/);
  assert.match(
    html,
    /<code class="tool-raw-ref">data:text\/html,&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/code>/,
  );
  assert.match(
    html,
    /<code class="tool-raw-ref">self#jumbf=\/c2pa\/urn:uuid:1234\/c2pa\.assertions\/c2pa\.hash\.data<\/code>/,
  );
  assert.equal(html.includes('<script>'), false);
  assert.match(
    html,
    /class="tool-raw-badge tool-raw-badge--invalid" data-state="invalid">State: invalid<\/div>/,
  );
});

test('renderProvenanceRaw renders localized state badge with data-state attribute', () => {
  const html = renderProvenanceRaw(
    { state: 'valid', manifest: { title: 'sample.jpg' } },
    {
      state: '签名状态',
      states: { trusted: '受信任', valid: '签名有效', invalid: '无效', unsigned: '未签名' },
    },
  );
  assert.match(
    html,
    /<div class="tool-raw-badge tool-raw-badge--valid" data-state="valid">签名状态: 签名有效<\/div>/,
  );
});

test('renderProvenanceRaw renders collapsible provenance tree and action timeline with data-search', () => {
  const raw_json = JSON.stringify({
    active_manifest: 'urn:root',
    manifests: {
      'urn:root': {
        title: 'edited-photo.jpg',
        format: 'image/jpeg',
        claim_generator: 'Photoshop 26',
        ingredients: [
          {
            title: 'source-ai.png',
            format: 'image/png',
            relationship: 'parentOf',
            active_manifest: 'urn:parent',
          },
        ],
        assertions: [
          {
            label: 'c2pa.actions.v2',
            data: {
              actions: [{ action: 'c2pa.edited', softwareAgent: 'Photoshop 26' }],
            },
          },
        ],
      },
      'urn:parent': {
        title: 'source-ai.png',
        format: 'image/png',
        claim_generator: 'Firefly 4',
        assertions: [
          {
            label: 'c2pa.actions.v2',
            data: {
              actions: [
                {
                  action: 'c2pa.created',
                  softwareAgent: 'Adobe Firefly',
                  digitalSourceType:
                    'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
                },
              ],
            },
          },
        ],
      },
    },
  });

  const html = renderProvenanceRaw({ state: 'valid', raw_json }, {});
  assert.match(html, /class="c2pa-provenance c2pa-provenance--tool"/);
  assert.match(html, /class="c2pa-node c2pa-node--depth-0"[^>]*data-search="[^"]*source-ai\.png/);
  assert.match(html, /class="c2pa-node c2pa-node--depth-1"[^>]*data-search="[^"]*firefly 4/);
  assert.match(html, /class="c2pa-action-item"[^>]*data-search="[^"]*c2pa\.created/);
  assert.match(html, /class="c2pa-action-item"[^>]*data-search="[^"]*c2pa\.edited/);
});

test('renderInspectorRaw localizes default fieldsGroup and sensitive pills with English fallbacks', () => {
  const report = {
    fields: [{ key: 'GPSLatitude', value: '35.68', sensitive: true }],
    blobs: [{ title: 'prompt', kind: 'json', value: '{"seed":1}', sensitive: true }],
  };

  const localized = renderInspectorRaw(report, {
    fieldsGroup: 'フィールド',
    sensitive: '機密',
    rawData: '生データ',
  });
  assert.match(localized, /<h3 class="tool-raw-h">フィールド<\/h3>/);
  assert.equal(
    (localized.match(/<span class="tool-pill tool-pill--sensitive">機密<\/span>/g) || []).length,
    2,
  );
  assert.equal(localized.includes('>Fields<'), false);
  assert.equal(localized.includes('>Sensitive<'), false);

  const fallback = renderInspectorRaw(report, {});
  assert.match(fallback, /<h3 class="tool-raw-h">Fields<\/h3>/);
  assert.equal(
    (fallback.match(/<span class="tool-pill tool-pill--sensitive">Sensitive<\/span>/g) || [])
      .length,
    2,
  );
});

test('localized-tools JSON files and site-chrome-i18n maintain full key parity', async () => {
  const toolLangs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de'];
  const dicts = {};
  for (const lang of toolLangs) {
    const raw = await fs.readFile(
      path.join(__dirname, `../src/data/localized-tools/${lang}.json`),
      'utf8',
    );
    dicts[lang] = JSON.parse(raw);
  }

  const baseUiKeys = Object.keys(dicts.en.ui).sort();
  const baseStateKeys = Object.keys(dicts.en.ui.states).sort();
  assert.deepEqual(baseStateKeys, ['invalid', 'trusted', 'unsigned', 'valid']);

  for (const lang of toolLangs) {
    assert.deepEqual(Object.keys(dicts[lang].ui).sort(), baseUiKeys, `ui key mismatch for ${lang}`);
    assert.deepEqual(
      Object.keys(dicts[lang].ui.states).sort(),
      baseStateKeys,
      `ui.states key mismatch for ${lang}`,
    );
    assert.ok(dicts[lang].ui.localParser, `missing ui.localParser for ${lang}`);
    assert.ok(dicts[lang].ui.fieldsGroup, `missing ui.fieldsGroup for ${lang}`);
    assert.ok(dicts[lang].ui.sensitive, `missing ui.sensitive for ${lang}`);
  }

  const baseChromeKeys = Object.keys(SITE_CHROME_LOCALES.en).sort();
  assert.deepEqual(SITE_CHROME_LANGS, [
    'zh-CN',
    'zh-TW',
    'en',
    'ja',
    'ko',
    'de',
    'fr',
    'es',
    'pt-BR',
  ]);
  for (const lang of SITE_CHROME_LANGS) {
    assert.deepEqual(
      Object.keys(SITE_CHROME_LOCALES[lang]).sort(),
      baseChromeKeys,
      `site chrome key mismatch for ${lang}`,
    );
    assert.ok(getSiteChrome(lang).footerNote.includes('AICheck365'));
  }
});
