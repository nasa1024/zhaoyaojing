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
    `Expected one of ${terms.join(' | ')} in output:\n${text.slice(0, 2000)}`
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

test('Tools nav uses localized hubs where available and falls back to English elsewhere', async ({ page }) => {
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

test('C2PA viewer body copy is server-rendered at default and English URLs', async ({ browser }) => {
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
  page.on('request', (r) => { if (r.url().includes('/pkg/aicheck')) wasmRequests.push(r.url()); });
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
  await expect(out.locator('.tool-raw-badge')).toContainText('valid');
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
        writeText: async (text) => { window.__COPIED_TEXT__ = text; },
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

test('C2PA tool separates signature validity, trust, tamper, expiry, and no-manifest states', async ({ page }) => {
  test.setTimeout(180000);
  const cases = [
    {
      sample: SAMPLE,
      expectedStates: ['valid', 'trusted'],
      expectedText: ['Status summary', 'Manifest', 'Found', 'Signature validity', 'Cryptographically valid', 'Trust status'],
      anyText: ['Signature valid, signer not trusted here', 'Signer trusted by this engine'],
    },
    {
      sample: EXPIRED_SAMPLE,
      expectedStates: ['invalid'],
      expectedText: ['Status summary', 'Signature validity', 'Invalid or unverifiable', 'Problem summary'],
      anyText: ['Certificate expired', 'Signer is not in the trust list', 'Signature validation issue'],
    },
    {
      sample: TAMPERED_SAMPLE,
      expectedStates: ['invalid'],
      expectedText: ['Status summary', 'Signature validity', 'Invalid or unverifiable', 'Problem summary'],
      anyText: ['Content hash mismatch', 'Signature validation issue'],
    },
    {
      sample: NO_MANIFEST_SAMPLE,
      expectedStates: ['unsigned'],
      expectedText: ['Status summary', 'Manifest', 'Not found', 'Signature validity', 'No C2PA signature found', 'Problem summary', 'No readable C2PA manifest', 'No C2PA manifest found in this file.'],
    },
  ];

  for (const c of cases) {
    const out = await analyzeC2paFixture(page, c.sample);
    const report = await page.evaluate(() => window.__AICHECK_TOOL_LAST__);
    expect(c.expectedStates).toContain(report.state);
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

test('C2PA tool is distinct from the homepage verdict UI (no A/B/C/D verdict)', async ({ page }) => {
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
      'href', `https://www.aicheck365.com${route}`
    );
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(7);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute(
      'href', `https://www.aicheck365.com/en${route}`
    );
    await expect(page.locator('link[rel="alternate"][hreflang="zh-CN"]')).toHaveAttribute(
      'href', `https://www.aicheck365.com${route}`
    );
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
      'href', `https://www.aicheck365.com/en${route}`
    );
    await expect(page.locator('link[rel="alternate"][hreflang="es"]')).toHaveCount(0);

    await page.goto(`/en${route}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href', `https://www.aicheck365.com/en${route}`
    );
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(7);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute(
      'href', `https://www.aicheck365.com/en${route}`
    );
    await expect(page.locator('link[rel="alternate"][hreflang="zh-CN"]')).toHaveAttribute(
      'href', `https://www.aicheck365.com${route}`
    );
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
      'href', `https://www.aicheck365.com/en${route}`
    );
    await expect(page.locator('link[rel="alternate"][hreflang="es"]')).toHaveCount(0);
  }
});

test('language switch keeps supported tool paths and avoids unsupported tool locales', async ({ page }) => {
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

test('C2PA validator renders non-HTTP(S) validation_status URLs as escaped text instead of clickable links', async ({ page }) => {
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

  const hrefs = await out.locator('a[href]').evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  expect(hrefs).toEqual(['https://c2pa.org/specifications/']);

  const codeRefs = await out.locator('code.tool-raw-ref').allTextContents();
  expect(codeRefs).toEqual([
    'javascript:void(0)',
    'data:text/html,<script>alert(1)</script>',
    'self#jumbf=/c2pa/urn:uuid:1234/c2pa.assertions/c2pa.hash.data',
  ]);
  await expect(out.locator('script')).toHaveCount(0);
});

test('all 30 dedicated tool routes and AI Image Metadata Viewer render sample triggers and disabled empty toolbar', async ({ request }) => {
  test.setTimeout(120000);
  const prefixes = ['', '/zh-TW', '/en', '/ja', '/ko', '/de'];
  const expectedSamples = {
    'c2pa-validator': ['/samples/verified-ai-credentials.jpg', '/samples/tampered-signature.jpg'],
    'c2pa-viewer': ['/samples/verified-ai-credentials.jpg', '/samples/tampered-signature.jpg'],
    'exif-xmp-reader': ['/samples/verified-ai-credentials.jpg'],
    'png-parameter-extractor': ['/samples/generation-parameters.png'],
    'mp4-metadata-inspector': ['/samples/unboxing-video.mp4'],
  };

  for (const prefix of prefixes) {
    for (const [slug, urls] of Object.entries(expectedSamples)) {
      const pathname = `${prefix}/tools/${slug}/`;
      const response = await request.get(pathname);
      expect(response.ok(), pathname).toBeTruthy();
      const html = await response.text();
      for (const url of urls) {
        expect(html, pathname).toContain(`data-sample-url="${url}"`);
      }
      expect(html, pathname).toMatch(/<input[^>]*id="tool-filter"[^>]*disabled/);
      expect(html, pathname).toMatch(/<button[^>]*id="tool-copy"[^>]*disabled/);
      expect(html, pathname).toMatch(/<button[^>]*id="tool-export"[^>]*disabled/);
    }
  }

  const viewerResp = await request.get('/en/tools/ai-image-metadata-viewer/');
  expect(viewerResp.ok()).toBeTruthy();
  const viewerHtml = await viewerResp.text();
  expect(viewerHtml).toMatch(/<input[^>]*id="tool-filter"[^>]*disabled/);
  expect(viewerHtml).toMatch(/<button[^>]*id="tool-copy"[^>]*disabled/);
  expect(viewerHtml).toMatch(/<button[^>]*id="tool-export"[^>]*disabled/);
});

test('empty toolbar controls start disabled with non-interactive styling and enable after sample click', async ({ page }) => {
  test.setTimeout(120000);
  const cases = [
    {
      path: '/en/tools/png-parameter-extractor/',
      sampleUrl: '/samples/generation-parameters.png',
      expectedText: /ComfyUI|PNG|prompt/i,
    },
    {
      path: '/ja/tools/c2pa-validator/',
      sampleUrl: '/samples/verified-ai-credentials.jpg',
      expectedText: /valid|trusted/i,
    },
    {
      path: '/tools/mp4-metadata-inspector/',
      sampleUrl: '/samples/unboxing-video.mp4',
      expectedText: /MP4|Google/i,
    },
    {
      path: '/en/tools/ai-image-metadata-viewer/',
      sampleUrl: '/samples/generation-parameters.png',
      expectedText: /ComfyUI|prompt/i,
    },
  ];

  for (const c of cases) {
    await page.goto(c.path);
    const filter = page.locator('#tool-filter');
    const copy = page.locator('#tool-copy');
    const exportBtn = page.locator('#tool-export');

    await expect(filter).toBeVisible();
    await expect(copy).toBeVisible();
    await expect(exportBtn).toBeVisible();
    await expect(filter).toBeDisabled();
    await expect(copy).toBeDisabled();
    await expect(exportBtn).toBeDisabled();

    const styles = await page.evaluate(() => {
      const f = getComputedStyle(document.querySelector('#tool-filter'));
      const b = getComputedStyle(document.querySelector('#tool-copy'));
      return { filterCursor: f.cursor, btnCursor: b.cursor, btnTransform: b.transform };
    });
    expect(styles.filterCursor).toBe('not-allowed');
    expect(styles.btnCursor).toBe('not-allowed');
    expect(styles.btnTransform).toBe('none');

    const sampleBtn = page.locator(`[data-sample-url="${c.sampleUrl}"]`);
    await expect(sampleBtn).toBeVisible();
    await expect(sampleBtn).toBeEnabled();
    await sampleBtn.click();

    const out = page.locator('#tool-output');
    await expect(out).toBeVisible({ timeout: 80000 });
    await expect(out).toContainText(c.expectedText);

    await expect(filter).toBeEnabled();
    await expect(copy).toBeEnabled();
    await expect(exportBtn).toBeEnabled();
    await expect(sampleBtn).toBeEnabled();
  }
});

test('sample buttons disable while a sample run is in progress to prevent duplicate fetches', async ({ page }) => {
  test.setTimeout(90000);
  let fetchCount = 0;
  let releaseFetch;
  const fetchStarted = new Promise((resolve) => {
    page.route('**/samples/verified-ai-credentials.jpg', async (route) => {
      fetchCount += 1;
      resolve();
      await new Promise((r) => { releaseFetch = r; });
      await route.continue();
    });
  });

  await page.goto('/en/tools/c2pa-validator/');
  const fireflyBtn = page.locator('[data-sample-url="/samples/verified-ai-credentials.jpg"]');
  const tamperedBtn = page.locator('[data-sample-url="/samples/tampered-signature.jpg"]');

  await fireflyBtn.click();
  await fetchStarted;

  await expect(fireflyBtn).toBeDisabled();
  await expect(tamperedBtn).toBeDisabled();
  await fireflyBtn.click({ force: true });
  expect(fetchCount).toBe(1);

  releaseFetch();
  await expect(page.locator('#tool-output')).toBeVisible({ timeout: 80000 });
  await expect(fireflyBtn).toBeEnabled();
  await expect(tamperedBtn).toBeEnabled();
});
