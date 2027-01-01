import { test, expect } from '@playwright/test';

async function installGtagCapture(page) {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem('aicheck_consent_v1');
    } catch {}
    window.__ga_calls__ = [];
    window.gtag = function (type, name, params) {
      window.__ga_calls__.push({ type, name, params: params || {} });
    };
  });
}

function gaCalls(page) {
  return page.evaluate(() => window.__ga_calls__ || []);
}

test('EEA-style locales default Google consent to denied and show choices', async ({ page }) => {
  await installGtagCapture(page);
  await page.goto('/de/');
  await expect(page.locator('#consent-banner')).toBeVisible();

  const calls = await gaCalls(page);
  const defaults = calls.find((call) => call.type === 'consent' && call.name === 'default');
  expect(defaults.params).toMatchObject({
    ad_storage: 'denied',
    analytics_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
});

test('consent choice updates Google consent mode with grouped analytics only', async ({ page }) => {
  await installGtagCapture(page);
  await page.goto('/de/');
  await page.locator('[data-consent-choice="granted_all"]').click();
  await expect(page.locator('#consent-banner')).toHaveCount(0);

  const calls = await gaCalls(page);
  const update = calls.find((call) => call.type === 'consent' && call.name === 'update');
  expect(update.params).toMatchObject({
    ad_storage: 'granted',
    analytics_storage: 'granted',
    ad_user_data: 'granted',
    ad_personalization: 'granted',
  });
  const event = calls.find((call) => call.type === 'event' && call.name === 'consent_update');
  expect(event.params).toEqual({ consent_state_group: 'granted_all' });
});

test('non-EEA default route grants consent defaults without showing a banner', async ({ page }) => {
  await installGtagCapture(page);
  await page.goto('/en/');
  await expect(page.locator('#consent-banner')).toHaveCount(0);

  const calls = await gaCalls(page);
  const defaults = calls.find((call) => call.type === 'consent' && call.name === 'default');
  expect(defaults.params.analytics_storage).toBe('granted');
  expect(defaults.params.ad_storage).toBe('granted');
});

test('ad slots stay hidden when empty, reserve space when active, and stay away from dedicated tool controls', async ({
  page,
}) => {
  await page.goto('/');
  const slotLocator = page.locator('.ad-slot');
  const count = await slotLocator.count();
  expect(count).toBeGreaterThan(0);

  for (let i = 0; i < count; i += 1) {
    await expect(slotLocator.nth(i)).toHaveAttribute('data-ad-state', 'empty');
    await expect(slotLocator.nth(i)).not.toBeVisible();
  }

  await slotLocator.evaluateAll((els) => {
    els.forEach((el) => el.setAttribute('data-ad-state', 'active'));
  });

  for (let i = 0; i < count; i += 1) {
    await expect(slotLocator.nth(i)).toBeVisible();
  }

  const slots = await slotLocator.evaluateAll((els) =>
    els.map((el) => ({
      placement: el.getAttribute('data-ad-placement'),
      minHeight: Number.parseFloat(getComputedStyle(el).minHeight),
    })),
  );
  for (const slot of slots) {
    expect(slot.minHeight).toBeGreaterThanOrEqual(90);
  }
  expect(slots.map((slot) => slot.placement)).toContain('after-methodology');

  await page.goto('/tools/c2pa-validator/');
  await expect(page.locator('#tool-inspector .ad-slot')).toHaveCount(0);
});

test('no AdSense request, unit or placeholder ID ships while AdSense is unconfigured', async ({
  page,
  request,
}) => {
  const adRequests = [];
  page.on('request', (req) => {
    if (req.url().includes('googlesyndication.com')) adRequests.push(req.url());
  });

  for (const route of ['/', '/en/', '/en/blog/metadata-vs-ai-classifier-detection/']) {
    const html = await (await request.get(route)).text();
    expect(html, route).not.toContain('ca-pub-');
    expect(html, route).not.toContain('adsbygoogle');
    await page.goto(route, { waitUntil: 'load' });
  }
  expect(adRequests).toEqual([]);

  await page.goto('/en/platforms/comfyui/');
  await expect(page.locator('#tool-inspector')).toBeVisible();
  await expect(page.locator('#tool-inspector .ad-slot')).toHaveCount(0);

  await page.goto('/en/platforms/firefly/');
  await expect(page.locator('a[href*="/go/"]')).toHaveCount(0);
});
