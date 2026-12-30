import { test, expect } from '@playwright/test';

test.use({ locale: 'en-US' });

const MOCK_REPORTS = {
  'solo-first.png': {
    ai_generated: true,
    overall_confidence: 'high',
    file_name: 'solo-first.png',
    mime_type: 'image/png',
    media_type: 'image',
    mode: 'browser-image',
    provenance: { state: 'trusted', manifest: { claim_generator: 'OpenAI' } },
    signals: [
      {
        source: 'C2PA',
        confidence: 'high',
        tool: 'gpt-image-1',
        description: 'Solo run C2PA signal',
        details: [],
      },
    ],
    limitations: [],
  },
  'high-ai.png': {
    ai_generated: true,
    overall_confidence: 'high',
    file_name: 'high-ai.png',
    mime_type: 'image/png',
    media_type: 'image',
    mode: 'browser-image',
    provenance: { state: 'trusted', manifest: { claim_generator: 'Google Imagen' } },
    signals: [
      {
        source: 'C2PA',
        confidence: 'high',
        tool: 'imagen',
        description: 'High confidence AI provenance',
        details: [],
      },
    ],
    limitations: [],
  },
  'medium-clip.mp4': {
    ai_generated: true,
    overall_confidence: 'medium',
    file_name: 'medium-clip.mp4',
    mime_type: 'video/mp4',
    media_type: 'video',
    mode: 'browser-video',
    provenance: { state: 'unsigned', manifest: null },
    signals: [
      {
        source: 'MP4',
        confidence: 'medium',
        tool: 'kling',
        description: 'Medium confidence AI marker',
        details: [],
      },
    ],
    limitations: [],
  },
  'clean-photo.jpg': {
    ai_generated: false,
    overall_confidence: 'none',
    file_name: 'clean-photo.jpg',
    mime_type: 'image/jpeg',
    media_type: 'image',
    mode: 'browser-image',
    provenance: { state: 'unsigned', manifest: null },
    signals: [],
    limitations: [],
  },
  'saved-history-item.png': {
    ai_generated: true,
    overall_confidence: 'high',
    file_name: 'saved-history-item.png',
    mime_type: 'image/png',
    media_type: 'image',
    mode: 'browser-image',
    provenance: { state: 'trusted', manifest: { claim_generator: 'Midjourney' } },
    signals: [
      {
        source: 'C2PA',
        confidence: 'high',
        tool: 'midjourney',
        description: 'Saved history item provenance',
        details: [],
      },
    ],
    limitations: [],
  },
  'cancel-1-clean.jpg': {
    ai_generated: false,
    overall_confidence: 'none',
    file_name: 'cancel-1-clean.jpg',
    mime_type: 'image/jpeg',
    media_type: 'image',
    mode: 'browser-image',
    provenance: { state: 'unsigned', manifest: null },
    signals: [],
    limitations: [],
  },
  'cancel-2-mid.mp4': {
    ai_generated: true,
    overall_confidence: 'medium',
    file_name: 'cancel-2-mid.mp4',
    mime_type: 'video/mp4',
    media_type: 'video',
    mode: 'browser-video',
    provenance: { state: 'unsigned', manifest: null },
    signals: [
      {
        source: 'MP4',
        confidence: 'medium',
        tool: 'kling',
        description: 'Partial batch video marker',
        details: [],
      },
    ],
    limitations: [],
  },
  'retry-clip.mp4': {
    ai_generated: false,
    overall_confidence: 'none',
    file_name: 'retry-clip.mp4',
    mime_type: 'video/mp4',
    media_type: 'video',
    mode: 'browser-video',
    provenance: { state: 'unsigned', manifest: null },
    signals: [],
    limitations: [],
  },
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

const BATCH_FILES = [
  { name: 'high-ai.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
  { name: 'medium-clip.mp4', mimeType: 'video/mp4', buffer: Buffer.from('fake-mp4') },
  { name: 'clean-photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([255, 216, 255, 224]) },
];

async function mockWasm(page, { hangOnFile = null } = {}) {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        const reports = ${JSON.stringify(MOCK_REPORTS)};
        const hangOnFile = ${JSON.stringify(hangOnFile)};
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeImage(bytes, name) {
          if (hangOnFile && name === hangOnFile) {
            await new Promise(() => {});
          }
          return reports[name] || { ...reports['clean-photo.jpg'], file_name: name };
        }
        export async function analyzeMedia(bytes, name) {
          if (hangOnFile && name === hangOnFile) {
            await new Promise(() => {});
          }
          return reports[name] || { ...reports['clean-photo.jpg'], file_name: name };
        }
        export async function analyzeVideoFrameRgba() {
          return ${JSON.stringify(MOCK_FRAME_SIGNAL)};
        }
      `,
    });
  });
}

test('toggling #expert-mode on a fresh batch updates all batch item bodies, preserves filter, and does not flash', async ({
  page,
}) => {
  await mockWasm(page);
  await page.goto('/en/');

  await page.setInputFiles('#file-input', BATCH_FILES);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('.batch-item')).toHaveCount(3);
  await expect(page.locator('.batch-item-body .expert-block')).toHaveCount(0);

  // Guardrail: report state is not stored as ad-hoc DOM property on #report
  const hasDomStateProp = await page.evaluate(() =>
    Object.prototype.hasOwnProperty.call(document.querySelector('#report'), '_lastReports'),
  );
  expect(hasDomStateProp).toBe(false);

  // Activate AI filter before toggling Expert Mode
  await page.locator('.batch-filter-pill[data-batch-filter="ai"]').click();
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(2);

  // Clear any initial flash class before toggling Expert Mode
  await page.evaluate(() => {
    document.getElementById('result-card')?.classList.remove('flash');
  });

  await page.locator('#expert-mode').check();

  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('.batch-filter-pill[data-batch-filter="ai"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(2);
  await expect(page.locator('.batch-item-body .expert-block')).toHaveCount(3);
  await expect(page.locator('#result-card')).not.toHaveClass(/\bflash\b/);

  // Toggling Expert Mode back off removes expert blocks from all batch items
  await page.locator('#expert-mode').uncheck();
  await expect(page.locator('.batch-item-body .expert-block')).toHaveCount(0);
  await expect(page.locator('.batch-filter-pill[data-batch-filter="ai"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('toggling #expert-mode on a batch after a single-file run keeps the batch view active and updates all batch items', async ({
  page,
}) => {
  await mockWasm(page);
  await page.goto('/en/');

  // 1. Run a single-file analysis first
  await page.setInputFiles('#file-input', {
    name: 'solo-first.png',
    mimeType: 'image/png',
    buffer: Buffer.from([137, 80, 78, 71]),
  });
  await page.locator('#analyze-btn').click();
  await expect(page.locator('#report .case-file-name')).toHaveText('solo-first.png');
  await expect(page.locator('.batch-summary')).toHaveCount(0);

  // 2. Remove the single file from queue and run a multi-file batch
  await page.locator('.file-chip-remove').click();
  await page.setInputFiles('#file-input', BATCH_FILES);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('.batch-item')).toHaveCount(3);

  // 3. Toggle Expert Mode -> must stay on batch view and update all 3 batch items
  await page.locator('#expert-mode').check();
  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('.batch-item')).toHaveCount(3);
  await expect(page.locator('.batch-item-body .expert-block')).toHaveCount(3);
  await expect(page.locator('#report')).not.toContainText('solo-first.png');
});

test('opening a Recent Detections item after a batch run and firing langchange keeps the history report visible in the new language', async ({
  page,
}) => {
  const seedHistory = [
    {
      name: 'saved-history-item.png',
      size: 2048,
      confidence: 'high',
      ai: true,
      signals: 1,
      ts: Date.now() - 60_000,
      report: MOCK_REPORTS['saved-history-item.png'],
    },
  ];

  await page.addInitScript((items) => {
    if (window !== window.top) return;
    localStorage.setItem('aicheck_history', JSON.stringify(items));
  }, seedHistory);

  await mockWasm(page);
  await page.goto('/');

  // 1. Run a multi-file batch first
  await page.setInputFiles('#file-input', BATCH_FILES);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('.batch-summary')).toBeVisible();

  // 2. Open the older saved history item
  const historyBtn = page.locator('#history-list .history-item', {
    hasText: 'saved-history-item.png',
  });
  await expect(historyBtn).toBeVisible();
  await historyBtn.click();

  await expect(page.locator('.batch-summary')).toHaveCount(0);
  await expect(page.locator('#report .case-file-name')).toHaveText('saved-history-item.png');

  // Clear flash class before switching language
  await page.evaluate(() => {
    document.getElementById('result-card')?.classList.remove('flash');
  });

  // 3. Switch language from zh-CN to en -> history report stays visible in English without flashing
  await page.evaluate(async () => {
    const i18n = await import('/scripts/i18n.js');
    i18n.setLang('en');
  });

  await expect(page.locator('.batch-summary')).toHaveCount(0);
  await expect(page.locator('#report .case-file-name')).toHaveText('saved-history-item.png');
  await expect(page.locator('#report .receipt-actions button[data-act="text"]')).toHaveText(
    'Copy text summary',
  );
  await expect(page.locator('#result-card')).not.toHaveClass(/\bflash\b/);

  // 4. Toggling Expert Mode on the opened history item also keeps history view active
  await page.locator('#expert-mode').check();
  await expect(page.locator('.batch-summary')).toHaveCount(0);
  await expect(page.locator('#report .case-file-name')).toHaveText('saved-history-item.png');
  await expect(page.locator('#report .expert-block')).toHaveCount(1);
});

test('cancelling a multi-file batch after filtering an earlier batch resets active filter to all and displays all completed partial results', async ({
  page,
}) => {
  await mockWasm(page, { hangOnFile: 'cancel-3-slow.png' });
  await page.goto('/en/');

  // 1. Run an earlier batch and filter it to "high"
  await page.setInputFiles('#file-input', BATCH_FILES);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('.batch-summary')).toBeVisible();

  await page.locator('.batch-filter-pill[data-batch-filter="high"]').click();
  await expect(page.locator('.batch-filter-pill[data-batch-filter="high"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(1);

  // 2. Clear queue and start a new 3-file batch where files 1 and 2 have no "high" confidence
  //    and file 3 hangs until Cancel is clicked
  await page.locator('.queue-clear-btn').click();
  await page.setInputFiles('#file-input', [
    {
      name: 'cancel-1-clean.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from([255, 216, 255, 224]),
    },
    { name: 'cancel-2-mid.mp4', mimeType: 'video/mp4', buffer: Buffer.from('fake-mp4') },
    { name: 'cancel-3-slow.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
  ]);

  await page.locator('#analyze-btn').click();
  await expect(page.locator('#status')).toContainText('(3/3)');
  await page.locator('#cancel-btn').click();

  // 3. Partial results (2 files) are rendered with "all" filter active
  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('.batch-filter-pill[data-batch-filter="all"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.batch-filter-pill[data-batch-filter="high"]')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(2);
  await expect(page.locator('[data-batch-visible-count]')).toContainText('Showing 2 of 2 files');
  await expect(page.locator('.batch-item-name').nth(0)).toHaveText('cancel-1-clean.jpg');
  await expect(page.locator('.batch-item-name').nth(1)).toHaveText('cancel-2-mid.mp4');
});

test('retryVideoFrames preserves activeViewState.filter when refreshing an active batch', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let attempt = 0;
    window.__AICHECK_TEST_FRAME_EXTRACTOR__ = async () => {
      attempt += 1;
      if (attempt === 1) {
        throw new Error('Synthetic frame extraction failure');
      }
      return [{ rgba: new Uint8Array(4), width: 1, height: 1, timestamp: 1.0 }];
    };
  });

  await mockWasm(page);
  await page.goto('/en/');

  await page.setInputFiles('#file-input', [
    { name: 'high-ai.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
    { name: 'retry-clip.mp4', mimeType: 'video/mp4', buffer: Buffer.from('fake-mp4') },
  ]);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('.batch-summary')).toBeVisible();

  // Filter batch to "ai" -> only high-ai.png matches before retry
  await page.locator('.batch-filter-pill[data-batch-filter="ai"]').click();
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(1);

  // Retry video frames -> retry-clip.mp4 gains a signal and "ai" filter stays active
  const retryBtn = page.locator('#status .status-retry-btn');
  await expect(retryBtn).toBeVisible();
  await retryBtn.click();

  await expect(page.locator('#status')).toContainText('Analysis complete');
  await expect(page.locator('.batch-filter-pill[data-batch-filter="ai"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(2);
});
