import { test, expect } from '@playwright/test';

test.describe('Shared semantic components, ARIA states, and live-region announcements', () => {
  const LOCALE_HEADER_CASES = [
    {
      route: '/en/',
      primaryNav: 'Primary navigation',
      mobileNav: 'Mobile navigation',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
    },
    {
      route: '/',
      primaryNav: '主导航',
      mobileNav: '移动端导航',
      openMenu: '打开菜单',
      closeMenu: '关闭菜单',
    },
    {
      route: '/ja/',
      primaryNav: 'メインナビゲーション',
      mobileNav: 'モバイルナビゲーション',
      openMenu: 'メニューを開く',
      closeMenu: 'メニューを閉じる',
    },
    {
      route: '/de/tools/c2pa-validator/',
      primaryNav: 'Hauptnavigation',
      mobileNav: 'Mobile Navigation',
      openMenu: 'Menü öffnen',
      closeMenu: 'Menü schließen',
    },
  ];

  for (const tc of LOCALE_HEADER_CASES) {
    test(`header landmarks, #theme-toggle aria-pressed, and #hamburger open/close label on ${tc.route}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(tc.route);

      const siteNav = page.locator('nav#site-nav');
      await expect(siteNav).toHaveAttribute('aria-label', tc.primaryNav);

      const mobileNav = page.locator('nav#mobile-menu');
      await expect(mobileNav).toHaveCount(1);
      await expect(mobileNav).toHaveAttribute('aria-label', tc.mobileNav);

      const themeToggle = page.locator('#theme-toggle');
      const initialPressed = await themeToggle.getAttribute('aria-pressed');
      expect(['true', 'false']).toContain(initialPressed);

      await themeToggle.click();
      const toggledPressed = await themeToggle.getAttribute('aria-pressed');
      expect(toggledPressed).toBe(initialPressed === 'true' ? 'false' : 'true');

      const hamburger = page.locator('#hamburger');
      await expect(hamburger).toHaveAttribute('aria-label', tc.openMenu);
      await hamburger.click();
      await expect(hamburger).toHaveAttribute('aria-expanded', 'true');
      await expect(hamburger).toHaveAttribute('aria-label', tc.closeMenu);

      await page.keyboard.press('Escape');
      await expect(hamburger).toHaveAttribute('aria-expanded', 'false');
      await expect(hamburger).toHaveAttribute('aria-label', tc.openMenu);
    });
  }

  const BREADCRUMB_CASES = [
    { route: '/en/platforms/midjourney/', label: 'Breadcrumb' },
    { route: '/platforms/midjourney/', label: '面包屑导航' },
    { route: '/blog/what-is-c2pa/', label: '面包屑导航' },
    { route: '/ja/tools/exif-xmp-reader/', label: 'パンくずリスト' },
    { route: '/de/tools/c2pa-validator/', label: 'Brotkrümelnavigation' },
  ];

  for (const tc of BREADCRUMB_CASES) {
    test(`breadcrumb nav exposes localized aria-label and aria-current="page" on ${tc.route}`, async ({
      page,
    }) => {
      await page.goto(tc.route);
      const nav = page.locator('nav.breadcrumb');
      await expect(nav).toHaveAttribute('aria-label', tc.label);
      const current = nav.locator('[aria-current="page"]');
      await expect(current).toHaveCount(1);
      await expect(current).not.toBeEmpty();
    });
  }

  test('footer featured landmark uses <nav> and generic <div> elements carry no orphaned aria-label', async ({
    page,
  }) => {
    for (const route of ['/en/', '/ja/tools/exif-xmp-reader/', '/research/']) {
      await page.goto(route);
      await expect(page.locator('nav.footer-featured')).toHaveCount(1);
      await expect(page.locator('nav.footer-featured')).toHaveAttribute('aria-label', /.+/);

      const badDivs = await page.evaluate(() =>
        Array.from(document.querySelectorAll('div[aria-label]'))
          .filter((el) => !el.hasAttribute('role'))
          .map((el) => el.className || el.id || 'div'),
      );
      expect(badDivs).toEqual([]);
    }
  });

  test('sample cards preserve <article> structure with native <button type="button"> triggers', async ({
    page,
  }) => {
    await page.goto('/en/');
    const cards = page.locator('#sample-experience article.sample-card');
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);

    const firstCard = cards.first();
    await expect(firstCard).not.toHaveAttribute('role', 'button');
    await expect(firstCard).not.toHaveAttribute('tabindex', /.+/);

    const trigger = firstCard.locator('button.sample-card-trigger[type="button"]');
    await expect(trigger).toHaveCount(1);
    await expect(trigger).toHaveAttribute('data-file-ref', /.+/);
  });

  test('rendered reports use strict h2 -> h3 heading order and label inline nav landmarks', async ({
    page,
  }) => {
    await page.goto('/en/');
    const headingCheck = await page.evaluate(async () => {
      const mod = await import('/scripts/render.js');
      const reportEl = document.getElementById('report');
      reportEl.classList.remove('hidden');
      mod.renderResult(reportEl, {
        file_name: 'conflict-origin.jpg',
        mime_type: 'image/jpeg',
        media_type: 'image',
        evidence_level: 'declared',
        attribution: {
          scope: 'model_id',
          tool: 'gemini',
          model: 'imagen-3',
          evidence_field: 'c2pa.claim_generator',
          c2pa_validation: 'invalid',
        },
        signals: [
          {
            source: 'C2PA',
            confidence: 'high',
            tool: 'gemini',
            description: 'Gemini C2PA claim',
          },
          {
            source: 'EXIF',
            confidence: 'medium',
            description: 'Camera make Canon EOS R5',
          },
        ],
        provenance: {
          state: 'invalid',
          manifest: {
            claim_generator: 'Google Imagen',
            digital_source_type: 'trainedAlgorithmicMedia',
          },
          validation_status: [{ code: 'signingCredential.invalid' }],
        },
        limitations: [],
      });

      const resultCard = document.getElementById('result-card');
      const headings = Array.from(resultCard.querySelectorAll('h1, h2, h3, h4, h5, h6')).map(
        (h) => h.tagName,
      );
      const inlineNavs = Array.from(resultCard.querySelectorAll('nav.related-links-inline')).map(
        (nav) => nav.getAttribute('aria-label') || '',
      );
      return { headings, inlineNavs };
    });

    expect(headingCheck.headings[0]).toBe('H2');
    expect(headingCheck.headings).not.toContain('H4');
    expect(headingCheck.headings.filter((h) => h === 'H3').length).toBeGreaterThanOrEqual(4);
    expect(headingCheck.inlineNavs.length).toBeGreaterThanOrEqual(1);
    for (const label of headingCheck.inlineNavs) {
      expect(label.trim().length).toBeGreaterThan(0);
    }
  });

  test('non-English pages localize #signal-types and .footer-note', async ({ page }) => {
    await page.goto('/ja/');
    const jaSignals = await page.locator('#signal-types li').allTextContents();
    expect(jaSignals.some((t) => t.includes('メタデータ'))).toBe(true);
    expect(jaSignals.some((t) => t === 'EXIF metadata')).toBe(false);

    await page.goto('/de/tools/exif-xmp-reader/');
    await expect(page.locator('.footer-note')).toContainText('lokal im Browser');
  });

  test('detector announces receipt copy and history recall in #status without shifting focus', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async () => {},
        },
      });
      localStorage.setItem(
        'aicheck_history',
        JSON.stringify([
          {
            name: 'recalled-sample.png',
            size: 1024,
            confidence: 'high',
            ai: true,
            signals: 1,
            ts: Date.now() - 30_000,
            report: {
              file_name: 'recalled-sample.png',
              mime_type: 'image/png',
              media_type: 'image',
              ai_generated: true,
              overall_confidence: 'high',
              signals: [
                {
                  source: 'C2PA',
                  confidence: 'high',
                  tool: 'firefly',
                  description: 'Signed C2PA manifest',
                },
              ],
              provenance: {
                state: 'trusted',
                manifest: {
                  claim_generator: 'Adobe Firefly',
                  digital_source_type: 'trainedAlgorithmicMedia',
                },
              },
              limitations: [],
            },
          },
        ]),
      );
    });

    await page.goto('/en/');
    const status = page.locator('#status');

    // Recall history item -> announces in #status without moving focus into #status
    const historyBtn = page.locator('#history-list .history-item').first();
    await historyBtn.focus();
    await historyBtn.click();
    await expect(status).toContainText('recalled-sample.png');
    await expect(status).toHaveAttribute('role', 'status');
    const focusedStatusAfterHistory = await page.evaluate(
      () => document.activeElement?.id === 'status',
    );
    expect(focusedStatusAfterHistory).toBe(false);

    // Copy receipt text -> announces in #status while keeping focus on button
    const copyTextBtn = page.locator('.receipt-actions button[data-act="text"]');
    await expect(copyTextBtn).toBeVisible();
    await copyTextBtn.focus();
    await copyTextBtn.click();
    await expect(status).toContainText(/Copied/i);
    await expect(copyTextBtn).toBeFocused();

    // Consecutive copy (citation) -> re-announces in #status without moving focus
    const copyCiteBtn = page.locator('.receipt-actions button[data-act="cite"]');
    await copyCiteBtn.focus();
    await copyCiteBtn.click();
    await expect(status).toContainText(/Copied/i);
    await expect(copyCiteBtn).toBeFocused();
  });

  test('tool inspector announces debounced filter counts, copy success/error, scoped th, and descriptive validation links', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      let failCopy = false;
      window.__SET_FAIL_COPY__ = (v) => {
        failCopy = v;
      };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async () => {
            if (failCopy) throw new Error('denied');
          },
        },
      });
    });

    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: `
          export default async function init() {}
          export function initPanicHook() {}
          export async function verifyC2pa() {
            return {
              state: 'valid',
              validation_status: [
                {
                  code: 'claimSignature.validated',
                  url: 'https://c2pa.org/specifications/',
                  explanation: 'Claim signature valid'
                }
              ],
              manifest: {
                title: 'demo.jpg',
                claim_generator: 'Adobe Firefly',
                digital_source_type: 'trainedAlgorithmicMedia'
              },
              raw_json: '{"active_manifest":"m1","manifests":{"m1":{}}}'
            };
          }
        `,
      });
    });

    await page.goto('/en/tools/c2pa-validator/');

    // Glossary table th cells must have scope="row"
    const unscopedGlossary = await page.locator('.tool-glossary th:not([scope="row"])').count();
    expect(unscopedGlossary).toBe(0);

    await page.setInputFiles('#tool-file-input', {
      name: 'demo.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    });

    await expect(page.locator('#tool-output')).toBeVisible();

    // Every rendered metadata table th has scope="row"
    const unscopedRawTh = await page.locator('#tool-output th:not([scope="row"])').count();
    expect(unscopedRawTh).toBe(0);

    // Validation reference link has descriptive accessible name and aria-hidden arrow
    const refLink = page.locator('#tool-output a[href="https://c2pa.org/specifications/"]');
    await expect(refLink).toHaveCount(1);
    await expect(refLink.locator('.sr-only')).toContainText('claimSignature.validated');
    await expect(refLink.locator('[aria-hidden="true"]')).toHaveText('↗');

    // Filter announces debounced match count without shifting focus from #tool-filter
    const filter = page.locator('#tool-filter');
    const toolStatus = page.locator('#tool-status');
    await filter.focus();
    await filter.fill('firefly');
    await expect(toolStatus).toContainText(/Showing \d+ of \d+ matching items/i);
    await expect(toolStatus).toHaveAttribute('role', 'status');
    await expect(filter).toBeFocused();

    // Copy success announces politely without shifting focus from #tool-copy
    const copyBtn = page.locator('#tool-copy');
    await copyBtn.focus();
    await copyBtn.click();
    await expect(toolStatus).toContainText(/Copied/i);
    await expect(toolStatus).toHaveAttribute('role', 'status');
    await expect(copyBtn).toBeFocused();

    // Copy failure announces as alert (ARIA19) without shifting focus
    await page.evaluate(() => window.__SET_FAIL_COPY__(true));
    await copyBtn.click();
    await expect(toolStatus).toContainText(/Copy failed/i);
    await expect(toolStatus).toHaveAttribute('role', 'alert');
    await expect(copyBtn).toBeFocused();
  });
});
