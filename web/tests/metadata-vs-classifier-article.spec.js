import { test, expect } from '@playwright/test';

const SLUG = 'metadata-vs-ai-classifier-detection';
const SITE = 'https://www.aicheck365.com';
const LANGS = ['en', 'zh-TW', 'ja'];

for (const lang of LANGS) {
  test(`${lang} metadata vs classifier article is indexable and complete`, async ({
    page,
    request,
  }) => {
    await page.goto(`/${lang}/blog/${SLUG}/`);

    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `${SITE}/${lang}/blog/${SLUG}/`,
    );
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(4);
    for (const [hreflang, target] of [...LANGS.map((l) => [l, l]), ['x-default', 'en']]) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${hreflang}"]`)).toHaveAttribute(
        'href',
        `${SITE}/${target}/blog/${SLUG}/`,
      );
    }

    const article = page.locator('.content-article');
    await expect(article.locator('table')).toHaveCount(2);
    for (const term of ['C2PA', 'Hive', 'SynthID', 'DWT-DCT', 'trainedAlgorithmicMedia']) {
      await expect(article).toContainText(term);
    }
    // The engine skips other WAV files and very short ones.
    await expect(article).toContainText('16-bit PCM WAV');
    // Gemini and SynthID Detector cover different things, so both are explained.
    const googleChecks = article.locator('#google-checks + ul > li');
    await expect(googleChecks).toHaveCount(4);
    await expect(googleChecks.first()).toContainText('Gemini');
    await expect(googleChecks.nth(1)).toContainText('Content Credentials');
    await expect(
      article.locator('.source-list a[href^="https://support.google.com/gemini/answer/16722517"]'),
    ).toHaveCount(1);
    await expect(article.locator('.source-list a[href^="https://docs.thehive.ai/"]')).toHaveCount(
      1,
    );

    const index = await (await request.get(`/${lang}/blog/`)).text();
    expect(index).toContain(`href="/${lang}/blog/${SLUG}/"`);
    const home = await (await request.get(`/${lang}/`)).text();
    expect(home).toContain(`href="/${lang}/blog/${SLUG}/"`);
    const sitemap = await (await request.get('/sitemap-0.xml')).text();
    expect(sitemap).toContain(`${SITE}/${lang}/blog/${SLUG}/`);
  });
}
