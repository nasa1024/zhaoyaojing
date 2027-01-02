import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_MP4_FIXTURE = path.join(__dirname, '../public/samples/signed-video.mp4');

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

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6p0AAAAASUVORK5CYII=',
  'base64',
);

function buildMockWasmModule({ analyzeDelayMs = 0 } = {}) {
  return `
    export default async function init() {}
    export function initPanicHook() {}
    export async function analyzeMedia(bytes, name) {
      if (${analyzeDelayMs} > 0) {
        await new Promise((resolve) => setTimeout(resolve, ${analyzeDelayMs}));
      }
      return {
        ai_generated: false,
        overall_confidence: 'low',
        file_name: name || 'sample.png',
        mime_type: 'image/png',
        media_type: 'image',
        mode: 'browser-image-alpha',
        signals: [],
        limitations: [],
      };
    }
    export async function analyzeImage(bytes, name) {
      return analyzeMedia(bytes, name);
    }
    export async function inspectExifXmp() {
      return {
        tool: 'exif-xmp-reader',
        supported: true,
        mime_type: 'image/png',
        media_type: 'image',
        summary: ['PNG metadata inspected'],
        fields: [{ key: 'Software', value: 'Test', source: 'PNG tEXt' }],
        signals: [],
        warnings: [],
        blobs: [],
      };
    }
  `;
}

test.describe('Transient cancel control focus handoff (WCAG 2.2 SC 2.4.3)', () => {
  for (const [label, viewport, key] of [
    ['desktop', { width: 1280, height: 800 }, 'Enter'],
    ['mobile', { width: 390, height: 844 }, 'Space'],
  ]) {
    test(`detector URL fetch cancel via ${key} moves focus to #url-input on ${label}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      const stalledUrl = `https://slow.example.test/detector-cancel-${label}.png`;
      let releaseRoute;
      const routeStarted = new Promise((resolve) => {
        page.route(stalledUrl, async (route) => {
          resolve();
          await new Promise((done) => {
            releaseRoute = done;
          });
          await route.abort('aborted').catch(() => {});
        });
      });

      await page.goto('/en/');
      await page.fill('#url-input', stalledUrl);
      await page.click('#url-load-btn');
      await routeStarted;

      const cancelBtn = page.locator('#cancel-btn');
      await expect(cancelBtn).toBeVisible();
      await expect(cancelBtn).toBeEnabled();

      await cancelBtn.focus();
      await expect(cancelBtn).toBeFocused();
      await page.keyboard.press(key);

      await expect(cancelBtn).toBeHidden();
      await expect(page.locator('#status')).toContainText('URL fetch cancelled');
      await expect(page.locator('#url-input')).toBeEnabled();
      await expect(page.locator('#url-input')).toBeFocused();

      releaseRoute?.();
    });
  }

  test('detector analysis cancel via Enter moves focus to #analyze-btn when enabled', async ({
    page,
  }) => {
    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: buildMockWasmModule({ analyzeDelayMs: 5000 }),
      });
    });

    await page.goto('/en/');
    await page.setInputFiles('#file-input', [
      { name: 'queued-photo.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);

    await page.click('#analyze-btn');
    const cancelBtn = page.locator('#cancel-btn');
    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn).toBeEnabled();

    await cancelBtn.focus();
    await expect(cancelBtn).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(cancelBtn).toBeHidden();
    await expect(page.locator('#analyze-btn')).toBeEnabled();
    await expect(page.locator('#analyze-btn')).toBeFocused();
  });

  test('detector passive completion while focused on #cancel-btn moves focus to #analyze-btn', async ({
    page,
  }) => {
    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: buildMockWasmModule({ analyzeDelayMs: 350 }),
      });
    });

    await page.goto('/en/');
    await page.setInputFiles('#file-input', [
      { name: 'passive-photo.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);

    await page.click('#analyze-btn');
    const cancelBtn = page.locator('#cancel-btn');
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.focus();
    await expect(cancelBtn).toBeFocused();

    // Wait for analysis to finish naturally without activating cancel
    await expect(cancelBtn).toBeHidden();
    await expect(page.locator('#report')).toBeVisible();
    await expect(page.locator('#analyze-btn')).toBeEnabled();
    await expect(page.locator('#analyze-btn')).toBeFocused();
  });

  test('detector leaves focus untouched when focus is on #history-toggle during URL cancel', async ({
    page,
  }) => {
    const stalledUrl = 'https://slow.example.test/unfocused-cancel.png';
    let releaseRoute;
    const routeStarted = new Promise((resolve) => {
      page.route(stalledUrl, async (route) => {
        resolve();
        await new Promise((done) => {
          releaseRoute = done;
        });
        await route.abort('failed').catch(() => {});
      });
    });

    await page.goto('/en/');
    await page.fill('#url-input', stalledUrl);
    await page.click('#url-load-btn');
    await routeStarted;

    await expect(page.locator('#cancel-btn')).toBeVisible();
    const historyToggle = page.locator('#history-toggle');
    await historyToggle.focus();
    await expect(historyToggle).toBeFocused();

    // Let the fetch fail/complete while focus rests on #history-toggle
    releaseRoute?.();
    await expect(page.locator('#cancel-btn')).toBeHidden();
    await expect(historyToggle).toBeFocused();
  });

  for (const [route, viewport, key] of [
    ['/en/tools/exif-xmp-reader/', { width: 1280, height: 800 }, 'Enter'],
    ['/en/tools/exif-xmp-reader/', { width: 390, height: 844 }, 'Space'],
    ['/en/tools/ai-image-metadata-viewer/', { width: 1280, height: 800 }, 'Space'],
  ]) {
    test(`tool inspector cancel via ${key} moves focus to #tool-url-input on ${route} (${viewport.width}px)`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      const stalledUrl = `https://slow.example.test/tool-cancel-${viewport.width}.png`;
      let releaseRoute;
      const routeStarted = new Promise((resolve) => {
        page.route(stalledUrl, async (routeHandler) => {
          resolve();
          await new Promise((done) => {
            releaseRoute = done;
          });
          await routeHandler.abort('aborted').catch(() => {});
        });
      });

      await page.goto(route);
      await page.fill('#tool-url-input', stalledUrl);
      await page.click('#tool-url-btn');
      await routeStarted;

      const cancelBtn = page.locator('#tool-url-cancel-btn');
      await expect(cancelBtn).toBeVisible();
      await expect(cancelBtn).toBeEnabled();

      await cancelBtn.focus();
      await expect(cancelBtn).toBeFocused();
      await page.keyboard.press(key);

      await expect(cancelBtn).toBeHidden();
      await expect(page.locator('#tool-status')).toContainText('URL fetch cancelled');
      await expect(page.locator('#tool-url-input')).toBeEnabled();
      await expect(page.locator('#tool-url-input')).toBeFocused();

      releaseRoute?.();
    });
  }

  test('tool inspector passive URL completion while focused on #tool-url-cancel-btn moves focus to #tool-url-input', async ({
    page,
  }) => {
    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: buildMockWasmModule(),
      });
    });

    const remoteUrl = 'https://slow.example.test/tool-passive-complete.png';
    let releaseRoute;
    const routeStarted = new Promise((resolve) => {
      page.route(remoteUrl, async (route) => {
        resolve();
        await new Promise((done) => {
          releaseRoute = done;
        });
        await route.fulfill({
          status: 200,
          headers: {
            'content-type': 'image/png',
            'access-control-allow-origin': '*',
          },
          body: TINY_PNG,
        });
      });
    });

    await page.goto('/en/tools/exif-xmp-reader/');
    await page.fill('#tool-url-input', remoteUrl);
    await page.click('#tool-url-btn');
    await routeStarted;

    const cancelBtn = page.locator('#tool-url-cancel-btn');
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.focus();
    await expect(cancelBtn).toBeFocused();

    // Release remote fetch so it completes naturally while focus is on cancel
    releaseRoute?.();
    await expect(cancelBtn).toBeHidden();
    await expect(page.locator('#tool-output')).toBeVisible();
    await expect(page.locator('#tool-url-input')).toBeEnabled();
    await expect(page.locator('#tool-url-input')).toBeFocused();
  });

  test('tool inspector leaves focus on #tool-filter untouched when URL fetch completes elsewhere', async ({
    page,
  }) => {
    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: buildMockWasmModule(),
      });
    });

    const firstUrl = 'https://media.example.test/tool-first.png';
    const secondUrl = 'https://slow.example.test/tool-second.png';
    await page.route(firstUrl, async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'image/png',
          'access-control-allow-origin': '*',
        },
        body: TINY_PNG,
      });
    });

    let releaseSecond;
    const secondStarted = new Promise((resolve) => {
      page.route(secondUrl, async (route) => {
        resolve();
        await new Promise((done) => {
          releaseSecond = done;
        });
        await route.abort('failed').catch(() => {});
      });
    });

    await page.goto('/en/tools/exif-xmp-reader/');
    await page.fill('#tool-url-input', firstUrl);
    await page.click('#tool-url-btn');
    await expect(page.locator('#tool-filter')).toBeVisible();

    await page.fill('#tool-url-input', secondUrl);
    await page.click('#tool-url-btn');
    await secondStarted;

    const filterInput = page.locator('#tool-filter');
    await filterInput.focus();
    await expect(filterInput).toBeFocused();

    releaseSecond?.();
    await expect(page.locator('#tool-url-cancel-btn')).toBeHidden();
    await expect(filterInput).toBeFocused();
  });
});

test.describe('Detector control focus handoff and post-render restoration (WCAG 2.2 SC 2.4.3)', () => {
  test('queue chip removal and queue clear move focus to adjacent chip or #file-input without dropping to body', async ({
    page,
  }) => {
    await page.goto('/en/');
    await page.setInputFiles('#file-input', [
      { name: 'alpha.png', mimeType: 'image/png', buffer: TINY_PNG },
      { name: 'beta.png', mimeType: 'image/png', buffer: TINY_PNG },
      { name: 'gamma.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);

    const removeButtons = page.locator('#file-meta .file-chip-remove');
    await expect(removeButtons).toHaveCount(3);

    // Removing the middle chip moves focus to the next chip at the same index (gamma.png)
    await removeButtons.nth(1).focus();
    await expect(removeButtons.nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(removeButtons).toHaveCount(2);
    await expect(removeButtons.nth(1)).toBeFocused();
    await expect(removeButtons.nth(1)).toHaveAttribute('aria-label', /gamma\.png/);

    // Removing the last chip moves focus to the previous chip (alpha.png)
    await page.keyboard.press('Space');
    await expect(removeButtons).toHaveCount(1);
    await expect(removeButtons.nth(0)).toBeFocused();
    await expect(removeButtons.nth(0)).toHaveAttribute('aria-label', /alpha\.png/);

    // Removing the final remaining chip moves focus to #file-input (never document.body)
    await page.keyboard.press('Enter');
    await expect(removeButtons).toHaveCount(0);
    await expect(page.locator('#file-input')).toBeFocused();

    // Clearing the entire queue via .queue-clear-btn moves focus to #file-input
    await page.setInputFiles('#file-input', [
      { name: 'delta.png', mimeType: 'image/png', buffer: TINY_PNG },
      { name: 'epsilon.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);
    const clearBtn = page.locator('#file-meta .queue-clear-btn');
    await expect(clearBtn).toBeVisible();
    await clearBtn.focus();
    await expect(clearBtn).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#file-meta')).toBeHidden();
    await expect(page.locator('#file-input')).toBeFocused();
  });

  test('manual video frame sampling via keyboard moves focus to #cancel-btn then first .frame-timeline-pill', async ({
    page,
  }) => {
    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: `
          export default async function init() {}
          export function initPanicHook() {}
          export async function analyzeMedia(bytes, name) {
            return {
              ai_generated: true,
              overall_confidence: 'high',
              file_name: name,
              mime_type: 'video/mp4',
              media_type: 'video',
              mode: 'browser-video-alpha',
              evidence_level: 'declared',
              signals: [
                {
                  source: 'C2PA',
                  confidence: 'high',
                  tool: 'Mock Generator',
                  description: 'Declared container provenance signal.',
                  details: [],
                },
              ],
              limitations: [],
            };
          }
          export async function analyzeVideoFrameRgba(rgba, width, height, timestamp) {
            await new Promise((resolve) => setTimeout(resolve, 60));
            return {
              ai_generated: false,
              overall_confidence: 'none',
              file_name: null,
              mime_type: 'video/frame-rgba',
              media_type: 'video-frame',
              mode: 'browser-video-frame',
              evidence_level: 'none',
              signals: [],
              limitations: [],
            };
          }
        `,
      });
    });

    await page.goto('/en/');
    await page.setInputFiles('#file-input', REAL_MP4_FIXTURE);
    await page.click('#analyze-btn');

    const runBtn = page.locator('#report .frame-timeline-run-btn');
    await expect(runBtn).toBeVisible({ timeout: 15000 });
    await runBtn.focus();
    await expect(runBtn).toBeFocused();

    await page.keyboard.press('Enter');

    const cancelBtn = page.locator('#cancel-btn');
    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn).toBeFocused();

    const firstPill = page.locator('#report .frame-timeline-pill').first();
    await expect(firstPill).toBeVisible({ timeout: 15000 });
    await expect(cancelBtn).toBeHidden();
    await expect(firstPill).toBeFocused();
  });

  test('manual video frame sampling does not steal focus if user tabs away while running', async ({
    page,
  }) => {
    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: `
          export default async function init() {}
          export function initPanicHook() {}
          export async function analyzeMedia(bytes, name) {
            return {
              ai_generated: true,
              overall_confidence: 'high',
              file_name: name,
              mime_type: 'video/mp4',
              media_type: 'video',
              mode: 'browser-video-alpha',
              evidence_level: 'declared',
              signals: [
                {
                  source: 'C2PA',
                  confidence: 'high',
                  tool: 'Mock Generator',
                  description: 'Declared container provenance signal.',
                  details: [],
                },
              ],
              limitations: [],
            };
          }
          export async function analyzeVideoFrameRgba() {
            await new Promise((resolve) => setTimeout(resolve, 100));
            return {
              ai_generated: false,
              overall_confidence: 'none',
              file_name: null,
              mime_type: 'video/frame-rgba',
              media_type: 'video-frame',
              mode: 'browser-video-frame',
              evidence_level: 'none',
              signals: [],
              limitations: [],
            };
          }
        `,
      });
    });

    await page.goto('/en/');
    await page.setInputFiles('#file-input', REAL_MP4_FIXTURE);
    await page.click('#analyze-btn');

    const runBtn = page.locator('#report .frame-timeline-run-btn');
    await expect(runBtn).toBeVisible({ timeout: 15000 });
    await runBtn.focus();
    await page.keyboard.press('Enter');

    const cancelBtn = page.locator('#cancel-btn');
    await expect(cancelBtn).toBeFocused();

    const historyToggle = page.locator('#history-toggle');
    await historyToggle.focus();
    await expect(historyToggle).toBeFocused();

    await expect(page.locator('#report .frame-timeline-pill').first()).toBeVisible({
      timeout: 15000,
    });
    await expect(cancelBtn).toBeHidden();
    await expect(historyToggle).toBeFocused();
  });

  test('single and batch retry buttons hand off focus to #cancel-btn and restore focus after renderReports', async ({
    page,
  }) => {
    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: `
          const attempts = new Map();
          export default async function init() {}
          export function initPanicHook() {}
          export async function analyzeMedia(bytes, name) {
            const count = (attempts.get(name) || 0) + 1;
            attempts.set(name, count);
            if (count > 1) {
              await new Promise((resolve) => setTimeout(resolve, 250));
            }
            if (count === 1) {
              throw new Error('Transient parse failure for ' + name);
            }
            return {
              ai_generated: false,
              overall_confidence: 'none',
              file_name: name,
              mime_type: 'image/png',
              media_type: 'image',
              mode: 'browser-image-alpha',
              signals: [],
              limitations: [],
            };
          }
        `,
      });
    });

    // 1. Single-file retry ([data-single-retry])
    await page.goto('/en/');
    await page.setInputFiles('#file-input', [
      { name: 'single-retry.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);
    await page.click('#analyze-btn');

    const singleRetryBtn = page.locator('#report [data-single-retry]');
    await expect(singleRetryBtn).toBeVisible();
    await singleRetryBtn.focus();
    await expect(singleRetryBtn).toBeFocused();
    await page.keyboard.press('Enter');

    const cancelBtn = page.locator('#cancel-btn');
    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn).toBeFocused();

    await expect(cancelBtn).toBeHidden();
    const afterSingleRetry = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      insideReport: Boolean(document.activeElement?.closest('#report')),
    }));
    expect(afterSingleRetry.tag).not.toBe('BODY');
    expect(afterSingleRetry.insideReport).toBe(true);

    // 2. Batch retry (.batch-retry-item-btn and .batch-retry-failed-btn)
    await page.setInputFiles('#file-input', [
      { name: 'batch-a.png', mimeType: 'image/png', buffer: TINY_PNG },
      { name: 'batch-b.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);
    await page.click('#analyze-btn');

    const firstItemRetry = page.locator('#report .batch-retry-item-btn').first();
    await expect(firstItemRetry).toBeVisible();
    await firstItemRetry.focus();
    await expect(firstItemRetry).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn).toBeFocused();
    await expect(cancelBtn).toBeHidden();

    // One item still failed -> focus lands on remaining retry control (.batch-retry-failed-btn)
    const retryFailedBtn = page.locator('#report .batch-retry-failed-btn');
    await expect(retryFailedBtn).toBeVisible();
    await expect(retryFailedBtn).toBeFocused();

    // Activate .batch-retry-failed-btn via keyboard -> hands off to #cancel-btn, then lands in #report
    await page.keyboard.press('Space');
    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn).toBeFocused();
    await expect(cancelBtn).toBeHidden();

    await expect(retryFailedBtn).toHaveCount(0);
    const afterBatchRetry = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      insideReport: Boolean(document.activeElement?.closest('#report')),
    }));
    expect(afterBatchRetry.tag).not.toBe('BODY');
    expect(afterBatchRetry.insideReport).toBe(true);
  });

  test('status retry button (.status-retry-btn) hands off focus to #cancel-btn and restores focus after retry', async ({
    page,
  }) => {
    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: `
          let attempts = 0;
          export default async function init() {}
          export function initPanicHook() {}
          export async function analyzeMedia(bytes, name) {
            attempts += 1;
            if (attempts > 1) {
              await new Promise((resolve) => setTimeout(resolve, 250));
            }
            if (attempts === 1) {
              throw new Error('Transient failure');
            }
            return {
              ai_generated: false,
              overall_confidence: 'none',
              file_name: name,
              mime_type: 'image/png',
              media_type: 'image',
              mode: 'browser-image-alpha',
              signals: [],
              limitations: [],
            };
          }
        `,
      });
    });

    await page.goto('/en/');
    await page.setInputFiles('#file-input', [
      { name: 'status-retry.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);
    await page.click('#analyze-btn');

    const statusRetryBtn = page.locator('#status .status-retry-btn');
    await expect(statusRetryBtn).toBeVisible();
    await statusRetryBtn.focus();
    await expect(statusRetryBtn).toBeFocused();
    await page.keyboard.press('Enter');

    const cancelBtn = page.locator('#cancel-btn');
    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn).toBeFocused();
    await expect(cancelBtn).toBeHidden();

    const afterStatusRetry = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      insideReport: Boolean(document.activeElement?.closest('#report')),
    }));
    expect(afterStatusRetry.tag).not.toBe('BODY');
    expect(afterStatusRetry.insideReport).toBe(true);
  });
});

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

test.describe('WCAG 2.2 SC 2.5.3 Label in Name across site and tool locales', () => {
  const siteLocales = [
    { lang: 'zh-CN', route: '/' },
    { lang: 'zh-TW', route: '/zh-TW/' },
    { lang: 'en', route: '/en/' },
    { lang: 'ja', route: '/ja/' },
    { lang: 'ko', route: '/ko/' },
    { lang: 'de', route: '/de/' },
    { lang: 'fr', route: '/fr/' },
    { lang: 'es', route: '/es/' },
    { lang: 'pt-BR', route: '/pt-BR/' },
  ];

  test('detector #file-input, #url-input, and #lang-switch expose visible labels in accessible names across all 9 site locales', async ({
    page,
  }) => {
    for (const { lang, route } of siteLocales) {
      await page.goto(route);

      const fileInput = page.locator('#file-input');
      const uploadTitle = (await page.locator('#upload-zone-title').textContent())?.trim() || '';
      expect(uploadTitle, `${lang} upload title`).not.toBe('');
      await expect(fileInput, `${lang} #file-input has no aria-label`).not.toHaveAttribute(
        'aria-label',
        /.+/,
      );
      await expect(fileInput, `${lang} #file-input accessible name`).toHaveAccessibleName(
        uploadTitle,
      );
      await expect(fileInput, `${lang} #file-input describedby`).toHaveAttribute(
        'aria-describedby',
        'upload-zone-formats upload-zone-paste-hint',
      );

      const urlInput = page.locator('#url-input');
      const urlLabel = (await page.locator('label[for="url-input"]').textContent())?.trim() || '';
      expect(urlLabel, `${lang} url label`).not.toBe('');
      await expect(urlInput, `${lang} #url-input has no aria-label`).not.toHaveAttribute(
        'aria-label',
        /.+/,
      );
      await expect(urlInput, `${lang} #url-input has no data-i18n-aria-label`).not.toHaveAttribute(
        'data-i18n-aria-label',
        /.+/,
      );
      await expect(urlInput, `${lang} #url-input accessible name`).toHaveAccessibleName(urlLabel);

      const langSwitch = page.locator('#lang-switch');
      const visibleLang =
        (await langSwitch.locator('.lang-switch-label').textContent())?.trim() || '';
      const hiddenLangCtx = (await langSwitch.locator('.sr-only').textContent())?.trim() || '';
      expect(visibleLang, `${lang} visible lang`).not.toBe('');
      expect(hiddenLangCtx, `${lang} hidden lang context`).not.toBe('');
      await expect(langSwitch, `${lang} #lang-switch has no aria-label`).not.toHaveAttribute(
        'aria-label',
        /.+/,
      );
      await expect(langSwitch, `${lang} #lang-switch accessible name`).toHaveAccessibleName(
        new RegExp(`^${escapeRegExp(visibleLang)}\\s+${escapeRegExp(hiddenLangCtx)}$`),
      );
    }
  });

  test('detector #file-input, #url-input, and #lang-switch stay synchronized after client-side language switching', async ({
    page,
  }) => {
    await page.goto('/');

    await page.evaluate(async () => {
      const mod = await import('/scripts/i18n.js');
      await mod.setLang('ja');
    });

    const uploadTitle = (await page.locator('#upload-zone-title').textContent())?.trim() || '';
    expect(uploadTitle).toContain('画像/動画');
    await expect(page.locator('#file-input')).toHaveAccessibleName(uploadTitle);

    const urlLabel = (await page.locator('label[for="url-input"]').textContent())?.trim() || '';
    expect(urlLabel).toContain('URL');
    await expect(page.locator('#url-input')).not.toHaveAttribute('aria-label', /.+/);
    await expect(page.locator('#url-input')).toHaveAccessibleName(urlLabel);

    const langSwitch = page.locator('#lang-switch');
    const visibleLang =
      (await langSwitch.locator('.lang-switch-label').textContent())?.trim() || '';
    expect(visibleLang).toBe('日本語');
    await expect(langSwitch).toHaveAccessibleName(new RegExp(`^${escapeRegExp(visibleLang)}\\s+`));

    // Also verify switching via the language menu updates all accessible names on the target locale
    await langSwitch.click();
    await page.locator('#lang-menu a[lang="de"]').click();
    await expect(page).toHaveURL('/de/');

    const deUploadTitle = (await page.locator('#upload-zone-title').textContent())?.trim() || '';
    await expect(page.locator('#file-input')).toHaveAccessibleName(deUploadTitle);
    const deUrlLabel = (await page.locator('label[for="url-input"]').textContent())?.trim() || '';
    await expect(page.locator('#url-input')).toHaveAccessibleName(deUrlLabel);
    const deLang = (await langSwitch.locator('.lang-switch-label').textContent())?.trim() || '';
    const deHidden = (await langSwitch.locator('.sr-only').textContent())?.trim() || '';
    await expect(langSwitch).toHaveAccessibleName(
      new RegExp(`^${escapeRegExp(deLang)}\\s+${escapeRegExp(deHidden)}$`),
    );
  });

  const toolRoutes = [
    { label: 'zh-CN UnifiedToolPage', route: '/tools/exif-xmp-reader/' },
    { label: 'zh-TW UnifiedToolPage', route: '/zh-TW/tools/exif-xmp-reader/' },
    { label: 'en UnifiedToolPage', route: '/en/tools/exif-xmp-reader/' },
    { label: 'ja UnifiedToolPage', route: '/ja/tools/exif-xmp-reader/' },
    { label: 'ko UnifiedToolPage', route: '/ko/tools/exif-xmp-reader/' },
    { label: 'de UnifiedToolPage', route: '/de/tools/exif-xmp-reader/' },
    { label: 'en EnglishPngParameterToolPage', route: '/en/tools/png-parameter-extractor/' },
    { label: 'en ai-image-metadata-viewer', route: '/en/tools/ai-image-metadata-viewer/' },
  ];

  test('tool #tool-file-input, #tool-url-input, and #lang-switch expose visible labels across all tool locales and templates', async ({
    page,
  }) => {
    for (const { label, route } of toolRoutes) {
      await page.goto(route);

      const fileInput = page.locator('#tool-file-input');
      const visibleFileLabel =
        (
          await page.locator('label[for="tool-file-input"] > span:not(.upload-icon)').textContent()
        )?.trim() || '';
      expect(visibleFileLabel, `${label} visible file label`).not.toBe('');
      await expect(fileInput, `${label} #tool-file-input accessible name`).toHaveAccessibleName(
        new RegExp(`^${escapeRegExp(visibleFileLabel)}`),
      );

      const urlInput = page.locator('#tool-url-input');
      const visibleUrlLabel =
        (await page.locator('label[for="tool-url-input"]').textContent())?.trim() || '';
      expect(visibleUrlLabel, `${label} visible url label`).not.toBe('');
      await expect(urlInput, `${label} #tool-url-input has no aria-label`).not.toHaveAttribute(
        'aria-label',
        /.+/,
      );
      await expect(urlInput, `${label} #tool-url-input accessible name`).toHaveAccessibleName(
        visibleUrlLabel,
      );

      const langSwitch = page.locator('#lang-switch');
      const visibleLang =
        (await langSwitch.locator('.lang-switch-label').textContent())?.trim() || '';
      const hiddenLangCtx = (await langSwitch.locator('.sr-only').textContent())?.trim() || '';
      await expect(langSwitch, `${label} #lang-switch has no aria-label`).not.toHaveAttribute(
        'aria-label',
        /.+/,
      );
      await expect(langSwitch, `${label} #lang-switch accessible name`).toHaveAccessibleName(
        new RegExp(`^${escapeRegExp(visibleLang)}\\s+${escapeRegExp(hiddenLangCtx)}$`),
      );
    }
  });
});
