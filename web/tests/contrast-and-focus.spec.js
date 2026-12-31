import { test, expect } from '@playwright/test';

function parseRgb(colorStr) {
  const hex = colorStr.trim().match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = Number.parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = colorStr
    .trim()
    .match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)$/i);
  if (!rgba) throw new Error(`Unsupported color format: ${colorStr}`);
  return [
    Number.parseFloat(rgba[1]),
    Number.parseFloat(rgba[2]),
    Number.parseFloat(rgba[3]),
    rgba[4] === undefined ? 1 : Number.parseFloat(rgba[4]),
  ];
}

function compositeOver(fg, bg) {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
}

function relativeLuminance([r, g, b]) {
  const linear = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(c1, c2) {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test.describe('WCAG 2.2 token contrast and focus outline remediation', () => {
  test('light-mode and dark-mode semantic tokens meet WCAG 2.2 AA contrast ratios', async ({
    page,
  }) => {
    await page.goto('/en/');

    const readThemeTokens = async (theme) => {
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.body.setAttribute('data-theme', t);
      }, theme);

      return page.evaluate(() => {
        const resolveColor = (cssExpr) => {
          const el = document.createElement('div');
          el.style.color = cssExpr;
          document.body.appendChild(el);
          const computed = getComputedStyle(el).color;
          el.remove();
          return computed;
        };

        const resolveClassBg = (className) => {
          const el = document.createElement('span');
          el.className = className;
          document.body.appendChild(el);
          const style = getComputedStyle(el);
          const result = { color: style.color, backgroundColor: style.backgroundColor };
          el.remove();
          return result;
        };

        const rootStyle = getComputedStyle(document.documentElement);
        return {
          bg: resolveColor('var(--bg)'),
          surface: resolveColor('var(--surface)'),
          surface2: resolveColor('var(--surface-2)'),
          surface3: resolveColor('var(--surface-3)'),
          accentText: resolveColor('var(--accent-text)'),
          success: resolveColor('var(--success)'),
          warn: resolveColor('var(--warn)'),
          borderStrong: resolveColor('var(--border-strong)'),
          focusRing: rootStyle.getPropertyValue('--focus-ring').trim(),
          badgeNone: resolveClassBg('badge none'),
          badgeMedium: resolveClassBg('badge medium'),
          pillAi: resolveClassBg('tool-pill tool-pill--ai'),
          pillSensitive: resolveClassBg('tool-pill tool-pill--sensitive'),
        };
      });
    };

    // Light mode checks
    const light = await readThemeTokens('light');
    const lightSurfaces = [light.bg, light.surface, light.surface2, light.surface3].map(parseRgb);
    const lightAccent = parseRgb(light.accentText);
    const lightSuccess = parseRgb(light.success);
    const lightWarn = parseRgb(light.warn);
    const lightBorder = parseRgb(light.borderStrong);

    expect(lightAccent.slice(0, 3)).toEqual([58, 95, 10]); // #3a5f0a
    expect(lightSuccess.slice(0, 3)).toEqual([58, 95, 10]); // aliased to --accent-text
    expect(lightWarn.slice(0, 3)).toEqual([120, 76, 7]); // #784c07
    expect(lightBorder.slice(0, 3)).toEqual([121, 117, 108]); // #79756c
    expect(lightBorder[3]).toBe(1);
    expect(light.focusRing.toLowerCase()).toBe('0 0 0 3px #3a5f0a');

    for (const surface of lightSurfaces) {
      expect(contrastRatio(lightAccent, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(lightWarn, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(lightBorder, surface)).toBeGreaterThanOrEqual(3.0);
    }

    // Badge and tool-pill composited checks over both --surface (#FFFFFF) and --bg (#F4F0E8)
    for (const baseSurface of [parseRgb(light.surface), parseRgb(light.bg)]) {
      const badgeNoneBg = compositeOver(parseRgb(light.badgeNone.backgroundColor), baseSurface);
      expect(contrastRatio(parseRgb(light.badgeNone.color), badgeNoneBg)).toBeGreaterThanOrEqual(
        4.5,
      );

      const badgeMediumBg = compositeOver(parseRgb(light.badgeMedium.backgroundColor), baseSurface);
      expect(
        contrastRatio(parseRgb(light.badgeMedium.color), badgeMediumBg),
      ).toBeGreaterThanOrEqual(4.5);

      const pillAiBg = compositeOver(parseRgb(light.pillAi.backgroundColor), baseSurface);
      expect(contrastRatio(parseRgb(light.pillAi.color), pillAiBg)).toBeGreaterThanOrEqual(4.5);

      const pillSensitiveBg = compositeOver(
        parseRgb(light.pillSensitive.backgroundColor),
        baseSurface,
      );
      expect(
        contrastRatio(parseRgb(light.pillSensitive.color), pillSensitiveBg),
      ).toBeGreaterThanOrEqual(4.5);
    }

    // Dark mode checks
    const dark = await readThemeTokens('dark');
    const darkSurfaces = [dark.bg, dark.surface, dark.surface2, dark.surface3].map(parseRgb);
    const darkAccent = parseRgb(dark.accentText);
    const darkWarn = parseRgb(dark.warn);
    const darkBorder = parseRgb(dark.borderStrong);

    // Existing dark-mode text tokens remain unchanged
    expect(darkAccent.slice(0, 3)).toEqual([200, 255, 61]); // #C8FF3D
    expect(darkWarn.slice(0, 3)).toEqual([255, 215, 146]); // #ffd792
    expect(darkBorder.slice(0, 3)).toEqual([130, 126, 118]); // #827e76
    expect(darkBorder[3]).toBe(1);
    expect(dark.focusRing.toLowerCase()).toBe('0 0 0 3px #c8ff3d');

    for (const surface of darkSurfaces) {
      expect(contrastRatio(darkAccent, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(darkWarn, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(darkBorder, surface)).toBeGreaterThanOrEqual(3.0);
    }
  });

  for (const theme of ['light', 'dark']) {
    test(`.tool-toolbar input[type="text"] shows visible high-contrast focus outline and ring in ${theme} mode`, async ({
      page,
    }) => {
      test.setTimeout(90000);
      await page.goto('/en/tools/ai-image-metadata-viewer/');
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.body.setAttribute('data-theme', t);
      }, theme);

      const filterInput = page.locator('.tool-toolbar input[type="text"]');
      await expect(filterInput).toBeVisible();

      // Run a sample so the toolbar filter input becomes enabled, then reach it via keyboard Tab
      const prevButton = page.locator('[data-sample-url]').last();
      await prevButton.click();
      await expect(filterInput).toBeEnabled({ timeout: 60000 });
      await expect(prevButton).toBeEnabled();
      await prevButton.focus();
      await page.keyboard.press('Tab');
      await expect(filterInput).toBeFocused();

      const styles = await filterInput.evaluate((el) => {
        const s = getComputedStyle(el);
        const root = getComputedStyle(document.documentElement);
        const surfaceEl = document.createElement('div');
        surfaceEl.style.color = 'var(--surface)';
        document.body.appendChild(surfaceEl);
        const surfaceColor = getComputedStyle(surfaceEl).color;
        surfaceEl.remove();

        return {
          outlineStyle: s.outlineStyle,
          outlineWidth: s.outlineWidth,
          outlineOffset: s.outlineOffset,
          outlineColor: s.outlineColor,
          boxShadow: s.boxShadow,
          surfaceColor,
          matchesFocusVisible: el.matches(':focus-visible'),
          accentText: root.getPropertyValue('--accent-text').trim(),
        };
      });

      expect(styles.matchesFocusVisible).toBe(true);
      expect(styles.outlineStyle).toBe('solid');
      expect(styles.outlineWidth).toBe('2px');
      expect(styles.outlineOffset).toBe('2px');
      expect(styles.boxShadow).not.toBe('none');

      const outlineRgb = parseRgb(styles.outlineColor);
      const surfaceRgb = parseRgb(styles.surfaceColor);
      expect(contrastRatio(outlineRgb, surfaceRgb)).toBeGreaterThanOrEqual(3.0);
    });
  }

  test('.tool-toolbar input[type="text"] preserves native focus outline in forced-colors mode', async ({
    browser,
  }) => {
    test.setTimeout(90000);
    const context = await browser.newContext({ forcedColors: 'active' });
    const page = await context.newPage();

    await page.goto('/en/tools/ai-image-metadata-viewer/');
    const filterInput = page.locator('.tool-toolbar input[type="text"]');
    await expect(filterInput).toBeVisible();

    const prevButton = page.locator('[data-sample-url]').last();
    await prevButton.click();
    await expect(filterInput).toBeEnabled({ timeout: 60000 });
    await expect(prevButton).toBeEnabled();
    await prevButton.focus();
    await page.keyboard.press('Tab');
    await expect(filterInput).toBeFocused();

    const outline = await filterInput.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        outlineStyle: s.outlineStyle,
        outlineWidth: s.outlineWidth,
      };
    });

    expect(outline.outlineStyle).not.toBe('none');
    expect(Number.parseFloat(outline.outlineWidth)).toBeGreaterThanOrEqual(2);

    await context.close();
  });

  for (const theme of ['light', 'dark']) {
    test(`scoped research .eyebrow and methodology .breadcrumb a:hover meet WCAG 2.2 AA in ${theme} mode`, async ({
      page,
    }) => {
      const expectedRgb = theme === 'light' ? [58, 95, 10] : [200, 255, 61];

      for (const route of [
        '/research/',
        '/research/ai-media-provenance-report-2026-q3/',
        '/research/comfyui-sdxl-png-2026-06/',
      ]) {
        await page.goto(route);
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
          document.body.setAttribute('data-theme', t);
        }, theme);

        const eyebrow = page.locator('.eyebrow').first();
        await expect(eyebrow).toBeVisible();

        const colors = await eyebrow.evaluate((el) => {
          const resolveVar = (cssVar) => {
            const probe = document.createElement('div');
            probe.style.color = cssVar;
            document.body.appendChild(probe);
            const c = getComputedStyle(probe).color;
            probe.remove();
            return c;
          };
          return {
            color: getComputedStyle(el).color,
            bg: resolveVar('var(--bg)'),
            card: resolveVar('var(--card)'),
          };
        });

        const fg = parseRgb(colors.color);
        expect(fg.slice(0, 3)).toEqual(expectedRgb);
        expect(contrastRatio(fg, parseRgb(colors.bg))).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(fg, parseRgb(colors.card))).toBeGreaterThanOrEqual(4.5);
      }

      await page.goto('/methodology/');
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.body.setAttribute('data-theme', t);
      }, theme);

      const breadcrumbLink = page.locator('.breadcrumb a').first();
      await expect(breadcrumbLink).toBeVisible();
      await breadcrumbLink.hover();

      const hoverColors = await breadcrumbLink.evaluate((el) => {
        const resolveVar = (cssVar) => {
          const probe = document.createElement('div');
          probe.style.color = cssVar;
          document.body.appendChild(probe);
          const c = getComputedStyle(probe).color;
          probe.remove();
          return c;
        };
        return {
          color: getComputedStyle(el).color,
          bg: resolveVar('var(--bg)'),
          card: resolveVar('var(--card)'),
        };
      });

      const hoverFg = parseRgb(hoverColors.color);
      expect(hoverFg.slice(0, 3)).toEqual(expectedRgb);
      expect(contrastRatio(hoverFg, parseRgb(hoverColors.bg))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hoverFg, parseRgb(hoverColors.card))).toBeGreaterThanOrEqual(4.5);
    });

    test(`.comparison-scroll:focus-visible shows high-contrast outline and focus ring in ${theme} mode`, async ({
      page,
    }) => {
      const expectedRgb = theme === 'light' ? [58, 95, 10] : [200, 255, 61];

      for (const route of ['/research/', '/research/ai-media-provenance-report-2026-q3/']) {
        await page.goto(route);
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
          document.body.setAttribute('data-theme', t);
        }, theme);

        const scrollRegion = page.locator('.comparison-scroll').first();
        await expect(scrollRegion).toBeVisible();
        await scrollRegion.scrollIntoViewIfNeeded();

        // Focus via keyboard so :focus-visible matches
        await page.evaluate(() => {
          const target = document.querySelector('.comparison-scroll');
          const focusables = [
            ...document.querySelectorAll(
              'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
            ),
          ];
          const idx = focusables.indexOf(target);
          if (idx > 0) focusables[idx - 1].focus();
        });
        await page.keyboard.press('Tab');
        await expect(scrollRegion).toBeFocused();

        const styles = await scrollRegion.evaluate((el) => {
          const s = getComputedStyle(el);
          const resolveVar = (cssVar) => {
            const probe = document.createElement('div');
            probe.style.color = cssVar;
            document.body.appendChild(probe);
            const c = getComputedStyle(probe).color;
            probe.remove();
            return c;
          };
          return {
            outlineStyle: s.outlineStyle,
            outlineWidth: s.outlineWidth,
            outlineColor: s.outlineColor,
            boxShadow: s.boxShadow,
            bg: resolveVar('var(--bg)'),
            card: resolveVar('var(--card)'),
            matchesFocusVisible: el.matches(':focus-visible'),
          };
        });

        expect(styles.matchesFocusVisible).toBe(true);
        expect(styles.outlineStyle).toBe('solid');
        expect(styles.outlineWidth).toBe('2px');
        expect(styles.boxShadow).not.toBe('none');

        const outlineRgb = parseRgb(styles.outlineColor);
        expect(outlineRgb.slice(0, 3)).toEqual(expectedRgb);
        expect(contrastRatio(outlineRgb, parseRgb(styles.bg))).toBeGreaterThanOrEqual(3.0);
        expect(contrastRatio(outlineRgb, parseRgb(styles.card))).toBeGreaterThanOrEqual(3.0);
      }
    });

    test(`/404/ heading renders at full opacity with --muted color in ${theme} mode`, async ({
      page,
    }) => {
      await page.goto('/404/');
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.body.setAttribute('data-theme', t);
      }, theme);

      const heading = page.locator('.not-found-card h1');
      await expect(heading).toBeVisible();

      const info = await heading.evaluate((el) => {
        const s = getComputedStyle(el);
        const resolveVar = (cssVar) => {
          const probe = document.createElement('div');
          probe.style.color = cssVar;
          document.body.appendChild(probe);
          const c = getComputedStyle(probe).color;
          probe.remove();
          return c;
        };
        return {
          opacity: Number.parseFloat(s.opacity),
          color: s.color,
          muted: resolveVar('var(--muted)'),
          card: resolveVar('var(--card)'),
        };
      });

      expect(info.opacity).toBe(1);
      expect(parseRgb(info.color).slice(0, 3)).toEqual(parseRgb(info.muted).slice(0, 3));
      expect(contrastRatio(parseRgb(info.color), parseRgb(info.card))).toBeGreaterThanOrEqual(3.0);
    });

    test(`active .batch-filter-pill meets WCAG 2.2 AA non-text and text contrast in ${theme} mode`, async ({
      page,
    }) => {
      await page.route('**/pkg/aicheck.js', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/javascript',
          body: `
            export default async function init() {}
            export function initPanicHook() {}
            export async function analyzeImage(bytes, name) {
              return {
                ai_generated: name.includes('ai'),
                overall_confidence: name.includes('ai') ? 'high' : 'none',
                file_name: name,
                mime_type: 'image/png',
                media_type: 'image',
                mode: 'browser-image',
                signals: [],
                limitations: [],
              };
            }
            export async function analyzeMedia(bytes, name) {
              return analyzeImage(bytes, name);
            }
          `,
        });
      });

      await page.goto('/en/');
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.body.setAttribute('data-theme', t);
      }, theme);

      await page.setInputFiles('#file-input', [
        { name: 'ai-sample.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
        { name: 'clean-sample.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
      ]);
      await page.locator('#analyze-btn').click();
      await expect(page.locator('.batch-summary')).toBeVisible();

      const activePill = page.locator('.batch-filter-pill[aria-pressed="true"]').first();
      await expect(activePill).toBeVisible();

      const readPillStyles = () =>
        activePill.evaluate((el) => {
          const resolveVar = (cssVar) => {
            const probe = document.createElement('div');
            probe.style.color = cssVar;
            document.body.appendChild(probe);
            const c = getComputedStyle(probe).color;
            probe.remove();
            return c;
          };
          const pillStyle = getComputedStyle(el);
          const countEl = el.querySelector('.batch-filter-count');
          const countStyle = countEl ? getComputedStyle(countEl) : null;
          return {
            bgColor: pillStyle.backgroundColor,
            borderColor: pillStyle.borderTopColor,
            textColor: pillStyle.color,
            countColor: countStyle?.color ?? pillStyle.color,
            countOpacity: countStyle ? Number.parseFloat(countStyle.opacity) : 1,
            surface: resolveVar('var(--surface)'),
            bg: resolveVar('var(--bg)'),
            surface2: resolveVar('var(--surface-2)'),
          };
        });

      const assertContrast = (styles) => {
        const pillBg = parseRgb(styles.bgColor);
        const pillBorder = parseRgb(styles.borderColor);
        const pillText = parseRgb(styles.textColor);
        const rawCount = parseRgb(styles.countColor);
        const countEffective = compositeOver(
          [rawCount[0], rawCount[1], rawCount[2], rawCount[3] * styles.countOpacity],
          pillBg,
        );

        for (const adjacent of [
          parseRgb(styles.surface),
          parseRgb(styles.bg),
          parseRgb(styles.surface2),
        ]) {
          expect(contrastRatio(pillBg, adjacent)).toBeGreaterThanOrEqual(3.0);
          expect(contrastRatio(pillBorder, adjacent)).toBeGreaterThanOrEqual(3.0);
        }

        expect(contrastRatio(pillText, pillBg)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(countEffective, pillBg)).toBeGreaterThanOrEqual(4.5);
      };

      const restStyles = await readPillStyles();
      assertContrast(restStyles);

      // Hovering an active pill must preserve high-contrast fill and text
      await activePill.hover();
      const hoverStyles = await readPillStyles();
      assertContrast(hoverStyles);
    });
  }

  test('homepage .signal-ticker provides keyboard-accessible pause/resume control with session persistence', async ({
    page,
  }) => {
    await page.goto('/');

    const ticker = page.locator('.signal-ticker');
    const track = page.locator('.signal-ticker__track');
    const toggle = page.locator('#signal-ticker-toggle');

    await expect(ticker).toBeVisible();
    await expect(ticker).not.toHaveAttribute('aria-hidden', 'true');
    await expect(track).toHaveAttribute('aria-hidden', 'true');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('type', 'button');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    const box = await toggle.boundingBox();
    expect(box && box.width >= 24 && box.height >= 24).toBeTruthy();

    const initialPlayState = await track.evaluate((el) => getComputedStyle(el).animationPlayState);
    expect(initialPlayState).toBe('running');

    // Keyboard activate to pause
    await toggle.focus();
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toContainText('继续滚动');
    const pausedPlayState = await track.evaluate((el) => getComputedStyle(el).animationPlayState);
    expect(pausedPlayState).toBe('paused');

    // Persists across reload in the same session
    await page.reload();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toContainText('继续滚动');
    const persistedPlayState = await track.evaluate(
      (el) => getComputedStyle(el).animationPlayState,
    );
    expect(persistedPlayState).toBe('paused');

    // Resume via Space key
    await toggle.focus();
    await page.keyboard.press('Space');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(toggle).toContainText('暂停滚动');
    const resumedPlayState = await track.evaluate((el) => getComputedStyle(el).animationPlayState);
    expect(resumedPlayState).toBe('running');
  });

  test('homepage .signal-ticker hides pause control and stops animation under prefers-reduced-motion: reduce', async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();

    await page.goto('/');
    await expect(page.locator('#signal-ticker-toggle')).toBeHidden();
    const animName = await page
      .locator('.signal-ticker__track')
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(animName).toBe('none');

    await context.close();
  });

  async function focusSummaryWithKeyboard(page, summaryLocator) {
    await summaryLocator.scrollIntoViewIfNeeded();
    await summaryLocator.evaluate((target) => {
      const focusables = [
        ...document.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
      const idx = focusables.indexOf(target);
      if (idx > 0) {
        focusables[idx - 1].focus();
      } else {
        target.focus();
      }
    });
    const alreadyFocused = await summaryLocator.evaluate((el) => document.activeElement === el);
    if (!alreadyFocused) {
      await page.keyboard.press('Tab');
    }
    await expect(summaryLocator).toBeFocused();
  }

  async function assertInsetSummaryFocusRing(page, summaryLocator, containerSelector) {
    await focusSummaryWithKeyboard(page, summaryLocator);

    const metrics = await summaryLocator.evaluate((el, parentSel) => {
      const s = getComputedStyle(el);
      const container = el.closest(parentSel);
      const cs = container ? getComputedStyle(container) : null;
      const summaryRect = el.getBoundingClientRect();
      const containerRect = container ? container.getBoundingClientRect() : null;
      const resolveVar = (cssVar) => {
        const probe = document.createElement('div');
        probe.style.color = cssVar;
        document.body.appendChild(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      };
      return {
        matchesFocusVisible: el.matches(':focus-visible'),
        outlineStyle: s.outlineStyle,
        outlineWidth: s.outlineWidth,
        outlineOffset: s.outlineOffset,
        outlineColor: s.outlineColor,
        containerOverflow: cs?.overflow ?? '',
        summaryRect: {
          top: summaryRect.top,
          right: summaryRect.right,
          bottom: summaryRect.bottom,
          left: summaryRect.left,
        },
        containerRect: containerRect
          ? {
              top: containerRect.top,
              right: containerRect.right,
              bottom: containerRect.bottom,
              left: containerRect.left,
            }
          : null,
        surface: resolveVar('var(--surface)'),
        surface2: resolveVar('var(--surface-2)'),
      };
    }, containerSelector);

    expect(metrics.matchesFocusVisible).toBe(true);
    expect(metrics.outlineStyle).toBe('solid');
    expect(metrics.outlineWidth).toBe('2px');
    expect(metrics.outlineOffset).toBe('-2px');
    expect(metrics.containerOverflow).toBe('hidden');
    expect(metrics.containerRect).not.toBeNull();

    // Inset outline stays within container bounds on all four sides (tolerance 1px for subpixel/border)
    expect(metrics.summaryRect.top).toBeGreaterThanOrEqual(metrics.containerRect.top - 1);
    expect(metrics.summaryRect.left).toBeGreaterThanOrEqual(metrics.containerRect.left - 1);
    expect(metrics.summaryRect.right).toBeLessThanOrEqual(metrics.containerRect.right + 1);
    expect(metrics.summaryRect.bottom).toBeLessThanOrEqual(metrics.containerRect.bottom + 1);

    const outlineRgb = parseRgb(metrics.outlineColor);
    expect(contrastRatio(outlineRgb, parseRgb(metrics.surface))).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio(outlineRgb, parseRgb(metrics.surface2))).toBeGreaterThanOrEqual(3.0);
  }

  for (const theme of ['light', 'dark']) {
    test(`disclosure summaries in .evidence-layer, .batch-item, and .faq-item render expected focus outlines in ${theme} mode`, async ({
      page,
    }) => {
      await page.route('**/pkg/aicheck.js', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/javascript',
          body: `
            export default async function init() {}
            export function initPanicHook() {}
            export async function analyzeImage(bytes, name) {
              return {
                ai_generated: name.includes('ai'),
                overall_confidence: name.includes('ai') ? 'high' : 'none',
                file_name: name,
                mime_type: 'image/png',
                media_type: 'image',
                mode: 'browser-image',
                signals: [],
                limitations: [],
              };
            }
            export async function analyzeMedia(bytes, name) {
              return analyzeImage(bytes, name);
            }
          `,
        });
      });

      await page.goto('/en/');
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.body.setAttribute('data-theme', t);
      }, theme);

      // 1. .evidence-layer summary
      const evidenceSummary = page.locator('.evidence-layer > summary').first();
      await expect(evidenceSummary).toBeVisible();
      await assertInsetSummaryFocusRing(page, evidenceSummary, '.evidence-layer');

      // 2. .batch-item summary
      await page.setInputFiles('#file-input', [
        { name: 'ai-sample.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
        { name: 'clean-sample.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
      ]);
      await page.locator('#analyze-btn').click();
      const batchSummary = page.locator('.batch-item > summary').first();
      await expect(batchSummary).toBeVisible();
      await assertInsetSummaryFocusRing(page, batchSummary, '.batch-item');

      // 3. .faq-item summary preserves outward 3px offset where no overflow:hidden wrapper clips it
      const faqSummary = page.locator('.faq-item > summary').first();
      await expect(faqSummary).toBeVisible();
      await focusSummaryWithKeyboard(page, faqSummary);
      const faqStyles = await faqSummary.evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          matchesFocusVisible: el.matches(':focus-visible'),
          outlineStyle: s.outlineStyle,
          outlineWidth: s.outlineWidth,
          outlineOffset: s.outlineOffset,
        };
      });
      expect(faqStyles.matchesFocusVisible).toBe(true);
      expect(faqStyles.outlineStyle).toBe('solid');
      expect(faqStyles.outlineWidth).toBe('2px');
      expect(faqStyles.outlineOffset).toBe('3px');
    });

    test(`tool disclosure summaries in .tool-blob and .c2pa-node render unclipped inset focus rings in ${theme} mode`, async ({
      page,
    }) => {
      test.setTimeout(90000);
      await page.goto('/en/tools/ai-image-metadata-viewer/');
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.body.setAttribute('data-theme', t);
      }, theme);

      // Load PNG sample to render .tool-blob disclosures
      await page.locator('[data-sample-url="/samples/generation-parameters.png"]').click();
      const toolBlobSummary = page.locator('.tool-blob > summary').first();
      await expect(toolBlobSummary).toBeVisible({ timeout: 60000 });
      await assertInsetSummaryFocusRing(page, toolBlobSummary, '.tool-blob');

      // Load C2PA sample to render .c2pa-node disclosures
      await page.locator('[data-sample-url="/samples/verified-ai-credentials.jpg"]').click();
      const c2paNodeSummary = page.locator('.c2pa-node > summary').first();
      await expect(c2paNodeSummary).toBeVisible({ timeout: 60000 });
      await assertInsetSummaryFocusRing(page, c2paNodeSummary, '.c2pa-node');
    });
  }

  test('.evidence-layer summary preserves inset focus outline in forced-colors mode', async ({
    browser,
  }) => {
    const context = await browser.newContext({ forcedColors: 'active' });
    const page = await context.newPage();

    await page.goto('/en/');
    const evidenceSummary = page.locator('.evidence-layer > summary').first();
    await expect(evidenceSummary).toBeVisible();
    await focusSummaryWithKeyboard(page, evidenceSummary);

    const outline = await evidenceSummary.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        outlineStyle: s.outlineStyle,
        outlineWidth: s.outlineWidth,
        outlineOffset: s.outlineOffset,
      };
    });

    expect(outline.outlineStyle).not.toBe('none');
    expect(Number.parseFloat(outline.outlineWidth)).toBeGreaterThanOrEqual(2);
    expect(outline.outlineOffset).toBe('-2px');

    await context.close();
  });
});
