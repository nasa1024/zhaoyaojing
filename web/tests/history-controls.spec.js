import { test, expect } from '@playwright/test';
import { setPageLang } from './page-lang.js';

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
    await setPageLang(page, 'ja');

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

test.describe('History exports', () => {
  test('header CSV/JSON and per-row PNG/JSON/link exports work without uploads', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const uploads = [];
    page.on('request', (request) => {
      if (request.method() !== 'GET' && request.url().startsWith('http://127.0.0.1')) {
        uploads.push(request.url());
      }
    });

    await page.goto('/en/');
    const csvBtn = page.locator('#history-export-csv');
    const jsonBtn = page.locator('#history-export-json');
    await expect(csvBtn).toBeDisabled();
    await expect(jsonBtn).toBeDisabled();

    await page.evaluate(
      (items) => localStorage.setItem('aicheck_history', JSON.stringify(items)),
      makeSeedHistory(Date.now()),
    );
    await page.reload();
    await expect(csvBtn).toBeEnabled();
    await page.evaluate(() => {
      window.__gaEvents = [];
      window.gtag = (...args) => window.__gaEvents.push(args);
    });

    const downloadFrom = async (locator) => {
      const [download] = await Promise.all([page.waitForEvent('download'), locator.click()]);
      const chunks = [];
      for await (const chunk of await download.createReadStream()) chunks.push(chunk);
      return { name: download.suggestedFilename(), body: Buffer.concat(chunks) };
    };

    const csv = await downloadFrom(csvBtn);
    expect(csv.name).toMatch(/^aicheck365-history-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(csv.body.toString().trim().split('\r\n')).toHaveLength(4);
    expect(csv.body.toString()).toContain('camera-raw-export.jpg');

    const json = await downloadFrom(jsonBtn);
    expect(json.name).toMatch(/\.json$/);
    expect(json.body.toString()).toContain('social-clip-2026.mp4');
    expect(() => JSON.parse(json.body.toString())).not.toThrow();

    const row = page.locator('.history-row').first();
    const png = await downloadFrom(
      row.getByRole('button', {
        name: 'Download PNG receipt for midjourney-portrait-original.png',
      }),
    );
    expect(png.body.subarray(1, 4).toString()).toBe('PNG');

    const receipt = await downloadFrom(row.locator('[data-history-act="export-json"]'));
    expect(JSON.parse(receipt.body.toString()).file).toBe('midjourney-portrait-original.png');

    await row.locator('[data-history-act="share-link"]').click();
    await expect(page.locator('#status')).toContainText('Copied');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/^http:\/\/127\.0\.0\.1:4173\/en\/#receipt=[\w-]+$/);

    const formats = await page.evaluate(() =>
      window.__gaEvents.filter(([, name]) => name === 'report_exported').map(([, , p]) => p.format),
    );
    expect(formats).toEqual([
      'history_csv',
      'history_json',
      'history_png',
      'history_receipt',
      'history_share_link',
    ]);
    expect(JSON.stringify(await page.evaluate(() => window.__gaEvents))).not.toContain(
      'midjourney-portrait',
    );
    expect(uploads).toEqual([]);

    await page.locator('#history-clear').click();
    await expect(csvBtn).toBeDisabled();
    await expect(jsonBtn).toBeDisabled();
  });
});

test.describe('History entries keep their identity and date', () => {
  const DAY = 24 * 60 * 60_000;
  const decodeLink = (page, link) =>
    page.evaluate(async (url) => {
      const m = await import('/scripts/receipt.js');
      return m.decodeShareReceipt(new URL(url).hash);
    }, link);

  test('row actions hit the clicked file after another tab changes the list', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const now = Date.now();
    const seed = makeSeedHistory(now - 40 * DAY);
    const seededDate = new Date(seed[0].ts).toISOString().slice(0, 10);
    const addEntry = (items) =>
      localStorage.setItem(
        'aicheck_history',
        JSON.stringify([...items, ...JSON.parse(localStorage.getItem('aicheck_history') || '[]')]),
      );
    const other = { ...makeSeedHistory(now)[2], id: 'other-1', name: 'other-tab.png' };
    other.report = { ...other.report, file_name: 'other-tab.png' };

    await page.goto('/en/');
    await page.evaluate(addEntry, seed);
    await page.reload();
    const rows = page.locator('.history-row');
    await expect(rows).toHaveCount(3);

    // Writes from the same page fire no storage event, so the list on screen is
    // stale here, as it is for a moment after another tab saves an entry.
    await page.evaluate(addEntry, [other]);
    const first = rows.first();
    await first.locator('[data-history-act="share-link"]').click();
    await expect(page.locator('#status')).toContainText('Copied');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(await decodeLink(page, link)).toMatchObject({
      file: 'midjourney-portrait-original.png',
      checked: seededDate,
    });

    await first.locator('.history-item').click();
    await expect(page.locator('#report .case-file-name')).toHaveText(
      'midjourney-portrait-original.png',
    );
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#report [data-act="json"]').click(),
    ]);
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    expect(JSON.parse(Buffer.concat(chunks).toString()).checked).toBe(seededDate);

    await first.locator('.history-delete').click();
    await expect(rows).toHaveCount(3);
    await expect(page.locator('#history-list')).toContainText('other-tab.png');
    await expect(page.locator('#history-list')).not.toContainText('midjourney-portrait');

    // A real second tab refreshes this one through the storage event.
    const second = await context.newPage();
    await second.goto('/en/');
    await second.locator('.history-row').first().locator('.history-delete').click();
    await expect(rows).toHaveCount(2);
    await expect(page.locator('#history-list')).not.toContainText('other-tab.png');
    await second.locator('#history-toggle').click();
    await expect(page.locator('#history-toggle')).toHaveAttribute('aria-checked', 'false');
  });

  test('old entries with the same time, name and size stay separate', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const ts = Date.now() - 40 * DAY;
    const entry = (report) => ({ name: 'same.png', size: 10, confidence: 'none', ts, report });
    const seed = [
      entry({ ...MOCK_IMAGE_REPORT, file_name: 'same.png' }),
      entry({ ...MOCK_CLEAN_VIDEO_REPORT, file_name: 'same.png' }),
      entry({ ...MOCK_IMAGE_REPORT, file_name: 'same.png', provenance: { state: 'invalid' } }),
    ];
    await page.goto('/en/');
    await page.evaluate(
      (items) => localStorage.setItem('aicheck_history', JSON.stringify(items)),
      seed,
    );
    await page.reload();
    const rows = page.locator('.history-row');
    await expect(rows).toHaveCount(3);
    const storedIds = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('aicheck_history')).map((i) => i.id));
    const ids = await storedIds();
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(3);

    const actions = (row) => ({
      async share() {
        await page.evaluate(() => navigator.clipboard.writeText(''));
        await row.locator('[data-history-act="share-link"]').click();
        await expect
          .poll(() => page.evaluate(() => navigator.clipboard.readText()))
          .toContain('#receipt=');
        const link = await page.evaluate(() => navigator.clipboard.readText());
        return (await decodeLink(page, link)).state;
      },
      async view() {
        await row.locator('.history-item').click();
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          page.locator('#report [data-act="json"]').click(),
        ]);
        const chunks = [];
        for await (const chunk of await download.createReadStream()) chunks.push(chunk);
        return JSON.parse(Buffer.concat(chunks).toString()).state;
      },
    });
    for (const [index, state] of ['B', 'C', 'D'].entries()) {
      expect(await actions(rows.nth(index)).share(), `share ${index}`).toBe(state);
      expect(await actions(rows.nth(index)).view(), `view ${index}`).toBe(state);
    }

    await rows.nth(1).locator('.history-delete').click();
    await expect(rows).toHaveCount(2);
    expect(await storedIds()).toEqual([ids[0], ids[2]]);
    await page.reload();
    expect(await storedIds()).toEqual([ids[0], ids[2]]);
    expect(await actions(rows.nth(1)).share()).toBe('D');
  });

  test('old entries can still be used when the browser refuses to store their ids', async ({
    page,
  }) => {
    await page.goto('/en/');
    await page.evaluate(
      (items) => localStorage.setItem('aicheck_history', JSON.stringify(items)),
      makeSeedHistory(Date.now()),
    );
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    });
    await page.reload();
    await page.locator('.history-item').nth(1).click();
    await expect(page.locator('#report .case-file-name')).toHaveText('social-clip-2026.mp4');
  });

  test('share buttons say that the link contains the file name', async ({ page }) => {
    await page.goto('/en/');
    await page.evaluate(
      (items) => localStorage.setItem('aicheck_history', JSON.stringify(items)),
      makeSeedHistory(Date.now()),
    );
    await page.reload();
    const note = 'The share link includes the file name. Anyone with the link can see it.';
    const rowShare = page.locator('[data-history-act="share-link"]').first();
    await expect(page.locator('.history-note')).toHaveText(note);
    await expect(page.locator('.history-note')).toBeVisible();
    await expect(rowShare).toHaveAccessibleDescription(note);

    await page.locator('.history-item').first().click();
    const reportShare = page.locator('#report [data-act="share-link"]');
    await expect(page.locator('#report .receipt-share-note')).toBeVisible();
    await expect(reportShare).toHaveAccessibleDescription(note);
  });
});
