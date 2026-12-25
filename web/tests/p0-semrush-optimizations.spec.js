import { test, expect } from '@playwright/test';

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
