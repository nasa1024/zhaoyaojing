import { test, expect } from '@playwright/test';
import { isNoindexPlatform, isRedirectedPlatform } from '../src/data/platform-indexing.js';

test('AI Image Metadata Viewer runs sample inspection locally and carries unified schema', async ({
  page,
  request,
}) => {
  await page.goto('/en/tools/ai-image-metadata-viewer/');

  await expect(page).toHaveTitle('AI Image Metadata Viewer: EXIF, XMP, PNG & C2PA | AICheck365');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('#tool-inspector')).toHaveAttribute(
    'data-tool',
    'ai-image-metadata-viewer',
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://www.aicheck365.com/en/tools/ai-image-metadata-viewer/',
  );

  await page.locator('[data-sample-url="/samples/generation-parameters.png"]').click();
  const out = page.locator('#tool-output');
  await expect(out).toBeVisible({ timeout: 80000 });
  await expect(out).toContainText(/ComfyUI|parameters|prompt/i);

  const html = await (await request.get('/en/tools/ai-image-metadata-viewer/')).text();
  expect(html).toContain('https://www.aicheck365.com/#organization');
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('https://www.aicheck365.com/en/tools/ai-image-metadata-viewer/');
});

test('Japanese general AI image checker is single-lang, indexed, and linked from /ja/ and /ja/ai-illust-checker/', async ({
  page,
  request,
}) => {
  await page.goto('/ja/ai-image-checker/');

  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('h1')).toContainText('AI画像判定ツール');
  await expect(page.locator('#file-input')).toHaveAttribute('accept', /image\/png/);
  await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);

  for (const source of ['/ja/', '/ja/ai-illust-checker/']) {
    const html = await (await request.get(source)).text();
    expect(html, source).toContain('href="/ja/ai-image-checker/"');
  }
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('https://www.aicheck365.com/ja/ai-image-checker/');
});

test('50 shell platform pages are marked noindex, follow and excluded from sitemap', async ({
  request,
}) => {
  const sitemap = await (await request.get('/sitemap-0.xml')).text();

  for (const path of ['/es/platforms/sora/', '/fr/platforms/gemini/', '/de/platforms/firefly/']) {
    const response = await request.get(path);
    expect(response.ok(), path).toBeTruthy();
    const html = await response.text();
    expect(html, path).toContain('content="noindex, follow"');
    expect(html, path).not.toContain('rel="alternate" hreflang=');
    expect(sitemap).not.toContain(`https://www.aicheck365.com${path}`);
  }
});

test('homepages and platform hubs never link to noindex or redirected platform guides', async ({
  request,
}) => {
  for (const lang of ['zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR']) {
    for (const path of [`/${lang}/`, `/${lang}/platforms/`]) {
      const html = await (await request.get(path)).text();
      const links = [...html.matchAll(/<a\b[^>]*href="(\/([\w-]+)\/platforms\/([a-z0-9-]+)\/)"/g)];
      expect(links.length, path).toBeGreaterThan(0);
      const unlisted = links
        .filter(([, , l, slug]) => isNoindexPlatform(l, slug) || isRedirectedPlatform(l, slug))
        .map(([, href]) => href);
      expect(unlisted, path).toEqual([]);
      expect(html, path).toContain(`href="/${lang}/platforms/comfyui/"`);
    }
  }
  // Hidden guides stay reachable through their full English version.
  const hub = await (await request.get('/zh-TW/platforms/')).text();
  expect(hub).toContain('href="/en/platforms/sora/"');
  expect(hub).toContain('href="/zh-TW/platforms/imagen/"');
});

test('tool pages and guides link to indexable platform guides in their body copy', async ({
  request,
}) => {
  const paths = ['/de/blog/how-to-detect-ai-videos/', '/ko/platforms/midjourney/'];
  for (const lang of ['zh-TW', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR']) {
    for (const tool of ['exif-xmp-reader', 'mp4-metadata-inspector', 'png-parameter-extractor']) {
      paths.push(`/${lang}/tools/${tool}/`);
    }
  }
  for (const path of paths) {
    const response = await request.get(path);
    if (response.status() === 404) continue;
    const main = (await response.text()).match(/<main[\s\S]*<\/main>/)?.[0] ?? '';
    expect(main, path).not.toBe('');
    const unlisted = [...main.matchAll(/href="(\/([\w-]+)\/platforms\/([a-z0-9-]+)\/)"/g)]
      .filter(([, , l, slug]) => isNoindexPlatform(l, slug) || isRedirectedPlatform(l, slug))
      .map(([, href]) => href);
    expect(unlisted, path).toEqual([]);
  }
});

test('ToolBase hubs expose Organization JSON-LD, ItemList, hamburger menu, and footer language links', async ({
  page,
  request,
}) => {
  for (const path of ['/tools/', '/en/tools/']) {
    await page.goto(path);
    await expect(page.locator('#hamburger')).toHaveCount(1);
    await expect(page.locator('.footer-langs a')).toHaveCount(9);

    const html = await (await request.get(path)).text();
    expect(html).toContain('"@type":"ItemList"');
    expect(html).toContain('https://www.aicheck365.com/#organization');
  }
});
