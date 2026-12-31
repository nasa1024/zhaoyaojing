import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE = path.join(__dirname, '../public/samples/verified-ai-credentials.jpg');
const EXPIRED_SAMPLE = path.join(__dirname, '../public/samples/expired-credentials.png');
const TAMPERED_SAMPLE = path.join(__dirname, '../public/samples/tampered-signature.jpg');
const NO_MANIFEST_SAMPLE = path.join(__dirname, '../public/samples/screenshot-no-metadata.jpg');
const PNG_SAMPLE = path.join(__dirname, '../public/samples/generation-parameters.png');
const MP4_SAMPLE = path.join(__dirname, '../public/samples/signed-video.mp4');
const TOOL_ROUTES = [
  '/tools/c2pa-validator/',
  '/tools/c2pa-viewer/',
  '/tools/exif-xmp-reader/',
  '/tools/png-parameter-extractor/',
  '/tools/mp4-metadata-inspector/',
];
const EN_TOOL_ROUTES = TOOL_ROUTES.map((route) => `/en${route}`);
const METADATA_TOOL_ROUTES = [
  '/tools/exif-xmp-reader/',
  '/tools/png-parameter-extractor/',
  '/tools/mp4-metadata-inspector/',
];

async function analyzeC2paFixture(page, sample) {
  await page.goto('/en/tools/c2pa-validator/');
  await page.locator('#tool-file-input').setInputFiles(sample);
  const out = page.locator('#tool-output');
  await expect(out).toBeVisible({ timeout: 80000 });
  await page.waitForFunction(() => Boolean(window.__AICHECK_TOOL_LAST__?.state));
  return out;
}

async function expectAnyVisibleText(locator, terms) {
  const text = await locator.innerText();
  expect(
    terms.some((term) => text.includes(term)),
    `Expected one of ${terms.join(' | ')} in output:\n${text.slice(0, 2000)}`,
  ).toBeTruthy();
}

test('header exposes a Tools nav link to /tools/', async ({ page }) => {
  await page.goto('/');
  const link = page.locator('.site-nav a[data-i18n="nav.tools"]');
  await expect(link).toHaveAttribute('href', '/tools/');
  await expect(link).toHaveText('工具');
});

test('Tools nav link points to the localized English tools hub', async ({ page }) => {
  await page.goto('/en/');
  const link = page.locator('.site-nav a[data-i18n="nav.tools"]');
  await expect(link).toHaveAttribute('href', '/en/tools/');
  await expect(link).toHaveText('Tools');
});

test('Tools nav uses localized hubs where available and falls back to English elsewhere', async ({
  page,
}) => {
  for (const locale of ['zh-TW', 'ja', 'ko', 'de']) {
    await page.goto(`/${locale}/`);
    const link = page.locator('.site-nav a[data-i18n="nav.tools"]');
    await expect(link).toHaveAttribute('href', `/${locale}/tools/`);
    await expect(link).not.toHaveAttribute('data-no-localize', 'true');
  }

  for (const locale of ['fr', 'es', 'pt-BR']) {
    await page.goto(`/${locale}/`);
    const link = page.locator('.site-nav a[data-i18n="nav.tools"]');
    await expect(link).toHaveAttribute('href', '/en/tools/');
    await expect(link).toHaveAttribute('data-no-localize', 'true');
  }
});

test('C2PA tool body copy is server-rendered (works with JS disabled)', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/tools/c2pa-validator/');
  await expect(page.locator('h1')).toContainText('C2PA');
  await expect(page.getByText('如何使用')).toBeVisible();
  await expect(page.getByText('字段含义')).toBeVisible();
  await expect(page.locator('dl.faq-list dt')).toHaveCount(3);
  await ctx.close();
});

test('English C2PA tool body copy is server-rendered at the localized URL', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/en/tools/c2pa-validator/');
  await expect(page.locator('h1')).toContainText('C2PA Validator');
  await expect(page.getByText('How to use')).toBeVisible();
  await expect(page.getByText('Field meanings')).toBeVisible();
  await expect(page.locator('dl.faq-list dt')).toHaveCount(3);
  await ctx.close();
});

test('C2PA viewer body copy is server-rendered at default and English URLs', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/tools/c2pa-viewer/');
  await expect(page.locator('h1')).toHaveText('C2PA 查看器');
  await expect(page.getByText('如何使用')).toBeVisible();
  await expect(page.locator('#tool-inspector')).toBeVisible();

  await page.goto('/en/tools/c2pa-viewer/');
  await expect(page.locator('h1')).toHaveText('C2PA Viewer');
  await expect(page.getByText('How to use')).toBeVisible();
  await expect(page.locator('#tool-inspector')).toBeVisible();
  await ctx.close();
});

test('all PRD tool pages are server-rendered and reachable without JS', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  for (const route of METADATA_TOOL_ROUTES) {
    await page.goto(route);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('#tool-inspector')).toBeVisible();
    await expect(page.getByText('如何使用')).toBeVisible();
    await expect(page.locator('dl.faq-list dt')).toHaveCount(3);
  }
  await ctx.close();
});

test('tools hub links every live PRD tool', async ({ page }) => {
  await page.goto('/tools/');
  for (const route of TOOL_ROUTES) {
    await expect(page.locator(`.tool-hub-card[href="${route}"]`)).toHaveCount(1);
  }
  await expect(page.getByText('即将上线')).toHaveCount(0);

  await page.goto('/en/tools/');
  for (const route of EN_TOOL_ROUTES) {
    await expect(page.locator(`.tool-hub-card[href="${route}"]`)).toHaveCount(1);
  }
  await expect(page.getByText('Coming soon')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveText('Detection Tools');
});

test('C2PA tool does not load the wasm engine until a file is analyzed', async ({ page }) => {
  const wasmRequests = [];
  page.on('request', (r) => {
    if (r.url().includes('/pkg/aicheck')) wasmRequests.push(r.url());
  });
  await page.goto('/tools/c2pa-validator/');
  await page.waitForTimeout(500);
  expect(wasmRequests).toHaveLength(0);
});

test('C2PA tool analyzes a real signed sample and shows raw provenance', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/tools/c2pa-validator/');
  await page.locator('#tool-file-input').setInputFiles(SAMPLE);
  const out = page.locator('#tool-output');
  await expect(out).toBeVisible({ timeout: 80000 });
  // Real engine output: a non-unsigned state badge and the raw manifest JSON.
  const badge = out.locator('.tool-raw-badge');
  await expect(badge).toHaveAttribute('data-state', 'valid');
  await expect(badge).toContainText('签名状态: 签名有效');
  await expect(out.locator('.tool-raw-json')).toBeVisible();
  // Truthfulness/export: the last raw report is the exact engine return.
  const state = await page.evaluate(() => window.__AICHECK_TOOL_LAST__?.state);
  expect(['valid', 'trusted', 'invalid']).toContain(state);
});

test('C2PA viewer renders searchable raw JSON and supports copy/export', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__COPIED_TEXT__ = text;
        },
      },
    });
  });

  await page.goto('/en/tools/c2pa-viewer/');
  await page.locator('#tool-file-input').setInputFiles(SAMPLE);
  const out = page.locator('#tool-output');
  const pre = out.locator('pre.tool-raw-json');
  await expect(out).toBeVisible({ timeout: 80000 });
  await expect(pre).toBeVisible();
  await expect(out.locator('.tool-raw-section, .tool-raw-table, .tool-raw-badge')).toHaveCount(0);

  const rawText = await pre.innerText();
  const parsed = JSON.parse(rawText);
  expect(parsed.manifests).toBeTruthy();
  expect(rawText).toContain('\n  "');

  await page.locator('#tool-filter').fill('no-such-c2pa-viewer-token');
  await expect(pre).toBeHidden();
  await page.locator('#tool-filter').fill('manifests');
  await expect(pre).toBeVisible();

  await page.locator('#tool-copy').click();
  await expect.poll(() => page.evaluate(() => window.__COPIED_TEXT__ || '')).toBe(rawText);

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#tool-export').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('c2pa-viewer-manifest.json');
  const exported = await fs.readFile(await download.path(), 'utf8');
  expect(exported).toBe(rawText);
});

test('C2PA tool separates signature validity, trust, tamper, expiry, and no-manifest states', async ({
  page,
}) => {
  test.setTimeout(180000);
  const cases = [
    {
      sample: SAMPLE,
      expectedStates: ['valid', 'trusted'],
      expectedText: [
        'Status summary',
        'Manifest',
        'Found',
        'Signature validity',
        'Cryptographically valid',
        'Trust status',
      ],
      anyText: ['Signature valid, signer not trusted here', 'Signer trusted by this engine'],
    },
    {
      sample: EXPIRED_SAMPLE,
      expectedStates: ['invalid'],
      expectedText: [
        'Status summary',
        'Signature validity',
        'Invalid or unverifiable',
        'Problem summary',
      ],
      anyText: [
        'Certificate expired',
        'Signer is not in the trust list',
        'Signature validation issue',
      ],
    },
    {
      sample: TAMPERED_SAMPLE,
      expectedStates: ['invalid'],
      expectedText: [
        'Status summary',
        'Signature validity',
        'Invalid or unverifiable',
        'Problem summary',
      ],
      anyText: ['Content hash mismatch', 'Signature validation issue'],
    },
    {
      sample: NO_MANIFEST_SAMPLE,
      expectedStates: ['unsigned'],
      expectedText: [
        'Status summary',
        'Manifest',
        'Not found',
        'Signature validity',
        'No C2PA signature found',
        'Problem summary',
        'No readable C2PA manifest',
        'No C2PA manifest found in this file.',
      ],
    },
  ];

  for (const c of cases) {
    const out = await analyzeC2paFixture(page, c.sample);
    const report = await page.evaluate(() => window.__AICHECK_TOOL_LAST__);
    expect(c.expectedStates).toContain(report.state);
    await expect(out.locator('.tool-raw-badge')).toHaveAttribute('data-state', report.state);
    for (const text of c.expectedText) {
      await expect(out).toContainText(text);
    }
    if (c.anyText) {
      await expectAnyVisibleText(out, c.anyText);
    }
  }
});

test('new PRD metadata tools analyze real local samples', async ({ page }) => {
  test.setTimeout(90000);
  const cases = [
    ['/tools/exif-xmp-reader/', SAMPLE, 'EXIF/XMP'],
    ['/tools/png-parameter-extractor/', PNG_SAMPLE, 'PNG'],
    ['/tools/mp4-metadata-inspector/', MP4_SAMPLE, 'MP4'],
  ];

  for (const [route, sample, expectedText] of cases) {
    await page.goto(route);
    await page.locator('#tool-file-input').setInputFiles(sample);
    const out = page.locator('#tool-output');
    await expect(out).toBeVisible({ timeout: 80000 });
    await expect(out).toContainText(expectedText);
    const tool = await page.evaluate(() => window.__AICHECK_TOOL_LAST__?.tool);
    expect(tool).toBeTruthy();
  }
});

test('C2PA tool is distinct from the homepage verdict UI (no A/B/C/D verdict)', async ({
  page,
}) => {
  await page.goto('/tools/c2pa-validator/');
  await page.locator('#tool-file-input').setInputFiles(SAMPLE);
  await expect(page.locator('#tool-output')).toBeVisible({ timeout: 80000 });
  await expect(page.locator('.evidence-summary')).toHaveCount(0);
  await expect(page.getByText('检测到 AI 来源信号')).toHaveCount(0);
});

test('tool routes appear in the sitemap', async ({ request }) => {
  const urlset = await request.get('/sitemap-0.xml');
  expect(urlset.ok()).toBeTruthy();
  const text = await urlset.text();
  expect(text).toContain('https://www.aicheck365.com/tools/');
  for (const route of TOOL_ROUTES) {
    expect(text).toContain(`https://www.aicheck365.com${route}`);
  }
  expect(text).toContain('https://www.aicheck365.com/en/tools/');
  for (const route of EN_TOOL_ROUTES) {
    expect(text).toContain(`https://www.aicheck365.com${route}`);
  }
  expect(text).not.toContain('https://www.aicheck365.com/es/tools/');
});

test('tool pages emit hreflang alternates for every localized tool language', async ({ page }) => {
  for (const route of TOOL_ROUTES) {
    await page.goto(route);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `https://www.aicheck365.com${route}`,
    );
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(7);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute(
      'href',
      `https://www.aicheck365.com/en${route}`,
    );
    await expect(page.locator('link[rel="alternate"][hreflang="zh-CN"]')).toHaveAttribute(
      'href',
      `https://www.aicheck365.com${route}`,
    );
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
      'href',
      `https://www.aicheck365.com/en${route}`,
    );
    await expect(page.locator('link[rel="alternate"][hreflang="es"]')).toHaveCount(0);

    await page.goto(`/en${route}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `https://www.aicheck365.com/en${route}`,
    );
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(7);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute(
      'href',
      `https://www.aicheck365.com/en${route}`,
    );
    await expect(page.locator('link[rel="alternate"][hreflang="zh-CN"]')).toHaveAttribute(
      'href',
      `https://www.aicheck365.com${route}`,
    );
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
      'href',
      `https://www.aicheck365.com/en${route}`,
    );
    await expect(page.locator('link[rel="alternate"][hreflang="es"]')).toHaveCount(0);
  }
});

test('language switch keeps supported tool paths and avoids unsupported tool locales', async ({
  page,
}) => {
  await page.goto('/tools/exif-xmp-reader/');
  await page.locator('#lang-switch').click();
  await page.locator('#lang-menu a[lang="en"]').click();
  await page.waitForURL('/en/tools/exif-xmp-reader/');
  await expect(page.locator('h1')).toHaveText('EXIF/XMP Reader');

  await page.locator('#lang-switch').click();
  await page.locator('#lang-menu a[lang="es"]').click();
  await page.waitForURL('/es/');
  const toolsLink = page.locator('.site-nav a[data-i18n="nav.tools"]');
  await expect(toolsLink).toHaveAttribute('href', '/en/tools/');
  await expect(toolsLink).toHaveAttribute('data-no-localize', 'true');
});

test('C2PA validator renders non-HTTP(S) validation_status URLs as escaped text instead of clickable links', async ({
  page,
}) => {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export function verifyC2pa() {
          return {
            state: 'invalid',
            manifest: null,
            raw_json: null,
            validation_status: [
              {
                code: 'ingredient.manifest.missing',
                url: 'javascript:void(0)',
                explanation: 'Ingredient manifest could not be resolved'
              },
              {
                code: 'ingredient.manifest.data',
                url: 'data:text/html,<script>alert(1)</script>',
                explanation: 'Untrusted data URL'
              },
              {
                code: 'assertion.hashedURI.match',
                url: 'self#jumbf=/c2pa/urn:uuid:1234/c2pa.assertions/c2pa.hash.data',
                explanation: 'Internal JUMBF reference'
              },
              {
                code: 'spec.reference',
                url: 'https://c2pa.org/specifications/',
                explanation: 'Official C2PA specification'
              }
            ]
          };
        }
      `,
    });
  });

  await page.goto('/en/tools/c2pa-validator/');
  await page.locator('#tool-file-input').setInputFiles({
    name: 'crafted-c2pa.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  });

  const out = page.locator('#tool-output');
  await expect(out).toBeVisible({ timeout: 30000 });
  await expect(out).toContainText('ingredient.manifest.missing');

  const outHtml = await out.innerHTML();
  expect(outHtml.match(/<a\s+[^>]*href="javascript:[^"]*"[^>]*>/i)).toBeNull();
  expect(outHtml.match(/<a\s+[^>]*href="data:[^"]*"[^>]*>/i)).toBeNull();
  expect(outHtml.match(/<a\s+[^>]*href="self#[^"]*"[^>]*>/i)).toBeNull();

  const hrefs = await out
    .locator('a[href]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  expect(hrefs).toEqual(['https://c2pa.org/specifications/']);

  const codeRefs = await out.locator('code.tool-raw-ref').allTextContents();
  expect(codeRefs).toEqual([
    'javascript:void(0)',
    'data:text/html,<script>alert(1)</script>',
    'self#jumbf=/c2pa/urn:uuid:1234/c2pa.assertions/c2pa.hash.data',
  ]);
  await expect(out.locator('script')).toHaveCount(0);
});

test('all six localized-tools JSON dictionaries share identical ui and state keys', async () => {
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de'];
  const dicts = {};
  for (const lang of langs) {
    const filePath = path.join(__dirname, `../src/data/localized-tools/${lang}.json`);
    dicts[lang] = JSON.parse(await fs.readFile(filePath, 'utf8'));
  }

  const expectedUiKeys = Object.keys(dicts.en.ui).sort();
  const expectedStateKeys = Object.keys(dicts.en.ui.states).sort();
  expect(expectedStateKeys).toEqual(['invalid', 'trusted', 'unsigned', 'valid']);

  for (const lang of langs) {
    expect(Object.keys(dicts[lang].ui).sort(), `${lang} ui keys`).toEqual(expectedUiKeys);
    expect(Object.keys(dicts[lang].ui.states).sort(), `${lang} ui.states keys`).toEqual(
      expectedStateKeys,
    );
    expect(dicts[lang].ui.localParser, `${lang} localParser`).toBeTruthy();
    expect(dicts[lang].ui.fieldsGroup, `${lang} fieldsGroup`).toBeTruthy();
    expect(dicts[lang].ui.sensitive, `${lang} sensitive`).toBeTruthy();
  }
});

test('non-English tool and hub pages render localized chrome without hardcoded English strings or raw slugs', async ({
  request,
}) => {
  test.setTimeout(120000);
  const nonEnglishLocales = ['zh-CN', 'zh-TW', 'ja', 'ko', 'de'];
  const slugs = [
    'c2pa-validator',
    'c2pa-viewer',
    'exif-xmp-reader',
    'png-parameter-extractor',
    'mp4-metadata-inspector',
  ];

  for (const locale of nonEnglishLocales) {
    const prefix = locale === 'zh-CN' ? '' : `/${locale}`;
    const routes = [`${prefix}/tools/`, ...slugs.map((slug) => `${prefix}/tools/${slug}/`)];

    for (const route of routes) {
      const response = await request.get(route);
      expect(response.ok(), route).toBeTruthy();
      const html = await response.text();

      expect(html, route).not.toContain('Local browser analysis · No file upload');
      expect(html, route).not.toContain('local browser parser');
      expect(html, route).not.toContain('aria-label="Select language"');
      expect(html, route).not.toContain('aria-label="Toggle theme"');
      expect(html, route).not.toContain('title="Toggle light/dark theme"');
      expect(html, route).not.toContain('aria-label="Open menu"');
      expect(html, route).not.toContain('aria-label="Languages"');
      expect(html, route).not.toContain('aria-label="Featured"');
      expect(html, route).not.toContain('aria-label="breadcrumb"');

      const metaMatch = html.match(/<p class="article-meta">([\s\S]*?)<\/p>/);
      if (metaMatch) {
        for (const slug of slugs) {
          expect(metaMatch[1], `${route} .article-meta`).not.toContain(slug);
        }
      }
    }
  }
});

test('c2pa-validator and ai-image-metadata-viewer render provenance tree and timeline and filter via #tool-filter', async ({
  page,
}) => {
  test.setTimeout(90000);

  // 1. /en/tools/c2pa-validator/ with nested-ingredient sample (expired-credentials.png)
  await page.goto('/en/tools/c2pa-validator/');
  await page.locator('#tool-file-input').setInputFiles(EXPIRED_SAMPLE);
  const out = page.locator('#tool-output');
  await expect(out).toBeVisible({ timeout: 80000 });

  await expect(out.locator('.c2pa-provenance--tool')).toBeVisible();
  await expect(out.locator('.c2pa-node--depth-0')).toBeVisible();
  await expect(out.locator('.c2pa-node--depth-1')).toBeVisible();
  await expect(out.locator('.c2pa-action-item')).toHaveCount(3);
  await expect(out.locator('.c2pa-timeline')).toContainText('GPT-4o');

  // Filter for nested ingredient's agent: matching action & tree nodes stay visible, non-matching actions hide
  await page.locator('#tool-filter').fill('gpt-4o');
  await expect(out.locator('.c2pa-node--depth-0')).toBeVisible();
  await expect(out.locator('.c2pa-node--depth-1')).toBeVisible();
  await expect(out.locator('.c2pa-action-item', { hasText: 'GPT-4o' })).toBeVisible();
  await expect(out.locator('.c2pa-action-item', { hasText: 'c2pa.opened' })).toBeHidden();
  await page.locator('#tool-filter').fill('');

  // 2. /en/tools/ai-image-metadata-viewer/ with the same nested C2PA asset
  await page.goto('/en/tools/ai-image-metadata-viewer/');
  await page.locator('#tool-file-input').setInputFiles(EXPIRED_SAMPLE);
  await expect(out).toBeVisible({ timeout: 80000 });
  await expect(out.locator('.c2pa-provenance--tool')).toBeVisible();
  await expect(out.locator('.c2pa-node--depth-1')).toBeVisible();
  await expect(out.locator('.c2pa-timeline')).toContainText('c2pa.created');
});

test('tool filter collapses empty nested sections, shows live match count, zero-match state, and resets via clear or Escape', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto('/en/tools/ai-image-metadata-viewer/');
  await page.locator('#tool-file-input').setInputFiles(SAMPLE);
  const out = page.locator('#tool-output');
  await expect(out).toBeVisible({ timeout: 80000 });

  const filter = page.locator('#tool-filter');
  const count = page.locator('#tool-filter-count');
  await expect(count).toBeHidden();

  const totalSections = await out.locator('.tool-raw-section').count();
  expect(totalSections).toBeGreaterThan(2);

  // Filter for a term that matches only non-C2PA or specific sections and ensure empty sections collapse.
  await filter.fill('Firefly');
  await expect(count).toBeVisible();
  await expect(count).toContainText('of');
  const visibleEmptySections = await out.evaluate((root) => {
    return [...root.querySelectorAll('.tool-raw-section')].filter((sec) => {
      if (sec.style.display === 'none') return false;
      return ![...sec.querySelectorAll('[data-search]')].some((el) => el.style.display !== 'none');
    }).length;
  });
  expect(visibleEmptySections).toBe(0);

  // Unmatched query collapses all sections and shows the localized zero-match panel with clear button.
  await filter.fill('no-such-metadata-token-xyz');
  await expect(count).toContainText('0 of');
  const visibleSectionsOnZero = await out
    .locator('.tool-raw-section')
    .evaluateAll((els) => els.filter((el) => el.style.display !== 'none').length);
  expect(visibleSectionsOnZero).toBe(0);

  const emptyPanel = out.locator('.tool-filter-empty');
  await expect(emptyPanel).toBeVisible();
  await expect(emptyPanel).toContainText('no-such-metadata-token-xyz');

  // Clicking Clear filter restores all sections, hides counter & empty panel, and focuses #tool-filter.
  await emptyPanel.locator('.tool-filter-clear').click();
  await expect(filter).toHaveValue('');
  await expect(filter).toBeFocused();
  await expect(count).toBeHidden();
  await expect(emptyPanel).toHaveCount(0);
  const restoredSections = await out
    .locator('.tool-raw-section')
    .evaluateAll((els) => els.filter((el) => el.style.display !== 'none').length);
  expect(restoredSections).toBe(totalSections);

  // Pressing Escape inside #tool-filter clears an active query and restores all results.
  await filter.fill('no-such-metadata-token-xyz');
  await expect(emptyPanel).toBeVisible();
  await filter.press('Escape');
  await expect(filter).toHaveValue('');
  await expect(filter).toBeFocused();
  await expect(count).toBeHidden();
  await expect(emptyPanel).toHaveCount(0);
});

test('c2pa-viewer shows localized zero-match panel instead of a blank box', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/tools/c2pa-viewer/');
  await page.locator('#tool-file-input').setInputFiles(SAMPLE);
  const out = page.locator('#tool-output');
  const pre = out.locator('pre.tool-raw-json');
  await expect(pre).toBeVisible({ timeout: 80000 });

  await page.locator('#tool-filter').fill('nonexistent-field-999');
  await expect(pre).toBeHidden();
  const emptyPanel = out.locator('.tool-filter-empty');
  await expect(emptyPanel).toBeVisible();
  await expect(emptyPanel).toContainText('nonexistent-field-999');
  await expect(page.locator('#tool-filter-count')).toContainText('匹配 0 / 1 项');

  await emptyPanel.locator('.tool-filter-clear').click();
  await expect(pre).toBeVisible();
  await expect(emptyPanel).toHaveCount(0);
  await expect(page.locator('#tool-filter-count')).toBeHidden();
});

test('tool inspector validates acceptRules on picker, drop, and paste without loading WASM and warns on extra files', async ({
  page,
}) => {
  const wasmRequests = [];
  page.on('request', (req) => {
    if (req.url().includes('/pkg/aicheck')) wasmRequests.push(req.url());
  });

  await page.goto('/en/tools/png-parameter-extractor/');
  const status = page.locator('#tool-status');

  // 1. Picker rejects JPEG on PNG-only tool without loading WASM
  await page.locator('#tool-file-input').setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  });
  await expect(status).toHaveClass(/error/);
  await expect(status).toContainText('photo.jpg');
  await expect(status).toContainText('PNG');
  await expect(status.getByRole('button', { name: 'Choose another file' })).toBeVisible();
  expect(wasmRequests).toHaveLength(0);

  // 2. Drop rejects PDF without loading WASM
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['%PDF-1.4'], 'doc.pdf', { type: 'application/pdf' }));
    const dropEvent = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
    document.querySelector('#tool-drop-zone').dispatchEvent(dropEvent);
  });
  await expect(status).toContainText('doc.pdf');
  await expect(status).toContainText('PNG');
  expect(wasmRequests).toHaveLength(0);

  // 3. Paste rejects unsupported file without loading WASM
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    const pasteEvent = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: dt,
    });
    document.dispatchEvent(pasteEvent);
  });
  await expect(status).toContainText('notes.txt');
  expect(wasmRequests).toHaveLength(0);

  // 4. Multi-file drop inspects first valid file and warns about ignored extra file
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function inspectPngMetadata() {
          return {
            tool: 'png-parameter-extractor',
            parser_version: '0.2.0',
            mime_type: 'image/png',
            media_type: 'image',
            supported: true,
            summary: ['发现 1 个 PNG 文本块。'],
            warnings: [],
            signals: [],
            fields: [{ group: '基础', key: 'width', value: '512' }],
            blobs: [],
          };
        }
      `,
    });
  });

  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'first.png', { type: 'image/png' }));
    dt.items.add(
      new File([new Uint8Array([137, 80, 78, 71])], 'second.png', { type: 'image/png' }),
    );
    const dropEvent = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
    document.querySelector('#tool-drop-zone').dispatchEvent(dropEvent);
  });
  await expect(page.locator('#tool-output')).toBeVisible();
  await expect(status).toContainText('Ignored 1 extra file(s) (second.png)');
});

test('tool inspector surfaces localized WASM format errors with Choose another file recovery and safely renders unknown raw errors', async ({
  page,
}) => {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function inspectPngMetadata(bytes) {
          if (bytes[0] === 0xff) {
            throw new Error('PNG 参数提取器只支持 PNG 文件。请上传包含 tEXt / iTXt / zTXt 文本块的原始 PNG。');
          }
          if (bytes[0] === 0x00) {
            throw new Error('Unexpected chunk <img src=x onerror=alert(1)>');
          }
          return {
            tool: 'png-parameter-extractor',
            parser_version: '0.2.0',
            mime_type: 'image/png',
            media_type: 'image',
            supported: true,
            summary: ['发现 1 个 PNG 文本块。'],
            warnings: [],
            signals: [],
            fields: [{ group: '基础', key: 'width', value: '1024' }],
            blobs: [],
          };
        }
      `,
    });
  });

  await page.goto('/en/tools/png-parameter-extractor/');
  const status = page.locator('#tool-status');

  // 1. Spoofed .png (JPEG magic bytes) triggers localized WASM format error + Choose another file action
  await page.locator('#tool-file-input').setInputFiles({
    name: 'spoofed.png',
    mimeType: 'image/png',
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  });
  await expect(status).toHaveClass(/error/);
  await expect(status).toContainText('The PNG parameter extractor only supports PNG files.');
  const chooseBtn = status.getByRole('button', { name: 'Choose another file' });
  await expect(chooseBtn).toBeVisible();
  await expect(status.getByRole('button', { name: 'Retry' })).toHaveCount(0);

  // Clicking Choose another file triggers #tool-file-input.click()
  const pickerClicked = await page.evaluate(() => {
    let clicked = false;
    const input = document.querySelector('#tool-file-input');
    const origClick = input.click.bind(input);
    input.click = () => {
      clicked = true;
    };
    document.querySelector('#tool-status .status-retry-btn').click();
    input.click = origClick;
    return clicked;
  });
  expect(pickerClicked).toBe(true);

  // 2. Non-INSPECTOR_TEXT raw WASM error string is rendered safely via textContent
  await page.locator('#tool-file-input').setInputFiles({
    name: 'weird.png',
    mimeType: 'image/png',
    buffer: Buffer.from([0x00, 0x01, 0x02, 0x03]),
  });
  await expect(status).toHaveClass(/error/);
  await expect(status).toContainText('Unexpected chunk <img src=x onerror=alert(1)>');
  await expect(status.locator('img')).toHaveCount(0);

  // 3. Selecting a valid PNG recovers cleanly
  await page.locator('#tool-file-input').setInputFiles({
    name: 'valid.png',
    mimeType: 'image/png',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  });
  await expect(page.locator('#tool-output')).toBeVisible();
  await expect(status).not.toHaveClass(/error/);
  await expect(status).toContainText('Done');
});
