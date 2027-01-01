import { test, expect } from '@playwright/test';
import { publicScriptsVersion } from '../scripts/version-public-scripts.mjs';

// Browsers keep /scripts/*.js for days. A page must not pick up copies that were
// cached before the last deploy, because old and new scripts do not fit together.
test('pages never use scripts cached from an earlier deploy', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const version = publicScriptsVersion();
  const stale = [];
  const loaded = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Analytics and other third parties would make "networkidle" depend on the network.
  await page.route(
    (url) => url.hostname !== '127.0.0.1',
    (route) => route.abort(),
  );
  await page.route(/\/scripts\/(?:[\w-]+\.js|i18n\/[\w-]+\.json)/, async (route) => {
    const url = new URL(route.request().url());
    loaded.push(url.pathname);
    if (url.search === `?v=${version}`) return route.continue();
    stale.push(url.href);
    return route.fulfill({
      contentType: url.pathname.endsWith('.json') ? 'application/json' : 'text/javascript',
      body: url.pathname.endsWith('.json') ? '{}' : 'throw new Error("stale script")',
    });
  });

  for (const path of ['/', '/en/tools/ai-image-metadata-viewer/', '/ja/ai-illust-checker/']) {
    await page.goto(path, { waitUntil: 'networkidle' });
  }

  await page.goto('/en/');
  await page.evaluate(() =>
    localStorage.setItem(
      'aicheck_history',
      JSON.stringify([
        {
          name: 'old.png',
          size: 1,
          confidence: 'none',
          ts: Date.UTC(2026, 10, 5, 12),
          report: { file_name: 'old.png', signals: [], limitations: [] },
        },
      ]),
    ),
  );
  await page.reload();
  await page.locator('[data-history-act="share-link"]').click();
  await expect(page.locator('#status')).toContainText('Copied');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  await page.locator('.history-item').click();
  await expect(page.locator('#report [data-act="share-link"]')).toBeVisible();
  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.locator('[data-shared-receipt]')).toContainText('2026-11-05');

  expect(stale).toEqual([]);
  expect(errors).toEqual([]);
  for (const name of ['i18n', 'render', 'receipt', 'state', 'lang-init', 'hero-tilt']) {
    expect(loaded).toContain(`/scripts/${name}.js`);
  }
});
