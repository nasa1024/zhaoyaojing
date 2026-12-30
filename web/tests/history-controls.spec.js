import { test, expect } from '@playwright/test';

const MOCK_IMAGE_REPORT = {
  ai_generated: true,
  overall_confidence: 'high',
  file_name: 'sensitive-image.png',
  mime_type: 'image/png',
  media_type: 'image',
  mode: 'browser-image-alpha',
  signals: [
    {
      source: 'OpenAI',
      confidence: 'high',
      tool: 'gpt-image-1',
      description: 'Detected OpenAI image provenance metadata.',
      details: [{ key: 'Software', value: 'OpenAI' }],
    },
  ],
  limitations: [],
};

const MOCK_CLEAN_VIDEO_REPORT = {
  ai_generated: false,
  overall_confidence: 'none',
  file_name: 'sensitive-clip.mp4',
  mime_type: 'video/mp4',
  media_type: 'video',
  mode: 'browser-video-alpha',
  signals: [],
  limitations: [],
};

const MOCK_FRAME_SIGNAL = {
  ai_generated: true,
  overall_confidence: 'medium',
  file_name: null,
  mime_type: 'video/frame-rgba',
  media_type: 'video-frame',
  mode: 'browser-video-frame',
  signals: [
    {
      source: 'WATERMARK',
      confidence: 'medium',
      tool: null,
      description: 'Video frame 1.0s matched invisible watermark signal.',
      details: [{ key: 'frame_timestamp', value: '1.0s' }],
    },
  ],
  limitations: [],
};

function mockWasmModuleBody() {
  return `
    export default async function init() {}
    export function initPanicHook() {}
    export async function analyzeImage(bytes, name) {
      return { ...${JSON.stringify(MOCK_IMAGE_REPORT)}, file_name: name };
    }
    export async function analyzeMedia(bytes, name) {
      if (name && name.endsWith('.mp4')) {
        return { ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)}, file_name: name };
      }
      return { ...${JSON.stringify(MOCK_IMAGE_REPORT)}, file_name: name };
    }
    export async function analyzeVideoFrameRgba() {
      return ${JSON.stringify(MOCK_FRAME_SIGNAL)};
    }
  `;
}

function makeSeedHistory(now) {
  return [
    {
      name: 'midjourney-portrait-original.png',
      size: 4096,
      confidence: 'high',
      ai: true,
      signals: 1,
      ts: now - 10_000,
      report: {
        ...MOCK_IMAGE_REPORT,
        file_name: 'midjourney-portrait-original.png',
        overall_confidence: 'high',
      },
    },
    {
      name: 'social-clip-2026.mp4',
      size: 8192,
      confidence: 'medium',
      ai: true,
      signals: 1,
      ts: now - 12 * 60_000,
      report: {
        ...MOCK_IMAGE_REPORT,
        file_name: 'social-clip-2026.mp4',
        overall_confidence: 'medium',
      },
    },
    {
      name: 'camera-raw-export.jpg',
      size: 2048,
      confidence: 'none',
      ai: false,
      signals: 0,
      ts: now - 2 * 60 * 60_000,
      report: {
        ...MOCK_CLEAN_VIDEO_REPORT,
        file_name: 'camera-raw-export.jpg',
        mime_type: 'image/jpeg',
        media_type: 'image',
      },
    },
  ];
}

test.describe('Inline history controls and full localization', () => {
  test('toggling Save local history off persists state, shows paused notice, and blocks runAnalysis and retryVideoFrames writes', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      let frameAttempt = 0;
      window.__AICHECK_TEST_FRAME_EXTRACTOR__ = async () => {
        frameAttempt += 1;
        if (frameAttempt === 1) {
          throw new Error('Synthetic frame extraction failure');
        }
        return [{ rgba: new Uint8Array(4), width: 1, height: 1, timestamp: 1.0 }];
      };
    });

    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: mockWasmModuleBody(),
      });
    });

    await page.goto('/en/');

    const toggle = page.locator('#history-toggle');
    const clearBtn = page.locator('#history-clear');
    const historyList = page.locator('#history-list');

    await expect(toggle).toHaveAttribute('role', 'switch');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(clearBtn).toBeDisabled();

    // Pause history recording
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(historyList.locator('.history-paused')).toBeVisible();
    await expect(historyList).toContainText('Local history recording is paused');

    const persistedFlag = await page.evaluate(() =>
      localStorage.getItem('aicheck_history_enabled'),
    );
    expect(persistedFlag).toBe('false');

    // Run image analysis while paused -> history must stay empty
    await page.setInputFiles('#file-input', {
      name: 'private-photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    });
    await page.click('#analyze-btn');
    await expect(page.locator('#report')).toBeVisible();
    await expect(page.locator('#history-list .history-item')).toHaveCount(0);
    await expect(historyList.locator('.history-paused')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('aicheck_history'))).toBeNull();

    // Run video analysis (first frame extraction fails -> Retry frames succeeds) while paused -> still no history writes
    await page.setInputFiles('#file-input', {
      name: 'sensitive-clip.mp4',
      mimeType: 'video/mp4',
      buffer: Buffer.from([0, 0, 0, 24, 102, 116, 121, 112]),
    });
    await page.click('#analyze-btn');
    const retryBtn = page.locator('#status .status-retry-btn');
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();
    await expect(page.locator('#status')).toContainText('Analysis complete');
    await expect(page.locator('#history-list .history-item')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('aicheck_history'))).toBeNull();

    // Reloading preserves paused toggle state
    await page.reload();
    await expect(page.locator('#history-toggle')).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('#history-list .history-paused')).toBeVisible();

    // Re-enable recording and run analysis -> history is now saved
    await page.locator('#history-toggle').click();
    await expect(page.locator('#history-toggle')).toHaveAttribute('aria-checked', 'true');
    await page.setInputFiles('#file-input', {
      name: 'saved-photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    });
    await page.click('#analyze-btn');
    await expect(page.locator('#history-list .history-item')).toHaveCount(1);
    await expect(page.locator('#history-list .history-item').first()).toContainText(
      'saved-photo.png',
    );
  });

  test('per-row delete removes only that entry and Clear all preserves theme, lang, and consent', async ({
    page,
  }) => {
    const seed = makeSeedHistory(Date.now());
    await page.addInitScript((items) => {
      // Init scripts also run in every iframe that ad and analytics tags add,
      // which would write the deleted entry back.
      if (window !== window.top) return;
      localStorage.setItem('aicheck_history', JSON.stringify(items));
      localStorage.setItem('theme', 'light');
      localStorage.setItem('lang', 'en');
      localStorage.setItem('aicheck_consent_v1', JSON.stringify({ v: 1, analytics: true }));
    }, seed);

    await page.goto('/en/');

    const rows = page.locator('#history-list .history-row');
    await expect(rows).toHaveCount(3);
    await expect(page.locator('#history-clear')).toBeEnabled();

    // Delete the middle item (social-clip-2026.mp4)
    const middleDelete = rows.nth(1).locator('.history-delete');
    await expect(middleDelete).toHaveAttribute('aria-label', 'Delete social-clip-2026.mp4');
    await middleDelete.click();

    await expect(rows).toHaveCount(2);
    await expect(page.locator('#history-list')).not.toContainText('social-clip-2026.mp4');
    await expect(page.locator('#history-list')).toContainText('midjourney-portrait-original.png');
    await expect(page.locator('#history-list')).toContainText('camera-raw-export.jpg');

    const storedAfterDelete = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('aicheck_history') || '[]'),
    );
    expect(storedAfterDelete.map((i) => i.name)).toEqual([
      'midjourney-portrait-original.png',
      'camera-raw-export.jpg',
    ]);

    // Click Clear all
    await page.locator('#history-clear').click();
    await expect(rows).toHaveCount(0);
    await expect(page.locator('#history-clear')).toBeDisabled();

    // Verify only aicheck_history was removed; theme, lang, and consent remain untouched
    const storageSnapshot = await page.evaluate(() => ({
      history: localStorage.getItem('aicheck_history'),
      theme: localStorage.getItem('theme'),
      lang: localStorage.getItem('lang'),
      consent: localStorage.getItem('aicheck_consent_v1'),
    }));
    expect(storageSnapshot.history).toBeNull();
    expect(storageSnapshot.theme).toBe('light');
    expect(storageSnapshot.lang).toBe('en');
    expect(storageSnapshot.consent).toBe(JSON.stringify({ v: 1, analytics: true }));
  });

  for (const key of ['Enter', 'Space']) {
    test(`activating #history-clear via ${key} moves keyboard focus to #history-toggle`, async ({
      page,
    }) => {
      const seed = makeSeedHistory(Date.now());
      await page.addInitScript((items) => {
        if (window !== window.top) return;
        localStorage.setItem('aicheck_history', JSON.stringify(items));
      }, seed);

      await page.goto('/en/');

      const clearBtn = page.locator('#history-clear');
      const toggleBtn = page.locator('#history-toggle');

      await expect(page.locator('#history-list .history-row')).toHaveCount(3);
      await expect(clearBtn).toBeEnabled();

      await clearBtn.focus();
      await expect(clearBtn).toBeFocused();

      await page.keyboard.press(key);

      await expect(page.locator('#history-list .history-row')).toHaveCount(0);
      await expect(clearBtn).toBeDisabled();
      await expect(toggleBtn).toBeFocused();

      const activeId = await page.evaluate(() => document.activeElement?.id);
      expect(activeId).toBe('history-toggle');
    });
  }

  test('renders localized badges, relative timestamps, and controls across non-English locales and updates live on langchange', async ({
    page,
  }) => {
    const seed = makeSeedHistory(Date.now());
    await page.addInitScript((items) => {
      localStorage.setItem('aicheck_history', JSON.stringify(items));
    }, seed);

    // Simplified Chinese (/)
    await page.goto('/');
    await expect(page.locator('#history-toggle-label')).toHaveText('保存本地历史');
    await expect(page.locator('#history-clear')).toHaveText('清空全部');

    const zhRows = page.locator('#history-list .history-row');
    await expect(zhRows).toHaveCount(3);
    await expect(zhRows.nth(0).locator('.badge')).toHaveText('高');
    await expect(zhRows.nth(0).locator('.history-time')).toHaveText('刚刚');
    await expect(zhRows.nth(0).locator('.history-delete')).toHaveAttribute(
      'aria-label',
      '删除 midjourney-portrait-original.png',
    );
    await expect(zhRows.nth(1).locator('.badge')).toHaveText('中');
    await expect(zhRows.nth(1).locator('.history-time')).toContainText('12');
    await expect(zhRows.nth(1).locator('.history-time')).not.toContainText('ago');
    await expect(zhRows.nth(2).locator('.badge')).toHaveText('无');
    await expect(zhRows.nth(2).locator('.history-time')).not.toContainText('ago');

    // Switch language dynamically without reload via i18n.setLang('ja') -> triggers langchange
    await page.evaluate(async () => {
      const i18n = await import('/scripts/i18n.js');
      i18n.setLang('ja');
    });

    await expect(page.locator('#history-toggle-label')).toHaveText('ローカル履歴を保存');
    await expect(page.locator('#history-clear')).toHaveText('すべて消去');
    await expect(zhRows.nth(0).locator('.badge')).toHaveText('高');
    await expect(zhRows.nth(0).locator('.history-time')).toHaveText('たった今');
    await expect(zhRows.nth(0).locator('.history-delete')).toHaveAttribute(
      'aria-label',
      'midjourney-portrait-original.pngを削除',
    );
    await expect(zhRows.nth(2).locator('.badge')).toHaveText('なし');
    await expect(zhRows.nth(1).locator('.history-time')).toContainText('分前');

    // Verify German route (/de/) directly
    await page.goto('/de/');
    await expect(page.locator('#history-toggle-label')).toHaveText('Lokalen Verlauf speichern');
    await expect(page.locator('#history-clear')).toHaveText('Alle löschen');
    const deRows = page.locator('#history-list .history-row');
    await expect(deRows.nth(0).locator('.badge')).toHaveText('HOCH');
    await expect(deRows.nth(1).locator('.badge')).toHaveText('MITTEL');
    await expect(deRows.nth(2).locator('.badge')).toHaveText('KEINE');
    await expect(deRows.nth(0).locator('.history-delete')).toHaveAttribute(
      'aria-label',
      'midjourney-portrait-original.png löschen',
    );
    await expect(deRows.nth(1).locator('.history-time')).toContainText('Minuten');
  });
});
