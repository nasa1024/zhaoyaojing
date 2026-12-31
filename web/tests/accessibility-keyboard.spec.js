import { test, expect } from '@playwright/test';

test.describe('Keyboard and focus accessibility across Base and ToolBase layouts', () => {
  for (const route of ['/en/', '/en/platforms/midjourney/', '/en/tools/']) {
    test(`skip link bypasses header to #main-content on ${route}`, async ({ page }) => {
      await page.goto(route);

      await page.keyboard.press('Tab');
      const skipLink = page.locator('.skip-link');
      await expect(skipLink).toBeFocused();
      await expect(skipLink).toBeVisible();

      const box = await skipLink.boundingBox();
      expect(box && box.width > 40 && box.height > 20).toBeTruthy();

      await page.keyboard.press('Enter');
      await expect(page.locator('#main-content')).toBeFocused();

      // Next Tab moves into page content after the site header
      await page.keyboard.press('Tab');
      const insideHeader = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('header.site-header')),
      );
      expect(insideHeader).toBe(false);
    });
  }

  for (const route of ['/en/', '/en/tools/exif-xmp-reader/']) {
    test(`language disclosure menu navigates only on activation and closes on Escape on ${route}`, async ({
      page,
    }) => {
      await page.goto(route);

      const toggle = page.locator('#lang-switch');
      const menu = page.locator('#lang-menu');

      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toggle).toHaveAttribute('aria-controls', 'lang-menu');
      await expect(menu).toBeHidden();

      await toggle.focus();
      await page.keyboard.press('Enter');

      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(menu).toBeVisible();
      await expect(menu.locator('a[lang="en"]')).toHaveAttribute('aria-current', 'true');
      await expect(menu.locator('a[lang="en"]')).toBeFocused();

      const startUrl = page.url();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      expect(page.url()).toBe(startUrl);

      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toggle).toBeFocused();

      // Re-open and activate Japanese link with Enter
      await page.keyboard.press('Enter');
      await expect(menu).toBeVisible();
      const jaLink = menu.locator('a[lang="ja"]');
      await expect(jaLink).toHaveAttribute('hreflang', 'ja');
      await jaLink.focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(
        route.startsWith('/en/tools/') ? '/ja/tools/exif-xmp-reader/' : '/ja/',
      );
    });
  }

  test('history items are native buttons operable with click, Enter, and Space', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const sampleHistory = [
        {
          name: 'keyboard-sample.png',
          size: 2048,
          confidence: 'strong',
          ai: true,
          signals: 1,
          ts: Date.now() - 60_000,
          report: {
            file_name: 'keyboard-sample.png',
            mime_type: 'image/png',
            file_size: 2048,
            ai_generated: true,
            overall_confidence: 'strong',
            signals: [
              {
                name: 'C2PA Content Credentials',
                confidence: 'strong',
                source: 'c2pa',
                detail: 'Synthetic test signal for keyboard history check',
              },
            ],
          },
        },
      ];
      localStorage.setItem('aicheck_history', JSON.stringify(sampleHistory));
    });

    await page.goto('/en/');
    const historyItem = page.locator('#history-list .history-item').first();
    await expect(historyItem).toBeVisible();

    const tagInfo = await historyItem.evaluate((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type'),
    }));
    expect(tagInfo).toEqual({ tag: 'BUTTON', type: 'button' });

    // Activate via Enter
    await historyItem.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#report')).toBeVisible();
    await expect(page.locator('#report')).toContainText('keyboard-sample.png');

    // Reset report visibility and activate via Space
    await page.evaluate(() => {
      document.getElementById('report')?.classList.add('hidden');
      document.getElementById('empty-state')?.classList.remove('hidden');
    });
    await expect(page.locator('#report')).toBeHidden();
    await historyItem.focus();
    await page.keyboard.press('Space');
    await expect(page.locator('#report')).toBeVisible();
  });

  for (const route of ['/en/', '/en/tools/']) {
    test(`mobile menu supports Escape and outside-click dismissal with focus return on ${route}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(route);

      const hamburger = page.locator('#hamburger');
      const mobileMenu = page.locator('#mobile-menu');

      await expect(hamburger).toBeVisible();
      await hamburger.focus();
      await page.keyboard.press('Enter');

      await expect(mobileMenu).toHaveClass(/open/);
      await expect(hamburger).toHaveAttribute('aria-expanded', 'true');
      await expect(mobileMenu).toHaveAttribute('aria-hidden', 'false');
      await expect(mobileMenu.locator('.mobile-link').first()).toBeFocused();

      // Dismiss with Escape -> focus returns to #hamburger
      await page.keyboard.press('Escape');
      await expect(mobileMenu).not.toHaveClass(/open/);
      await expect(hamburger).toHaveAttribute('aria-expanded', 'false');
      await expect(mobileMenu).toHaveAttribute('aria-hidden', 'true');
      await expect(hamburger).toBeFocused();

      // Re-open and dismiss with outside click -> focus returns to #hamburger
      await hamburger.click();
      await expect(mobileMenu).toHaveClass(/open/);
      await page.locator('main h1').first().click();
      await expect(mobileMenu).not.toHaveClass(/open/);
      await expect(hamburger).toHaveAttribute('aria-expanded', 'false');
      await expect(hamburger).toBeFocused();
    });
  }

  for (const route of ['/de/', '/de/tools/']) {
    test(`consent dialog manages focus, dismisses on Escape, and keeps footer links unobscured on ${route}`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await context.newPage();

      await page.goto(route);
      const banner = page.locator('#consent-banner');
      await expect(banner).toBeVisible();

      // Focus moved inside #consent-banner on mount
      const focusInsideBanner = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('#consent-banner')),
      );
      expect(focusInsideBanner).toBe(true);

      // html has dynamic scroll-padding-bottom >= banner height
      const paddingInfo = await page.evaluate(() => {
        const htmlStyle = getComputedStyle(document.documentElement);
        const bannerRect = document.getElementById('consent-banner')?.getBoundingClientRect();
        return {
          scrollPaddingBottom: Number.parseFloat(htmlStyle.scrollPaddingBottom) || 0,
          bannerHeight: bannerRect?.height || 0,
        };
      });
      expect(paddingInfo.scrollPaddingBottom).toBeGreaterThanOrEqual(paddingInfo.bannerHeight);

      // Focus a footer link while consent banner is visible and verify it is not obscured by the banner
      const lastFooterLink = page.locator('.site-footer a').last();
      await lastFooterLink.scrollIntoViewIfNeeded();
      await lastFooterLink.focus();

      const overlapCheck = await page.evaluate(() => {
        const activeRect = document.activeElement?.getBoundingClientRect();
        const bannerRect = document.getElementById('consent-banner')?.getBoundingClientRect();
        if (!activeRect || !bannerRect) return null;
        return {
          activeBottom: activeRect.bottom,
          bannerTop: bannerRect.top,
        };
      });
      expect(overlapCheck).not.toBeNull();
      expect(overlapCheck.activeBottom).toBeLessThanOrEqual(overlapCheck.bannerTop + 1);

      // Dismissing with Escape removes the banner and clears scroll-padding-bottom
      await page.keyboard.press('Escape');
      await expect(banner).toHaveCount(0);

      const clearedPadding = await page.evaluate(
        () =>
          Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0,
      );
      expect(clearedPadding).toBe(0);

      await context.close();
    });
  }

  test('consent dialog restores focus to prior focused element when dismissed', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    let releaseConsentScript;
    const consentReady = new Promise((resolve) => {
      releaseConsentScript = resolve;
    });
    await page.route('**/scripts/consent.js*', async (route) => {
      await consentReady;
      await route.continue();
    });

    await page.goto('/de/', { waitUntil: 'commit' });
    await page.locator('.site-logo').waitFor({ state: 'visible' });
    await page.locator('.site-logo').focus();
    await expect(page.locator('.site-logo')).toBeFocused();

    releaseConsentScript();

    const banner = page.locator('#consent-banner');
    await expect(banner).toBeVisible();

    await expect
      .poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('#consent-banner'))))
      .toBe(true);

    await page.keyboard.press('Escape');
    await expect(banner).toHaveCount(0);
    await expect(page.locator('.site-logo')).toBeFocused();

    await context.close();
  });
});
