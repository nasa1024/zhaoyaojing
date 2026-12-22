import { test, expect } from '@playwright/test';

for (const [label, url] of [
  ['Base layout', '/en/'],
  ['ToolBase layout', '/en/tools/'],
]) {
  test(`${label}: skip link is first focusable element and moves focus to #main-content`, async ({ page }) => {
    await page.goto(url);

    await page.keyboard.press('Tab');
    const skipLink = page.locator('a.skip-link[href="#main-content"]');
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();

    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();
  });

  test(`${label}: changing #lang-switch does not navigate until #lang-submit is activated`, async ({ page }) => {
    await page.goto(url);
    const beforeUrl = page.url();

    await page.locator('#lang-switch').selectOption('ja');
    await page.waitForTimeout(250);
    expect(page.url()).toBe(beforeUrl);
    await expect(page.locator('#lang-switch')).toHaveValue('ja');

    await page.locator('#lang-submit').click();
    const expectedPath = url === '/en/' ? '/ja/' : '/ja/tools/';
    await page.waitForURL(expectedPath);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  });

  test(`${label}: #mobile-menu dismisses on Escape (restoring focus to #hamburger) and outside click`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url);

    const hamburger = page.locator('#hamburger');
    const mobileMenu = page.locator('#mobile-menu');

    await hamburger.click();
    await expect(mobileMenu).toHaveClass(/\bopen\b/);
    await expect(hamburger).toHaveAttribute('aria-expanded', 'true');
    await expect(mobileMenu).toHaveAttribute('aria-hidden', 'false');

    await mobileMenu.locator('a').first().focus();
    await page.keyboard.press('Escape');
    await expect(mobileMenu).not.toHaveClass(/\bopen\b/);
    await expect(hamburger).toHaveAttribute('aria-expanded', 'false');
    await expect(mobileMenu).toHaveAttribute('aria-hidden', 'true');
    await expect(hamburger).toBeFocused();

    // Reopen and dismiss via outside click
    await hamburger.click();
    await expect(mobileMenu).toHaveClass(/\bopen\b/);
    await page.locator('footer.site-footer').click({ force: true });
    await expect(mobileMenu).not.toHaveClass(/\bopen\b/);
    await expect(hamburger).toHaveAttribute('aria-expanded', 'false');
    await expect(mobileMenu).toHaveAttribute('aria-hidden', 'true');
  });
}

test('history items open saved detection reports with Enter and Space without page scrolling on Space', async ({ page }) => {
  await page.addInitScript(() => {
    const sampleReport = {
      file_name: 'sample-ai.png',
      file_size: 12345,
      file_type: 'image/png',
      ai_generated: true,
      overall_confidence: 'high',
      signals: [
        {
          category: 'metadata',
          source: 'PNG Text Chunk',
          confidence: 'high',
          description: 'Stable Diffusion parameters found',
          raw: 'Steps: 20, Sampler: Euler',
        },
      ],
    };
    const secondReport = {
      ...sampleReport,
      file_name: 'second-ai.png',
      overall_confidence: 'medium',
    };
    localStorage.setItem('aicheck_history', JSON.stringify([
      {
        name: sampleReport.file_name,
        size: sampleReport.file_size,
        confidence: sampleReport.overall_confidence,
        ai: sampleReport.ai_generated,
        signals: sampleReport.signals.length,
        ts: Date.now(),
        report: sampleReport,
      },
      {
        name: secondReport.file_name,
        size: secondReport.file_size,
        confidence: secondReport.overall_confidence,
        ai: secondReport.ai_generated,
        signals: secondReport.signals.length,
        ts: Date.now() - 60000,
        report: secondReport,
      },
    ]));
  });

  await page.goto('/en/');

  const items = page.locator('.history-item');
  await expect(items).toHaveCount(2);

  // Activate first history item with Enter
  await items.nth(0).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#report')).not.toHaveClass(/\bhidden\b/);
  await expect(page.locator('#report')).toContainText('sample-ai.png');

  // Activate second history item with Space and verify Space keydown default was prevented
  await items.nth(1).focus();
  const spacePrevented = await page.evaluate(() => {
    let prevented = false;
    const el = document.querySelectorAll('.history-item')[1];
    el.addEventListener('keydown', (e) => {
      if (e.key === ' ') prevented = e.defaultPrevented;
    }, { once: true });
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    return prevented;
  });
  expect(spacePrevented).toBe(true);
  await expect(page.locator('#report')).toContainText('second-ai.png');
});

for (const [label, url] of [
  ['Base layout', '/de/'],
  ['ToolBase layout', '/de/tools/'],
]) {
  test(`${label}: consent banner focuses interactive control, dismisses on Escape, restores focus, and keeps footer focus unobscured`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    await page.goto(url);
    const banner = page.locator('#consent-banner');
    await expect(banner).toBeVisible();

    // Focus moved inside #consent-banner on mount
    const focusInsideBanner = await page.evaluate(() => {
      const b = document.getElementById('consent-banner');
      return Boolean(b && b.contains(document.activeElement));
    });
    expect(focusInsideBanner).toBe(true);

    // Tabbing / focusing a footer link at the bottom of the page stays above the fixed consent banner
    const lastFooterLink = page.locator('footer.site-footer a').last();
    await lastFooterLink.scrollIntoViewIfNeeded();
    await lastFooterLink.focus();

    const geometry = await page.evaluate(() => {
      const link = document.activeElement;
      const b = document.getElementById('consent-banner');
      const linkRect = link.getBoundingClientRect();
      const bannerRect = b.getBoundingClientRect();
      return {
        linkBottom: linkRect.bottom,
        linkTop: linkRect.top,
        bannerTop: bannerRect.top,
        scrollPaddingBottom: Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom),
      };
    });
    expect(geometry.scrollPaddingBottom).toBeGreaterThanOrEqual(120);
    expect(geometry.linkBottom).toBeLessThanOrEqual(geometry.bannerTop);

    // Pressing Escape dismisses #consent-banner
    await page.keyboard.press('Escape');
    await expect(banner).toHaveCount(0);

    // Re-trigger banner from a focused control and verify focus restoration on Escape
    const triggerBtn = page.locator('#theme-toggle');
    await triggerBtn.focus();
    await expect(triggerBtn).toBeFocused();
    await page.evaluate(async () => {
      await import('/scripts/consent.js?reopen=1');
    });
    await expect(banner).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(banner).toHaveCount(0);
    await expect(triggerBtn).toBeFocused();

    await context.close();
  });
}
