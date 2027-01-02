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
          ok: resolveColor('var(--ok)'),
          warn: resolveColor('var(--warn)'),
          fail: resolveColor('var(--fail)'),
          failStrong: resolveColor('var(--fail-strong)'),
          borderStrong: resolveColor('var(--border-strong)'),
          focusRing: rootStyle.getPropertyValue('--focus-ring').trim(),
          badgeNone: resolveClassBg('badge none'),
          badgeMedium: resolveClassBg('badge medium'),
          pillAi: resolveClassBg('tool-pill tool-pill--ai'),
          pillSensitive: resolveClassBg('tool-pill tool-pill--sensitive'),
          c2paPillValid: resolveClassBg('c2pa-pill c2pa-pill--valid'),
          c2paPillInvalid: resolveClassBg('c2pa-pill c2pa-pill--invalid'),
        };
      });
    };

    // Light mode checks
    const light = await readThemeTokens('light');
    const lightSurfaces = [light.bg, light.surface, light.surface2, light.surface3].map(parseRgb);
    const lightAccent = parseRgb(light.accentText);
    const lightSuccess = parseRgb(light.success);
    const lightOk = parseRgb(light.ok);
    const lightWarn = parseRgb(light.warn);
    const lightFail = parseRgb(light.fail);
    const lightFailStrong = parseRgb(light.failStrong);
    const lightBorder = parseRgb(light.borderStrong);

    expect(lightAccent.slice(0, 3)).toEqual([58, 95, 10]); // #3a5f0a
    expect(lightSuccess.slice(0, 3)).toEqual([58, 95, 10]); // aliased to --accent-text
    expect(lightOk.slice(0, 3)).toEqual([20, 83, 45]); // #14532d
    expect(lightWarn.slice(0, 3)).toEqual([120, 76, 7]); // #784c07
    expect(lightFail.slice(0, 3)).toEqual([153, 27, 27]); // #991b1b
    expect(lightFailStrong.slice(0, 3)).toEqual([153, 27, 27]); // #991b1b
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

    // C2PA status pill composited checks over both --surface-2 (#ECE7DC) and --surface (#FFFFFF)
    for (const c2paNodeSurface of [parseRgb(light.surface2), parseRgb(light.surface)]) {
      const c2paValidBg = compositeOver(
        parseRgb(light.c2paPillValid.backgroundColor),
        c2paNodeSurface,
      );
      expect(
        contrastRatio(parseRgb(light.c2paPillValid.color), c2paValidBg),
      ).toBeGreaterThanOrEqual(4.5);

      const c2paInvalidBg = compositeOver(
        parseRgb(light.c2paPillInvalid.backgroundColor),
        c2paNodeSurface,
      );
      expect(
        contrastRatio(parseRgb(light.c2paPillInvalid.color), c2paInvalidBg),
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

  for (const theme of ['light', 'dark']) {
    test(`.content-section inline prose links are underlined at rest while button and capsule links stay non-underlined in ${theme} mode`, async ({
      page,
    }) => {
      // Check / (index.astro) for inline <p><a> prose links inside .content-section
      await page.goto('/');
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.body.setAttribute('data-theme', t);
      }, theme);

      const rootInlineLinks = page.locator(
        '.content-section p a:not(.primary):not(.cta-btn):not(.btn-primary):not(.btn-secondary):not(.platform-capsule)',
      );
      const rootInlineCount = await rootInlineLinks.count();
      expect(rootInlineCount).toBeGreaterThan(0);

      for (let i = 0; i < rootInlineCount; i += 1) {
        const decoration = await rootInlineLinks.nth(i).evaluate((el) => {
          const s = getComputedStyle(el);
          return {
            line: s.textDecorationLine,
            color: s.textDecorationColor,
            textColor: s.color,
          };
        });
        expect(decoration.line).toContain('underline');
        expect(parseRgb(decoration.color).slice(0, 3)).toEqual(
          parseRgb(decoration.textColor).slice(0, 3),
        );
      }

      // Check /en/ (MarketHomePage.astro) for .content-section links, capsules, related links, and buttons
      await page.goto('/en/');
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.body.setAttribute('data-theme', t);
      }, theme);

      const enContentLinks = page.locator(
        '.content-section a:not(.primary):not(.cta-btn):not(.btn-primary):not(.btn-secondary):not(.platform-capsule)',
      );
      const enLinkStats = await enContentLinks.evaluateAll((els) =>
        els
          .filter((el) => !el.closest('.related-links') && !el.closest('.article-toc-links'))
          .map((el) => {
            const s = getComputedStyle(el);
            return {
              line: s.textDecorationLine,
              color: s.textDecorationColor,
              textColor: s.color,
            };
          }),
      );
      expect(enLinkStats.length).toBeGreaterThan(0);
      for (const stat of enLinkStats) {
        expect(stat.line).toContain('underline');
        expect(parseRgb(stat.color).slice(0, 3)).toEqual(parseRgb(stat.textColor).slice(0, 3));
      }

      const capsuleLinks = page.locator('.content-section a.platform-capsule');
      expect(await capsuleLinks.count()).toBeGreaterThan(0);
      for (let i = 0; i < (await capsuleLinks.count()); i += 1) {
        const line = await capsuleLinks
          .nth(i)
          .evaluate((el) => getComputedStyle(el).textDecorationLine);
        expect(line).toBe('none');
      }

      const relatedLinks = page.locator('.content-section .related-links a');
      expect(await relatedLinks.count()).toBeGreaterThan(0);
      for (let i = 0; i < (await relatedLinks.count()); i += 1) {
        const line = await relatedLinks
          .nth(i)
          .evaluate((el) => getComputedStyle(el).textDecorationLine);
        expect(line).toBe('none');
      }

      const nonUnderlinedControls = await page.evaluate(() => {
        const section = document.querySelector('.content-section');
        const makeProbe = (className) => {
          const link = document.createElement('a');
          link.href = '#probe';
          link.textContent = 'Probe';
          link.className = className;
          section.appendChild(link);
          const line = getComputedStyle(link).textDecorationLine;
          link.remove();
          return line;
        };
        return {
          btnPrimary: makeProbe('btn-primary'),
          ctaBtn: makeProbe('cta-btn'),
          platformCapsule: makeProbe('platform-capsule'),
        };
      });

      expect(nonUnderlinedControls.btnPrimary).toBe('none');
      expect(nonUnderlinedControls.ctaBtn).toBe('none');
      expect(nonUnderlinedControls.platformCapsule).toBe('none');
    });
  }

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

  for (const theme of ['light', 'dark']) {
    test(`error recovery controls and video timeline controls meet WCAG 2.2 contrast in ${theme} mode`, async ({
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
              if (name.includes('broken')) {
                throw new Error('Simulated decode failure');
              }
              return {
                ai_generated: false,
                overall_confidence: 'none',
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

      // 1. Verify new semantic contrast tokens
      const tokens = await page.evaluate(() => {
        const resolveColor = (cssExpr) => {
          const el = document.createElement('div');
          el.style.color = cssExpr;
          document.body.appendChild(el);
          const c = getComputedStyle(el).color;
          el.remove();
          return c;
        };
        return {
          onFail: resolveColor('var(--on-fail)'),
          fail: resolveColor('var(--fail)'),
          borderFail: resolveColor('var(--border-fail)'),
          borderInfo: resolveColor('var(--border-info)'),
          borderWarn: resolveColor('var(--border-warn)'),
          info: resolveColor('var(--info)'),
          warn: resolveColor('var(--warn)'),
          surface: resolveColor('var(--surface)'),
          surface2: resolveColor('var(--surface-2)'),
        };
      });

      const expectedOnFail = theme === 'dark' ? [21, 21, 21] : [255, 255, 255];
      expect(parseRgb(tokens.onFail).slice(0, 3)).toEqual(expectedOnFail);
      expect(parseRgb(tokens.borderFail)).toEqual(parseRgb(tokens.fail));
      expect(parseRgb(tokens.borderInfo)).toEqual(parseRgb(tokens.info));
      expect(parseRgb(tokens.borderWarn)).toEqual(parseRgb(tokens.warn));

      // 2. Batch error recovery controls: error filter pill (rest, active, hover) and retry buttons
      await page.setInputFiles('#file-input', [
        { name: 'broken-file.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
        { name: 'clean-file.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
      ]);
      await page.locator('#analyze-btn').click();
      await expect(page.locator('.batch-summary')).toBeVisible();

      const errorPill = page.locator('.batch-filter-pill[data-batch-filter="error"]');
      await expect(errorPill).toBeVisible();

      const surfaceRgb = parseRgb(tokens.surface);
      const surface2Rgb = parseRgb(tokens.surface2);

      // Inactive error filter pill border contrast >= 3.0:1
      const inactiveErrorBorder = await errorPill.evaluate(
        (el) => getComputedStyle(el).borderTopColor,
      );
      expect(contrastRatio(parseRgb(inactiveErrorBorder), surfaceRgb)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(parseRgb(inactiveErrorBorder), surface2Rgb)).toBeGreaterThanOrEqual(3.0);

      // Retry buttons border contrast >= 3.0:1
      const retryFailedBtn = page.locator('.batch-retry-failed-btn');
      const retryItemBtn = page.locator('.batch-retry-item-btn').first();
      await expect(retryFailedBtn).toBeVisible();
      await expect(retryItemBtn).toBeVisible();

      for (const btn of [retryFailedBtn, retryItemBtn]) {
        const borderColor = await btn.evaluate((el) => getComputedStyle(el).borderTopColor);
        expect(contrastRatio(parseRgb(borderColor), surfaceRgb)).toBeGreaterThanOrEqual(3.0);
        expect(contrastRatio(parseRgb(borderColor), surface2Rgb)).toBeGreaterThanOrEqual(3.0);
      }

      // Activate error filter pill and verify text + count contrast (>= 8.0:1 dark, >= 8.3:1 light)
      await errorPill.click();
      await expect(errorPill).toHaveAttribute('aria-pressed', 'true');

      const checkActiveErrorPill = async () => {
        const styles = await errorPill.evaluate(async (el) => {
          await Promise.allSettled(el.getAnimations().map((a) => a.finished));
          const s = getComputedStyle(el);
          const countEl = el.querySelector('.batch-filter-count');
          const cs = countEl ? getComputedStyle(countEl) : null;
          return {
            bg: s.backgroundColor,
            color: s.color,
            countColor: cs?.color ?? s.color,
            countOpacity: cs ? Number.parseFloat(cs.opacity) : 1,
          };
        });
        expect(styles.countOpacity).toBe(1);
        const bgRgb = parseRgb(styles.bg);
        const fgRgb = parseRgb(styles.color);
        const countRgb = parseRgb(styles.countColor);
        const minContrast = theme === 'dark' ? 8.0 : 8.3;
        expect(contrastRatio(fgRgb, bgRgb)).toBeGreaterThanOrEqual(minContrast);
        expect(contrastRatio(countRgb, bgRgb)).toBeGreaterThanOrEqual(minContrast);
      };

      await checkActiveErrorPill();
      await errorPill.hover();
      await checkActiveErrorPill();

      // 3. Single-file error card retry button border contrast
      const singleRetryBorder = await page.evaluate(() => {
        const card = document.createElement('div');
        card.className = 'single-error-card';
        const btn = document.createElement('button');
        btn.className = 'share-btn single-retry-btn';
        btn.textContent = 'Retry';
        card.appendChild(btn);
        document.body.appendChild(card);
        const cardBg = getComputedStyle(card).backgroundColor;
        const btnBorder = getComputedStyle(btn).borderTopColor;
        card.remove();
        return { cardBg, btnBorder };
      });
      const singleCardEffectiveBg = compositeOver(parseRgb(singleRetryBorder.cardBg), surfaceRgb);
      expect(
        contrastRatio(parseRgb(singleRetryBorder.btnBorder), singleCardEffectiveBg),
      ).toBeGreaterThanOrEqual(3.0);

      // 4. Video timeline controls: .frame-timeline-pill (clean, flagged, high-confidence),
      //    .frame-timeline-run-btn (rest + hover), and .frame-seek-btn
      const timelineMetrics = await page.evaluate(() => {
        const wrap = document.createElement('div');
        wrap.className = 'frame-timeline';
        wrap.innerHTML = `
          <button type="button" class="frame-timeline-pill frame-timeline-pill--clean">0:01 Clean</button>
          <button type="button" class="frame-timeline-pill frame-timeline-pill--flagged">0:02 Flagged</button>
          <button type="button" class="frame-timeline-pill frame-timeline-pill--flagged" data-confidence="high">0:03 Flagged</button>
          <button type="button" class="frame-timeline-run-btn">Run frame check</button>
          <button type="button" class="frame-seek-btn">0:03</button>
        `;
        document.body.appendChild(wrap);
        const cleanPill = wrap.querySelector('.frame-timeline-pill--clean');
        const flaggedPill = wrap.querySelector(
          '.frame-timeline-pill--flagged:not([data-confidence="high"])',
        );
        const highPill = wrap.querySelector(
          '.frame-timeline-pill--flagged[data-confidence="high"]',
        );
        const runBtn = wrap.querySelector('.frame-timeline-run-btn');
        const seekBtn = wrap.querySelector('.frame-seek-btn');

        const result = {
          cleanBorder: getComputedStyle(cleanPill).borderTopColor,
          flaggedBorder: getComputedStyle(flaggedPill).borderTopColor,
          highBorder: getComputedStyle(highPill).borderTopColor,
          runRestColor: getComputedStyle(runBtn).color,
          runRestBg: getComputedStyle(runBtn).backgroundColor,
          seekBorder: getComputedStyle(seekBtn).borderTopColor,
        };
        wrap.remove();
        return result;
      });

      expect(
        contrastRatio(parseRgb(timelineMetrics.cleanBorder), surface2Rgb),
      ).toBeGreaterThanOrEqual(3.7);
      expect(
        contrastRatio(parseRgb(timelineMetrics.flaggedBorder), surface2Rgb),
      ).toBeGreaterThanOrEqual(6.0);
      expect(
        contrastRatio(parseRgb(timelineMetrics.highBorder), surface2Rgb),
      ).toBeGreaterThanOrEqual(6.7);
      expect(
        contrastRatio(parseRgb(timelineMetrics.seekBorder), surfaceRgb),
      ).toBeGreaterThanOrEqual(6.7);

      const runRestBg = compositeOver(parseRgb(timelineMetrics.runRestBg), surface2Rgb);
      expect(
        contrastRatio(parseRgb(timelineMetrics.runRestColor), runRestBg),
      ).toBeGreaterThanOrEqual(6.0);

      // Hover state of .frame-timeline-run-btn
      await page.evaluate(() => {
        const host = document.createElement('div');
        host.id = 'test-run-btn-host';
        host.className = 'frame-timeline';
        host.innerHTML =
          '<button type="button" class="frame-timeline-run-btn">Run frame check</button>';
        document.body.appendChild(host);
      });
      const runBtnLoc = page.locator('#test-run-btn-host .frame-timeline-run-btn');
      await runBtnLoc.hover();
      const runHover = await runBtnLoc.evaluate((el) => {
        const s = getComputedStyle(el);
        return { color: s.color, bg: s.backgroundColor };
      });
      await page.evaluate(() => document.getElementById('test-run-btn-host')?.remove());

      const runHoverBg = compositeOver(parseRgb(runHover.bg), surface2Rgb);
      const minRunHoverContrast = theme === 'light' ? 5.5 : 5.9;
      expect(contrastRatio(parseRgb(runHover.color), runHoverBg)).toBeGreaterThanOrEqual(
        minRunHoverContrast,
      );
    });
  }

  test('.frame-timeline-pill accessible name starts with visible label and appends sr-only seek context across locales', async ({
    page,
  }) => {
    const routes = [
      { path: '/en/', lang: 'en' },
      { path: '/de/', lang: 'de' },
      { path: '/ja/', lang: 'ja' },
      { path: '/ko/', lang: 'ko' },
      { path: '/', lang: 'zh-CN' },
    ];

    for (const { path: routePath, lang } of routes) {
      await page.goto(routePath, { waitUntil: 'networkidle' });

      const result = await page.evaluate(async () => {
        const { renderResult } = await import('/scripts/render.js');
        const host = document.createElement('div');
        document.body.appendChild(host);
        renderResult(
          host,
          {
            ai_generated: true,
            overall_confidence: 'high',
            file_name: 'clip.mp4',
            mime_type: 'video/mp4',
            media_type: 'video',
            mode: 'browser-video-alpha',
            evidence_level: 'heuristic',
            frame_timeline: [
              {
                timestamp_seconds: 1.0,
                status: 'clean',
                strongest_confidence: 'none',
                signal_count: 0,
              },
              {
                timestamp_seconds: 2.5,
                status: 'flagged',
                strongest_confidence: 'high',
                signal_count: 2,
              },
            ],
            signals: [
              {
                source: 'WATERMARK',
                confidence: 'high',
                tool: null,
                description: 'Detected frame watermark.',
                details: [{ key: 'frame_timestamp', value: '2.5s' }],
              },
            ],
            limitations: [],
          },
          { hasLiveVideo: true },
        );

        const pills = [...host.querySelectorAll('.frame-timeline-pill')].map((btn) => {
          const srEl = btn.querySelector('.sr-only');
          const visibleParts = [
            btn.querySelector('.frame-timeline-pill-time')?.textContent?.trim(),
            btn.querySelector('.frame-timeline-pill-status')?.textContent?.trim(),
            btn.querySelector('.frame-timeline-pill-count')?.textContent?.trim(),
          ].filter(Boolean);
          const visibleLabel = visibleParts.join(' ');
          const srText = srEl?.textContent?.trim() || '';
          const fullAccessibleText = btn.textContent.replace(/\s+/g, ' ').trim();
          const lastChildIsSrOnly = btn.lastElementChild === srEl;
          return {
            hasAriaLabel: btn.hasAttribute('aria-label'),
            visibleLabel,
            srText,
            fullAccessibleText,
            lastChildIsSrOnly,
          };
        });

        const seekBtn = host.querySelector('.frame-seek-btn');
        const seekBtnInfo = seekBtn
          ? {
              ariaLabel: seekBtn.getAttribute('aria-label'),
              visibleText: seekBtn.textContent.trim(),
            }
          : null;

        host.remove();
        return { pills, seekBtnInfo };
      });

      expect(result.pills, lang).toHaveLength(2);
      for (const pill of result.pills) {
        expect(pill.hasAriaLabel, lang).toBe(false);
        expect(pill.lastChildIsSrOnly, lang).toBe(true);
        expect(pill.srText.length, lang).toBeGreaterThan(0);
        expect(pill.fullAccessibleText.startsWith(pill.visibleLabel), lang).toBe(true);
        expect(pill.fullAccessibleText, lang).toBe(`${pill.visibleLabel} ${pill.srText}`);
      }

      // .frame-seek-btn keeps video.timeline.seek_aria and contains its visible timestamp
      expect(result.seekBtnInfo, lang).not.toBeNull();
      expect(result.seekBtnInfo.ariaLabel, lang).toContain(result.seekBtnInfo.visibleText);
    }
  });
});
