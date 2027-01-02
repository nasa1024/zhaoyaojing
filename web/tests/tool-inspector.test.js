import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  filterToolOutput,
  formatAcceptedFormats,
  matchesAcceptRules,
  renderAllImageMetadata,
  renderC2paViewerRaw,
  renderInspectorRaw,
  renderProvenanceRaw,
  resolveInspectorError,
  safeHttpUrl,
} from '../src/scripts/tool-inspector.js';
import { parseAcceptAttribute } from '../src/scripts/media-url.js';
import { EngineLoadError } from '../src/scripts/engine-loader.js';
import {
  BATCH_FILTERS,
  buildBatchCsv,
  buildBatchJson,
  filterBatchResults,
  matchesBatchFilter,
  serializeBatchRecord,
} from '../src/scripts/batch-export.js';
import {
  SITE_CHROME_LANGS,
  SITE_CHROME_LOCALES,
  getSiteChrome,
} from '../src/data/site-chrome-i18n.js';
import { A11Y_LANGS, A11Y_LABELS, getA11yLabels } from '../src/i18n/a11y.js';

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
    assert.ok(dicts[lang].ui.filterMatchCount, `missing ui.filterMatchCount for ${lang}`);
    assert.ok(dicts[lang].ui.filterNoMatches, `missing ui.filterNoMatches for ${lang}`);
    assert.ok(dicts[lang].ui.filterClear, `missing ui.filterClear for ${lang}`);
    assert.ok(dicts[lang].ui.chooseAnotherFile, `missing ui.chooseAnotherFile for ${lang}`);
    assert.ok(dicts[lang].ui.unsupportedFile, `missing ui.unsupportedFile for ${lang}`);
    assert.ok(dicts[lang].ui.extraFilesIgnored, `missing ui.extraFilesIgnored for ${lang}`);
    assert.ok(
      dicts[lang].ui.skippedUnsupportedFiles,
      `missing ui.skippedUnsupportedFiles for ${lang}`,
    );
    assert.ok(dicts[lang].ui.provUnknown, `missing ui.provUnknown for ${lang}`);
    assert.ok(dicts[lang].ui.busyDrop, `missing ui.busyDrop for ${lang}`);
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

  const baseA11yKeys = Object.keys(A11Y_LABELS.en).sort();
  assert.deepEqual(A11Y_LANGS, SITE_CHROME_LANGS);
  for (const lang of A11Y_LANGS) {
    assert.deepEqual(
      Object.keys(A11Y_LABELS[lang]).sort(),
      baseA11yKeys,
      `a11y label key mismatch for ${lang}`,
    );
    assert.ok(getA11yLabels(lang).primaryNav);
    assert.ok(getA11yLabels(lang).mobileNav);
    assert.ok(getA11yLabels(lang).closeMenu);
    assert.ok(getA11yLabels(lang).breadcrumb);
  }
});

test('renderInspectorRaw and renderProvenanceRaw emit scope="row" on every th and descriptive validation links', () => {
  const inspectorHtml = renderInspectorRaw({
    fields: [{ key: 'Software', value: 'ComfyUI', source: 'PNG' }],
    signals: [{ source: 'PNG', confidence: 'high', description: 'Workflow chunk' }],
  });
  assert.equal(inspectorHtml.match(/<th>/g), null);
  assert.ok((inspectorHtml.match(/<th scope="row">/g) || []).length >= 2);

  const provHtml = renderProvenanceRaw(
    {
      state: 'valid',
      validation_status: [
        {
          code: 'claimSignature.validated',
          url: 'https://c2pa.org/specifications/',
          explanation: 'Signature valid',
        },
      ],
      manifest: {
        title: 'demo.png',
        model: 'imagen-3',
      },
    },
    { validationRef: 'Specification reference for {code}' },
  );
  assert.equal(provHtml.match(/<th>/g), null);
  assert.ok((provHtml.match(/<th scope="row">/g) || []).length >= 6);
  assert.match(
    provHtml,
    /<a href="https:\/\/c2pa\.org\/specifications\/" rel="noopener noreferrer" target="_blank"><span class="sr-only">Specification reference for claimSignature\.validated<\/span><span aria-hidden="true">↗<\/span><\/a>/,
  );
});

// Minimal DOM harness for testing filterToolOutput without external DOM deps.
function createMockDocument() {
  class MockText {
    constructor(value) {
      this.nodeType = 3;
      this._text = String(value);
      this.parentNode = null;
    }
    get textContent() {
      return this._text;
    }
    set textContent(v) {
      this._text = String(v);
    }
  }

  class MockElement {
    constructor(tagName, ownerDocument) {
      this.nodeType = 1;
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDocument;
      this.attributes = new Map();
      this.dataset = {};
      this.style = { display: '' };
      this.children = [];
      this.childNodes = [];
      this.parentNode = null;
      this.hidden = false;
      this.listeners = new Map();
    }
    get className() {
      return this.attributes.get('class') || '';
    }
    set className(val) {
      this.attributes.set('class', String(val));
    }
    get textContent() {
      return this.childNodes.map((n) => n.textContent).join('');
    }
    set textContent(val) {
      this.children = [];
      this.childNodes = val === '' ? [] : [new MockText(val)];
    }
    get open() {
      return this.attributes.has('open');
    }
    set open(val) {
      if (val) this.attributes.set('open', '');
      else this.attributes.delete('open');
    }
    setAttribute(name, value) {
      const str = String(value);
      this.attributes.set(name, str);
      if (name.startsWith('data-')) {
        const key = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[key] = str;
      }
    }
    getAttribute(name) {
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    }
    removeAttribute(name) {
      this.attributes.delete(name);
      if (name.startsWith('data-')) {
        const key = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        delete this.dataset[key];
      }
    }
    appendChild(node) {
      node.parentNode = this;
      this.childNodes.push(node);
      if (node.nodeType === 1) this.children.push(node);
      return node;
    }
    remove() {
      if (!this.parentNode) return;
      this.parentNode.childNodes = this.parentNode.childNodes.filter((n) => n !== this);
      this.parentNode.children = this.parentNode.children.filter((n) => n !== this);
      this.parentNode = null;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    click() {
      for (const fn of this.listeners.get('click') || []) fn({ target: this });
    }
    matches(selector) {
      if (selector === '[data-search]') return this.attributes.has('data-search');
      if (selector.startsWith('.')) {
        const cls = selector.slice(1);
        return this.className.split(/\s+/).includes(cls);
      }
      return this.tagName.toLowerCase() === selector.toLowerCase();
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  const doc = {
    createElement(tag) {
      return new MockElement(tag, doc);
    },
    createTextNode(text) {
      return new MockText(text);
    },
  };

  function el(tag, attrs = {}, children = []) {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k === 'open') node.open = v !== false && v !== null && v !== undefined;
      else node.setAttribute(k, v);
    }
    for (const child of children) {
      node.appendChild(typeof child === 'string' ? doc.createTextNode(child) : child);
    }
    return node;
  }

  return { doc, el };
}

test('filterToolOutput collapses empty flat sections, updates count, and restores on reset', () => {
  const { doc, el } = createMockDocument();
  const summaryBadge = el('div', { class: 'tool-summary' }, [
    el('span', { class: 'tool-raw-badge' }, ['EXIF found']),
  ]);
  const cameraSec = el('section', { class: 'tool-raw-section' }, [
    el('h3', { class: 'tool-raw-h' }, ['Camera']),
    el('table', {}, [
      el('tr', { 'data-search': 'make canon camera' }),
      el('tr', { 'data-search': 'model eos r5 camera' }),
    ]),
  ]);
  const gpsSec = el('section', { class: 'tool-raw-section' }, [
    el('h3', { class: 'tool-raw-h' }, ['GPS']),
    el('table', {}, [el('tr', { 'data-search': 'gpslatitude 35.68 gps' })]),
  ]);
  const outEl = el('div', { id: 'tool-output' }, [summaryBadge, cameraSec, gpsSec]);
  const countEl = doc.createElement('p');
  countEl.hidden = true;

  const partial = filterToolOutput(outEl, 'canon', {
    countEl,
    labels: { filterMatchCount: '{matched} of {total} matches' },
  });
  assert.deepEqual(partial, { query: 'canon', matched: 1, total: 3, isEmptyState: false });
  assert.equal(cameraSec.style.display, '');
  assert.equal(gpsSec.style.display, 'none');
  assert.equal(summaryBadge.style.display, '');
  assert.equal(countEl.hidden, false);
  assert.equal(countEl.textContent, '1 of 3 matches');
  assert.equal(outEl.querySelector('.tool-filter-empty'), null);

  const reset = filterToolOutput(outEl, '', { countEl });
  assert.deepEqual(reset, { query: '', matched: 3, total: 3, isEmptyState: false });
  assert.equal(cameraSec.style.display, '');
  assert.equal(gpsSec.style.display, '');
  assert.equal(countEl.hidden, true);
  assert.equal(countEl.textContent, '');
});

test('filterToolOutput collapses nested C2PA sections bottom-up in ai-image-metadata-viewer', () => {
  const { doc, el } = createMockDocument();
  // Confirm renderAllImageMetadata indeed produces nested .tool-raw-section markup.
  const rendered = renderAllImageMetadata(
    {
      c2pa: {
        state: 'valid',
        manifest: { title: 'firefly.jpg', claim_generator: 'Adobe Firefly' },
      },
      fields: [{ group: 'EXIF', key: 'Software', value: 'Photoshop' }],
    },
    {},
  );
  assert.match(rendered, /C2PA Content Credentials/);

  const innerStatusSec = el('section', { class: 'tool-raw-section' }, [
    el('h3', { class: 'tool-raw-h' }, ['Status summary']),
    el('tr', { 'data-search': 'manifest found' }),
  ]);
  const innerManifestSec = el('section', { class: 'tool-raw-section' }, [
    el('h3', { class: 'tool-raw-h' }, ['Manifest']),
    el('tr', { 'data-search': 'claim_generator adobe firefly' }),
  ]);
  const outerC2paSec = el('section', { class: 'tool-raw-section' }, [
    el('h3', { class: 'tool-raw-h' }, ['C2PA Content Credentials']),
    el('div', { class: 'tool-raw-badge' }, ['State: valid']),
    innerStatusSec,
    innerManifestSec,
  ]);
  const exifSec = el('section', { class: 'tool-raw-section' }, [
    el('h3', { class: 'tool-raw-h' }, ['EXIF']),
    el('tr', { 'data-search': 'software photoshop exif' }),
  ]);
  const outEl = el('div', { id: 'tool-output' }, [outerC2paSec, exifSec]);
  const countEl = doc.createElement('p');

  // Filter matching only EXIF collapses inner C2PA sections AND outer C2PA wrapper.
  const exifOnly = filterToolOutput(outEl, 'photoshop', { countEl });
  assert.equal(exifOnly.matched, 1);
  assert.equal(exifOnly.total, 3);
  assert.equal(innerStatusSec.style.display, 'none');
  assert.equal(innerManifestSec.style.display, 'none');
  assert.equal(outerC2paSec.style.display, 'none');
  assert.equal(exifSec.style.display, '');

  // Filter matching an inner C2PA item keeps that inner section and the outer wrapper visible.
  const c2paMatch = filterToolOutput(outEl, 'firefly', { countEl });
  assert.equal(c2paMatch.matched, 1);
  assert.equal(innerStatusSec.style.display, 'none');
  assert.equal(innerManifestSec.style.display, '');
  assert.equal(outerC2paSec.style.display, '');
  assert.equal(exifSec.style.display, 'none');
});

test('filterToolOutput renders localized XSS-safe zero-match panel for c2pa-viewer and triggers onClear', () => {
  const { doc, el } = createMockDocument();
  const rawHtml = renderC2paViewerRaw({ state: 'valid', raw_json: '{"manifests":{"a":1}}' }, {});
  assert.match(rawHtml, /<pre class="tool-raw-json mono" data-search=/);

  const pre = el('pre', {
    class: 'tool-raw-json mono',
    'data-search': '{"manifests":{"a":1}}',
  });
  const outEl = el('div', { id: 'tool-output' }, [pre]);
  const countEl = doc.createElement('p');
  let cleared = false;

  const xssQuery = '<img src=x onerror=alert(1)>';
  const result = filterToolOutput(outEl, xssQuery, {
    countEl,
    labels: {
      filterMatchCount: '匹配 {matched} / {total} 项',
      filterNoMatches: '未找到与“{query}”匹配的元数据。',
      filterClear: '清除筛选',
    },
    onClear: () => {
      cleared = true;
    },
  });

  assert.deepEqual(result, { query: xssQuery, matched: 0, total: 1, isEmptyState: true });
  assert.equal(pre.style.display, 'none');
  assert.equal(countEl.hidden, false);
  assert.equal(countEl.textContent, '匹配 0 / 1 项');

  const emptyPanel = outEl.querySelector('.tool-filter-empty');
  assert.ok(emptyPanel);
  assert.equal(emptyPanel.querySelector('img'), null);
  assert.equal(emptyPanel.querySelector('.tool-filter-empty-query')?.textContent, xssQuery);
  assert.equal(
    emptyPanel.querySelector('.tool-filter-empty-text')?.textContent,
    `未找到与“${xssQuery}”匹配的元数据。`,
  );

  const clearBtn = emptyPanel.querySelector('.tool-filter-clear');
  assert.ok(clearBtn);
  assert.equal(clearBtn.textContent, '清除筛选');
  clearBtn.click();
  assert.equal(cleared, true);
});

test('filterToolOutput preserves file-level empty state when report has zero searchable items', () => {
  const { doc, el } = createMockDocument();
  const emptyReportHtml = renderInspectorRaw({}, { none: 'No readable metadata found.' });
  assert.match(emptyReportHtml, /tool-raw-empty/);

  const fileEmptyEl = el('p', { class: 'tool-raw-empty' }, ['No readable metadata found.']);
  const outEl = el('div', { id: 'tool-output' }, [fileEmptyEl]);
  const countEl = doc.createElement('p');

  const result = filterToolOutput(outEl, 'anything', { countEl });
  assert.deepEqual(result, { query: 'anything', matched: 0, total: 0, isEmptyState: false });
  assert.equal(outEl.querySelector('.tool-filter-empty'), null);
  assert.equal(fileEmptyEl.style.display, '');
  assert.equal(countEl.hidden, true);
});

test('filterToolOutput auto-expands collapsed .tool-blob panels and restores open states on clear', () => {
  const { doc, el } = createMockDocument();
  const blob0 = el('details', {
    class: 'tool-blob',
    open: true,
    'data-search': 'prompt json {"seed":100}',
  });
  const blob1 = el('details', {
    class: 'tool-blob',
    'data-search': 'workflow json {"sampler":"euler_a","seed":200}',
  });
  const blob2 = el('details', {
    class: 'tool-blob',
    'data-search': 'xmp xml {"camera":"leica"}',
  });
  const rawSec = el('section', { class: 'tool-raw-section' }, [blob0, blob1, blob2]);
  const outEl = el('div', { id: 'tool-output' }, [rawSec]);
  const countEl = doc.createElement('p');

  assert.equal(blob0.open, true);
  assert.equal(blob1.open, false);
  assert.equal(blob2.open, false);

  // Match collapsed blob1: opens blob1 without clobbering pre-filter snapshots.
  const first = filterToolOutput(outEl, 'euler_a', { countEl });
  assert.equal(first.matched, 1);
  assert.equal(blob0.style.display, 'none');
  assert.equal(blob1.style.display, '');
  assert.equal(blob1.open, true);
  assert.equal(blob2.style.display, 'none');
  assert.equal(blob2.open, false);
  assert.equal(blob0.getAttribute('data-filter-was-open'), 'true');
  assert.equal(blob1.getAttribute('data-filter-was-open'), 'false');
  assert.equal(blob2.getAttribute('data-filter-was-open'), 'false');

  // Refining query to blob2 collapses blob1 back to its snapshot and opens blob2.
  const refined = filterToolOutput(outEl, 'leica', { countEl });
  assert.equal(refined.matched, 1);
  assert.equal(blob1.open, false);
  assert.equal(blob2.open, true);
  assert.equal(blob1.getAttribute('data-filter-was-open'), 'false');

  // Clearing filter restores original open states and removes snapshot attributes.
  const cleared = filterToolOutput(outEl, '', { countEl });
  assert.equal(cleared.matched, 3);
  assert.equal(blob0.open, true);
  assert.equal(blob1.open, false);
  assert.equal(blob2.open, false);
  assert.equal(blob0.getAttribute('data-filter-was-open'), null);
  assert.equal(blob1.getAttribute('data-filter-was-open'), null);
  assert.equal(blob2.getAttribute('data-filter-was-open'), null);
});

test('filterToolOutput auto-expands nested .c2pa-node ingredient panels and ancestor details', () => {
  const { doc, el } = createMockDocument();
  const grandchildNode = el('details', {
    class: 'c2pa-node c2pa-node--depth-2',
    'data-search': 'raw-capture.dng nikon z8 unverified',
  });
  const childNode = el(
    'details',
    {
      class: 'c2pa-node c2pa-node--depth-1',
      'data-search': 'source-ai.png firefly 4 raw-capture.dng nikon z8 unverified',
    },
    [
      el('div', { class: 'c2pa-node-body' }, [
        el('div', { class: 'c2pa-node-children' }, [grandchildNode]),
      ]),
    ],
  );
  const rootNode = el(
    'details',
    {
      class: 'c2pa-node c2pa-node--depth-0',
      'data-search':
        'edited-photo.jpg photoshop source-ai.png firefly 4 raw-capture.dng nikon z8 unverified',
    },
    [
      el('div', { class: 'c2pa-node-body' }, [
        el('div', { class: 'c2pa-node-children' }, [childNode]),
      ]),
    ],
  );
  const treeSec = el('section', { class: 'tool-raw-section' }, [rootNode]);
  const outEl = el('div', { id: 'tool-output' }, [treeSec]);
  const countEl = doc.createElement('p');

  // Even when rootNode was collapsed by the user, matching grandchild opens all ancestors inside outEl.
  assert.equal(rootNode.open, false);
  assert.equal(childNode.open, false);
  assert.equal(grandchildNode.open, false);

  const match = filterToolOutput(outEl, 'nikon z8', { countEl });
  assert.equal(match.matched, 3);
  assert.equal(rootNode.open, true);
  assert.equal(childNode.open, true);
  assert.equal(grandchildNode.open, true);

  // Clearing filter restores all three panels to their pre-filter closed state.
  filterToolOutput(outEl, '   ', { countEl });
  assert.equal(rootNode.open, false);
  assert.equal(childNode.open, false);
  assert.equal(grandchildNode.open, false);
  assert.equal(rootNode.getAttribute('data-filter-was-open'), null);
  assert.equal(childNode.getAttribute('data-filter-was-open'), null);
  assert.equal(grandchildNode.getAttribute('data-filter-was-open'), null);
});

test('renderProvenanceRaw localizes provUnknown status badge and preserves English fallback when omitted', () => {
  const raw_json = JSON.stringify({
    active_manifest: 'urn:root',
    manifests: {
      'urn:root': {
        title: 'edited-photo.jpg',
        format: 'image/jpeg',
        claim_generator: 'Photoshop 26',
        ingredients: [
          {
            title: 'unembedded-source.png',
            format: 'image/png',
            relationship: 'parentOf',
          },
        ],
      },
    },
  });

  const localizedHtml = renderProvenanceRaw(
    { state: 'valid', raw_json },
    {
      states: { trusted: '受信任', valid: '签名有效', invalid: '无效', unsigned: '未签名' },
      problemExpired: '证书已过期',
      provUnknown: '未验证',
    },
  );
  assert.match(localizedHtml, /<span class="c2pa-pill c2pa-pill--neutral">未验证<\/span>/);
  assert.equal(localizedHtml.includes('>Unverified<'), false);

  // Omitting provUnknown (or passing empty string) retains DEFAULT_LABELS.nodeStatus.unknown ('Unverified').
  const fallbackWithStates = renderProvenanceRaw(
    { state: 'valid', raw_json },
    {
      states: { trusted: 'Trusted', valid: 'Valid', invalid: 'Invalid', unsigned: 'Unsigned' },
      provUnknown: '',
    },
  );
  assert.match(fallbackWithStates, /<span class="c2pa-pill c2pa-pill--neutral">Unverified<\/span>/);
});

test('matchesAcceptRules validates file MIME and extension against tool accept attribute', () => {
  const pngRules = parseAcceptAttribute('image/png,.png');
  assert.equal(matchesAcceptRules({ name: 'ok.png', type: 'image/png' }, pngRules), true);
  assert.equal(matchesAcceptRules({ name: 'ok.PNG', type: '' }, pngRules), true);
  assert.equal(
    matchesAcceptRules({ name: 'pasted.png', type: 'application/octet-stream' }, pngRules),
    true,
  );
  assert.equal(matchesAcceptRules({ name: 'photo.jpg', type: 'image/jpeg' }, pngRules), false);
  assert.equal(matchesAcceptRules({ name: 'spoof.png', type: 'image/jpeg' }, pngRules), false);
  assert.equal(matchesAcceptRules({ name: 'notes.pdf', type: 'application/pdf' }, pngRules), false);
  assert.equal(formatAcceptedFormats(pngRules), 'PNG');

  const exifRules = parseAcceptAttribute(
    'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff',
  );
  assert.equal(matchesAcceptRules({ name: 'clip.mp4', type: 'video/mp4' }, exifRules), false);
  assert.equal(matchesAcceptRules({ name: 'photo.jpg', type: 'image/jpg' }, exifRules), true);
  assert.equal(formatAcceptedFormats(exifRules), 'JPEG, PNG, WEBP, GIF, BMP, TIFF');
});

test('resolveInspectorError localizes WASM format errors, passes through unknown raw messages, and falls back only when empty', () => {
  const labels = {
    engineLoadFailed: 'Engine load failed',
    analysisFailed: 'Generic failure',
  };

  const pngErr = resolveInspectorError(
    new Error('PNG 参数提取器只支持 PNG 文件。请上传包含 tEXt / iTXt / zTXt 文本块的原始 PNG。'),
    'en',
    labels,
  );
  assert.equal(pngErr.isEngineError, false);
  assert.equal(pngErr.isFormatError, true);
  assert.equal(
    pngErr.message,
    'The PNG parameter extractor only supports PNG files. Use an original PNG that contains tEXt, iTXt or zTXt chunks.',
  );

  const zhErr = resolveInspectorError(
    new Error('EXIF/XMP 阅读器当前仅支持 JPEG / PNG / WebP / GIF / BMP / TIFF 图片。'),
    'zh-CN',
    labels,
  );
  assert.equal(zhErr.isFormatError, true);
  assert.equal(
    zhErr.message,
    'EXIF/XMP 阅读器当前仅支持 JPEG / PNG / WebP / GIF / BMP / TIFF 图片。',
  );

  const rawErr = resolveInspectorError(
    new Error('Custom <img src=x> parser failure'),
    'en',
    labels,
  );
  assert.equal(rawErr.isEngineError, false);
  assert.equal(rawErr.isFormatError, false);
  assert.equal(rawErr.message, 'Custom <img src=x> parser failure');

  const emptyErr = resolveInspectorError(new Error('   '), 'en', labels);
  assert.equal(emptyErr.isFormatError, false);
  assert.equal(emptyErr.message, 'Generic failure');

  const loadErr = resolveInspectorError(
    new EngineLoadError('wasm_timeout', 'Timed out'),
    'en',
    labels,
  );
  assert.equal(loadErr.isEngineError, true);
  assert.equal(loadErr.isFormatError, false);
  assert.equal(loadErr.message, 'Engine load failed');
});

test('batch-export isolates error entries in filters, CSV, and JSON records', () => {
  const errorEntry = {
    file: { name: 'corrupt.jpg', type: 'image/jpeg' },
    report: null,
    error: 'The browser version supports common images.',
  };
  const okEntry = {
    file: { name: 'good.png', type: 'image/png' },
    report: {
      file_name: 'good.png',
      mime_type: 'image/png',
      media_type: 'image',
      ai_generated: false,
      overall_confidence: 'none',
      signals: [],
    },
  };

  assert.ok(BATCH_FILTERS.includes('error'));
  assert.equal(matchesBatchFilter(errorEntry, 'all'), true);
  assert.equal(matchesBatchFilter(errorEntry, 'error'), true);
  assert.equal(matchesBatchFilter(errorEntry, 'none'), false);
  assert.equal(matchesBatchFilter(errorEntry, 'ai'), false);
  assert.equal(matchesBatchFilter(errorEntry, 'high'), false);
  assert.equal(matchesBatchFilter(okEntry, 'error'), false);
  assert.deepEqual(filterBatchResults([okEntry, errorEntry], 'error'), [errorEntry]);
  assert.deepEqual(filterBatchResults([okEntry, errorEntry], 'all'), [okEntry, errorEntry]);

  const rec = serializeBatchRecord(errorEntry);
  assert.equal(rec.status, 'error');
  assert.equal(rec.error, 'The browser version supports common images.');
  assert.equal(rec.ai_verdict, 'Analysis error');
  assert.equal(rec.evidence_state, 'ERROR');

  const csv = buildBatchCsv([okEntry, errorEntry]);
  assert.match(csv, /,status,error\r\n/);
  assert.match(
    csv,
    /corrupt\.jpg,image\/jpeg,image,Analysis error,error,ERROR,0,,.*,error,The browser version supports common images\./,
  );

  const json = JSON.parse(buildBatchJson([okEntry, errorEntry], [okEntry, errorEntry], 'all'));
  assert.equal(json.error_count, 1);
  assert.equal(json.reports[0].status, 'ok');
  assert.equal(json.reports[1].status, 'error');
  assert.equal(json.reports[1].error, 'The browser version supports common images.');
});
