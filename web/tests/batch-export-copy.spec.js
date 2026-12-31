import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

test.use({ locale: 'en-US' });

const MOCK_REPORTS = {
  '=evil,quote"name.png': {
    ai_generated: true,
    overall_confidence: 'high',
    file_name: '=evil,quote"name.png',
    mime_type: 'image/png',
    media_type: 'image',
    mode: 'browser-image',
    provenance: {
      state: 'trusted',
      manifest: {
        claim_generator: 'Google Imagen',
        digital_source_type: 'trainedAlgorithmicMedia',
      },
    },
    signals: [
      {
        source: 'C2PA',
        confidence: 'high',
        tool: 'imagen',
        description: '+Injected, "quoted"\nline2',
        details: [],
      },
    ],
    limitations: [],
  },
  '-video-mid.mp4': {
    ai_generated: true,
    overall_confidence: 'medium',
    file_name: '-video-mid.mp4',
    mime_type: 'video/mp4',
    media_type: 'video',
    mode: 'browser-video',
    provenance: { state: 'unsigned', manifest: null },
    signals: [
      {
        source: 'MP4',
        confidence: 'medium',
        tool: 'kling',
        description: '@kling marker found',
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
    limitations: ['No metadata found.'],
  },
};

const TEST_FILES = [
  { name: '=evil,quote"name.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
  { name: '-video-mid.mp4', mimeType: 'video/mp4', buffer: Buffer.from('fake-mp4') },
  { name: 'clean-photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([255, 216, 255, 224]) },
];

async function mockWasm(page) {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        const reports = ${JSON.stringify(MOCK_REPORTS)};
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeImage(bytes, name) { return reports[name] || { ...reports['clean-photo.jpg'], file_name: name }; }
        export async function analyzeMedia(bytes, name) { return reports[name] || { ...reports['clean-photo.jpg'], file_name: name }; }
      `,
    });
  });
}

async function runBatchUpload(page, url = '/en/') {
  await mockWasm(page);
  await page.goto(url);
  await page.setInputFiles('#file-input', TEST_FILES);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('.batch-item')).toHaveCount(3);
}

test('batch summary renders filter pills, export buttons, zero duplicate receipt-mount IDs, and mounts receipt bars per item', async ({
  page,
}) => {
  await runBatchUpload(page);

  // Verify export buttons and filter pills
  await expect(page.locator('#share-btn')).toBeVisible();
  await expect(page.locator('#export-csv-btn')).toBeVisible();
  await expect(page.locator('#export-json-btn')).toBeVisible();

  for (const key of ['all', 'ai', 'none', 'high', 'medium', 'low']) {
    await expect(page.locator(`.batch-filter-pill[data-batch-filter="${key}"]`)).toBeVisible();
  }
  await expect(page.locator('[data-batch-visible-count]')).toContainText('Showing 3 of 3 files');

  // Zero duplicate id="receipt-mount" elements in DOM
  await expect(page.locator('#receipt-mount')).toHaveCount(0);
  await expect(page.locator('[data-receipt-mount]')).toHaveCount(3);

  // Expand all batch items and confirm each mounts its own .receipt-actions bar
  const items = page.locator('.batch-item');
  for (let i = 1; i < 3; i++) {
    await items.nth(i).locator('summary.batch-item-header').click();
  }
  await expect(page.locator('.batch-item .receipt-actions')).toHaveCount(3);
});

test('verdict and confidence filter pills filter batch items and show empty-filter notice when zero match', async ({
  page,
}) => {
  await runBatchUpload(page);

  // Filter to AI detected (2 files)
  await page.locator('.batch-filter-pill[data-batch-filter="ai"]').click();
  await expect(page.locator('.batch-filter-pill[data-batch-filter="ai"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(2);
  await expect(page.locator('[data-batch-visible-count]')).toContainText('Showing 2 of 3 files');
  await expect(page.locator('.batch-empty-filter')).toHaveClass(/hidden/);

  // Filter to No signals (1 file)
  await page.locator('.batch-filter-pill[data-batch-filter="none"]').click();
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(1);
  await expect(page.locator('.batch-item:not(.hidden) .batch-item-name')).toHaveText(
    'clean-photo.jpg',
  );
  await expect(page.locator('[data-batch-visible-count]')).toContainText('Showing 1 of 3 files');

  // Filter to High confidence (1 file)
  await page.locator('.batch-filter-pill[data-batch-filter="high"]').click();
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(1);
  await expect(page.locator('.batch-item:not(.hidden) .batch-item-name')).toHaveText(
    '=evil,quote"name.png',
  );

  // Filter to Low confidence (0 files -> empty-filter notice + disabled exports)
  await page.locator('.batch-filter-pill[data-batch-filter="low"]').click();
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(0);
  await expect(page.locator('[data-batch-visible-count]')).toContainText('Showing 0 of 3 files');
  await expect(page.locator('.batch-empty-filter')).toBeVisible();
  await expect(page.locator('#export-csv-btn')).toBeDisabled();
  await expect(page.locator('#export-json-btn')).toBeDisabled();
  await expect(page.locator('#share-btn')).toBeDisabled();

  // Back to All -> controls re-enabled
  await page.locator('.batch-filter-pill[data-batch-filter="all"]').click();
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(3);
  await expect(page.locator('#export-csv-btn')).toBeEnabled();
});

test('Export CSV and Export JSON download valid payloads matching active filter and safely escape CSV cells', async ({
  page,
}) => {
  await runBatchUpload(page);

  // Full CSV download
  const [fullCsvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#export-csv-btn').click(),
  ]);
  expect(fullCsvDownload.suggestedFilename()).toBe('aicheck365-batch-report.csv');
  const fullCsvBuf = await fs.readFile(await fullCsvDownload.path());
  // UTF-8 BOM check (EF BB BF)
  expect(fullCsvBuf[0]).toBe(0xef);
  expect(fullCsvBuf[1]).toBe(0xbb);
  expect(fullCsvBuf[2]).toBe(0xbf);
  const fullCsvText = fullCsvBuf.toString('utf8').slice(1);
  expect(fullCsvText).toContain(
    'file_name,mime_type,media_type,ai_verdict,overall_confidence,evidence_state,signal_count,signal_summaries',
  );
  // Formula prefix (=, -) and quotes/commas/newlines safely escaped
  expect(fullCsvText).toContain('"\'=evil,quote""name.png"');
  expect(fullCsvText).toContain("'-video-mid.mp4");
  expect(fullCsvText).toContain('"+Injected, ""quoted""\nline2"'.slice(1)); // inside quoted signal_summaries cell
  expect(fullCsvText).toContain('clean-photo.jpg');

  // Filter to AI detected and download filtered CSV & JSON
  await page.locator('.batch-filter-pill[data-batch-filter="ai"]').click();

  const [filteredCsvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#export-csv-btn').click(),
  ]);
  expect(filteredCsvDownload.suggestedFilename()).toBe('aicheck365-batch-report-ai.csv');
  const filteredCsvText = (await fs.readFile(await filteredCsvDownload.path(), 'utf8')).slice(1);
  expect(filteredCsvText).toContain('=evil,quote""name.png');
  expect(filteredCsvText).toContain('-video-mid.mp4');
  expect(filteredCsvText).not.toContain('clean-photo.jpg');

  const [filteredJsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#export-json-btn').click(),
  ]);
  expect(filteredJsonDownload.suggestedFilename()).toBe('aicheck365-batch-report-ai.json');
  const parsed = JSON.parse(await fs.readFile(await filteredJsonDownload.path(), 'utf8'));
  expect(parsed.tool).toBe('AICheck365');
  expect(parsed.processing).toBe('Local browser only');
  expect(parsed.filter).toBe('ai');
  expect(parsed.total_files).toBe(3);
  expect(parsed.exported_files).toBe(2);
  expect(parsed.ai_detected_count).toBe(2);
  expect(parsed.reports).toHaveLength(2);
  expect(parsed.reports[0]).toMatchObject({
    file_name: '=evil,quote"name.png',
    mime_type: 'image/png',
    media_type: 'image',
    ai_generated: true,
    overall_confidence: 'high',
    evidence_state: 'A',
    signal_count: 1,
  });
  expect(parsed.reports[0].signal_summaries[0]).toContain('[HIGH] C2PA (imagen)');
  expect(parsed.reports[1]).toMatchObject({
    file_name: '-video-mid.mp4',
    mime_type: 'video/mp4',
    media_type: 'video',
    ai_generated: true,
    overall_confidence: 'medium',
    evidence_state: 'B',
    signal_count: 1,
  });
});

test('clipboard success and failure states show temporary inline feedback on #share-btn and receipt buttons', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__clipboardBehavior = 'resolve';
    window.__copiedTexts = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text) => {
          window.__copiedTexts.push(text);
          if (window.__clipboardBehavior === 'reject') {
            return Promise.reject(new Error('Clipboard denied'));
          }
          return Promise.resolve();
        },
      },
    });
  });

  await runBatchUpload(page);
  const firstReceipt = page.locator('.batch-item').first().locator('.receipt-actions');
  await expect(firstReceipt.locator('button[data-act="text"]')).toBeVisible();

  // 1. Success state on #share-btn
  await page.locator('#share-btn').click();
  await expect(page.locator('#share-btn')).toHaveClass(/copied/);
  await expect(page.locator('#share-btn')).toContainText('Copied');
  await expect(page.locator('.batch-copy-status')).toHaveAttribute('aria-live', 'polite');
  await expect(page.locator('.batch-copy-status')).toContainText('Copied');

  // 2. Success state on receipt text & cite buttons
  await firstReceipt.locator('button[data-act="text"]').click();
  await expect(firstReceipt.locator('button[data-act="text"]')).toHaveClass(/copied/);
  await expect(firstReceipt.locator('button[data-act="text"]')).toHaveText('Copied ✓');
  await expect(firstReceipt.locator('.receipt-copy-status')).toHaveAttribute('aria-live', 'polite');
  await expect(firstReceipt.locator('.receipt-copy-status')).toHaveText('Copied ✓');

  await firstReceipt.locator('button[data-act="cite"]').click();
  await expect(firstReceipt.locator('button[data-act="cite"]')).toHaveClass(/copied/);
  await expect(firstReceipt.locator('button[data-act="cite"]')).toHaveText('Copied ✓');

  // 3. Failure state on #share-btn and receipt buttons when clipboard rejects
  await page.evaluate(() => {
    window.__clipboardBehavior = 'reject';
  });

  await page.locator('#share-btn').click();
  await expect(page.locator('#share-btn')).toHaveClass(/copy-failed/);
  await expect(page.locator('#share-btn')).toHaveText('Copy failed');
  await expect(page.locator('.batch-copy-status')).toHaveText('Copy failed');

  await firstReceipt.locator('button[data-act="text"]').click();
  await expect(firstReceipt.locator('button[data-act="text"]')).toHaveClass(/copy-failed/);
  await expect(firstReceipt.locator('button[data-act="text"]')).toHaveText('Copy failed');
  await expect(firstReceipt.locator('.receipt-copy-status')).toHaveText('Copy failed');

  await firstReceipt.locator('button[data-act="cite"]').click();
  await expect(firstReceipt.locator('button[data-act="cite"]')).toHaveClass(/copy-failed/);
  await expect(firstReceipt.locator('button[data-act="cite"]')).toHaveText('Copy failed');

  // 4. Label restores after 2s
  await page.waitForTimeout(2150);
  await expect(page.locator('#share-btn')).toContainText('Copy Report');
  await expect(firstReceipt.locator('button[data-act="text"]')).toHaveText('Copy text summary');
  await expect(firstReceipt.locator('button[data-act="cite"]')).toHaveText('Copy citation');
});

test('switching language re-renders batch labels and preserves active filter and controls', async ({
  page,
}) => {
  await runBatchUpload(page, '/');

  // Activate AI filter before switching language
  await page.locator('.batch-filter-pill[data-batch-filter="ai"]').click();
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(2);

  // Trigger in-page language switch from zh-CN to en
  await page.evaluate(async () => {
    const i18n = await import('/scripts/i18n.js');
    i18n.setLang('en');
  });

  await expect(page.locator('#export-csv-btn')).toHaveText('Export CSV');
  await expect(page.locator('#export-json-btn')).toHaveText('Export JSON');
  await expect(page.locator('.batch-filter-pill[data-batch-filter="ai"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.batch-item:not(.hidden)')).toHaveCount(2);
  await expect(page.locator('[data-batch-visible-count]')).toContainText('Showing 2 of 3 files');

  // Receipt controls still mounted and localized
  await expect(
    page.locator('.batch-item').first().locator('.receipt-actions button[data-act="text"]'),
  ).toHaveText('Copy text summary');
});

test('non-English batch clipboard copy, live langchange, and cross-locale history recall localize engine findings', async ({
  page,
}) => {
  const rawEngineReports = {
    'engine-ai.png': {
      ai_generated: true,
      overall_confidence: 'high',
      file_name: 'engine-ai.png',
      mime_type: 'image/png',
      media_type: 'image',
      mode: 'browser-image',
      evidence_level: 'heuristic',
      provenance: { state: 'unsigned', manifest: null },
      signals: [
        {
          source: 'XMP',
          confidence: 'high',
          tool: 'Midjourney',
          description: 'XMP AISystemUsed 记录了生成系统：Midjourney',
          details: [{ key: 'GPS', value: '35.68,139.76' }],
        },
      ],
      limitations: ['这不是万能 AI 鉴定器，只基于元数据、水印和启发式信号判断。'],
    },
    'engine-clean.jpg': {
      ai_generated: false,
      overall_confidence: 'none',
      file_name: 'engine-clean.jpg',
      mime_type: 'image/jpeg',
      media_type: 'image',
      mode: 'browser-image',
      provenance: { state: 'unsigned', manifest: null },
      signals: [],
      limitations: ['未检测到 AI 信号，不等于文件一定不是 AI 生成。'],
    },
  };

  await page.addInitScript(() => {
    window.__copiedTexts = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text) => {
          window.__copiedTexts.push(text);
          return Promise.resolve();
        },
      },
    });
  });

  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        const reports = ${JSON.stringify(rawEngineReports)};
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeImage(bytes, name) { return reports[name] || reports['engine-clean.jpg']; }
        export async function analyzeMedia(bytes, name) { return reports[name] || reports['engine-clean.jpg']; }
      `,
    });
  });

  // 1. Run batch analysis on Japanese route (/ja/)
  await page.goto('/ja/');
  await page.setInputFiles('#file-input', [
    { name: 'engine-ai.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
    { name: 'engine-clean.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([255, 216, 255, 224]) },
  ]);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('#report')).toContainText(
    'XMP AISystemUsed に生成システムの記録があります：Midjourney',
  );
  await expect(page.locator('#report')).toContainText('万能なAI判定器ではありません');

  // 2. Copy batch summary on /ja/ -> Japanese labels, verdicts, confidence, heuristic note, and signals
  await page.locator('#share-btn').click();
  const jaCopied = await page.evaluate(() => window.__copiedTexts.at(-1));
  expect(jaCopied).toContain('ファイル: engine-ai.png');
  expect(jaCopied).toContain('結果: AI シグナルを検出');
  expect(jaCopied).toContain('信頼度: 高');
  expect(jaCopied).toContain('根拠: ヒューリスティックな手がかりのみ（ファイルによる申告なし）');
  expect(jaCopied).toContain('[高] XMP AISystemUsed に生成システムの記録があります：Midjourney');
  expect(jaCopied).toContain('結果: AI シグナルなし');
  expect(jaCopied).toContain('AICheck365 によりローカル解析');
  expect(jaCopied).not.toContain('AI signals detected');
  expect(jaCopied).not.toContain('No AI signals found');
  expect(jaCopied).not.toContain('35.68,139.76');

  // 3. Copy receipt text from first batch item on /ja/ -> Japanese receipt
  const firstReceipt = page.locator('.batch-item').first().locator('.receipt-actions');
  await firstReceipt.locator('button[data-act="text"]').click();
  const jaReceiptText = await page.evaluate(() => window.__copiedTexts.at(-1));
  expect(jaReceiptText).toContain('AICheck365 — シグナル受領書');
  expect(jaReceiptText).toContain('処理方式: ブラウザ内ローカル処理のみ');
  expect(jaReceiptText).not.toContain('SIGNAL RECEIPT');

  // 4. Verify saved history persisted rawReport, and add a legacy history record lacking rawReport
  await page.evaluate(() => {
    const items = JSON.parse(localStorage.getItem('aicheck_history') || '[]');
    items.push({
      name: 'legacy-record.jpg',
      size: 1024,
      confidence: 'none',
      ai: false,
      signals: 0,
      ts: Date.now() - 120_000,
      report: {
        ai_generated: false,
        overall_confidence: 'none',
        file_name: 'legacy-record.jpg',
        mime_type: 'image/jpeg',
        media_type: 'image',
        provenance: { state: 'unsigned', manifest: null },
        signals: [],
        limitations: ['Legacy limitation text'],
      },
    });
    localStorage.setItem('aicheck_history', JSON.stringify(items));
  });

  // 5. Navigate to French route (/fr/) and recall the newly saved history item -> localized to French
  await page.goto('/fr/');
  const savedItemBtn = page.locator('#history-list .history-item', { hasText: 'engine-ai.png' });
  await expect(savedItemBtn).toBeVisible();
  await savedItemBtn.click();
  await expect(page.locator('#report')).toContainText(
    'XMP AISystemUsed indique le système de génération : Midjourney',
  );
  await expect(page.locator('#report')).toContainText('Ce n’est pas un détecteur d’IA universel');

  // 6. Legacy history record without rawReport still opens cleanly on /fr/
  const legacyBtn = page.locator('#history-list .history-item', { hasText: 'legacy-record.jpg' });
  await expect(legacyBtn).toBeVisible();
  await legacyBtn.click();
  await expect(page.locator('#report .case-file-name')).toHaveText('legacy-record.jpg');
  await expect(page.locator('#report')).toContainText('Legacy limitation text');

  // 7. On root route (/), recall saved history item and switch languages live via langchange
  await page.goto('/');
  const rootHistoryBtn = page.locator('#history-list .history-item', { hasText: 'engine-ai.png' });
  await expect(rootHistoryBtn).toBeVisible();
  await rootHistoryBtn.click();
  await expect(page.locator('#report')).toContainText(
    'XMP AISystemUsed 记录了生成系统：Midjourney',
  );
  await expect(page.locator('#report')).toContainText('这不是万能 AI 鉴定器');

  await page.evaluate(async () => {
    const i18n = await import('/scripts/i18n.js');
    i18n.setLang('de');
  });
  await expect(page.locator('#report')).toContainText(
    'XMP AISystemUsed nennt das erzeugende System: Midjourney',
  );
  await expect(page.locator('#report')).toContainText('Kein universeller KI-Detektor');

  // 8. Run a batch on root route (/) and switch languages live via langchange -> batch signals & copy update
  await page.setInputFiles('#file-input', [
    { name: 'engine-ai.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
    { name: 'engine-clean.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([255, 216, 255, 224]) },
  ]);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('#report')).toContainText(
    'XMP AISystemUsed nennt das erzeugende System: Midjourney',
  );

  await page.evaluate(async () => {
    const i18n = await import('/scripts/i18n.js');
    i18n.setLang('zh-CN');
  });
  await expect(page.locator('#report')).toContainText(
    'XMP AISystemUsed 记录了生成系统：Midjourney',
  );
  await expect(page.locator('#report')).toContainText('这不是万能 AI 鉴定器');

  await page.locator('#share-btn').click();
  const zhCopied = await page.evaluate(() => window.__copiedTexts.at(-1));
  expect(zhCopied).toContain('文件: engine-ai.png');
  expect(zhCopied).toContain('结果: 检测到 AI 信号');
  expect(zhCopied).toContain('置信度: 高');
  expect(zhCopied).toContain('[高] XMP AISystemUsed 记录了生成系统：Midjourney');
  expect(zhCopied).toContain('由 AICheck365 本地分析');
});

test('mixed drop, duplicate skips, and busy-state drop show explicit rejection notices', async ({
  page,
}) => {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          return { ...${JSON.stringify(MOCK_REPORTS['clean-photo.jpg'])}, file_name: name };
        }
      `,
    });
  });

  await page.goto('/en/');

  // 1. All-unsupported selection lists rejected filename and accepted formats
  await page.setInputFiles('#file-input', {
    name: 'notes.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  const status = page.locator('#status');
  await expect(status).toHaveClass(/error/);
  await expect(status).toContainText('notes.pdf');
  await expect(status).toContainText('JPEG');
  await expect(page.locator('#analyze-btn')).toBeDisabled();

  // 2. Mixed selection (valid + unsupported) adds valid file and reports skipped file
  await page.setInputFiles('#file-input', [
    { name: 'clean-photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([255, 216, 255, 224]) },
    { name: 'archive.zip', mimeType: 'application/zip', buffer: Buffer.from('PK') },
  ]);
  await expect(page.locator('#file-meta .file-chip')).toHaveCount(1);
  await expect(status).toHaveClass(/error/);
  await expect(status).toContainText('Added 1 file(s)');
  await expect(status).toContainText('archive.zip');
  await expect(status).toContainText('Accepted formats:');

  // 3. Re-adding duplicate file reports duplicate skip notice
  await page.evaluate(() => {
    const makeDt = () => {
      const dt = new DataTransfer();
      dt.items.add(
        new File([new Uint8Array([255, 216, 255, 224])], 'dup-check.jpg', {
          type: 'image/jpeg',
          lastModified: 1700000000000,
        }),
      );
      return dt;
    };
    const input = document.querySelector('#file-input');
    input.files = makeDt().files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    // Select the exact same file metadata again
    input.files = makeDt().files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(status).toContainText('Skipped 1 duplicate file(s)');
  await expect(status).toContainText('dup-check.jpg');

  // 4. Drop during active analysis shows busy notice instead of silently ignoring
  await page.locator('#analyze-btn').click();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'extra.png', { type: 'image/png' }));
    const dropEvent = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
    document.querySelector('#upload-zone').dispatchEvent(dropEvent);
  });
  await expect(status).toContainText('Analysis is in progress');
  await expect(page.locator('.batch-summary')).toBeVisible({ timeout: 10000 });
});

test('mid-batch WASM error isolates into an error row, preserves valid reports, skips history, and marks CSV/JSON error status', async ({
  page,
}) => {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        const reports = ${JSON.stringify(MOCK_REPORTS)};
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          if (name === 'corrupt.jpg') {
            throw new Error('当前浏览器版仅支持 JPEG / PNG / WebP / GIF / BMP / TIFF 图片。');
          }
          return reports[name] || { ...reports['clean-photo.jpg'], file_name: name };
        }
      `,
    });
  });

  await page.goto('/en/');
  await page.setInputFiles('#file-input', [
    TEST_FILES[0],
    { name: 'corrupt.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not-a-jpeg') },
    TEST_FILES[2],
  ]);
  await page.locator('#analyze-btn').click();

  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('.batch-item')).toHaveCount(3);
  await expect(page.locator('[data-batch-error-count]')).toContainText('1 failed');

  const errorItem = page.locator('.batch-item--error');
  await expect(errorItem).toHaveCount(1);
  await expect(errorItem.locator('.batch-item-name')).toHaveText('corrupt.jpg');
  await expect(errorItem.locator('.batch-item-error-msg')).toContainText(
    'The browser version supports JPEG, PNG, WebP, GIF, BMP and TIFF images.',
  );

  // Valid items still rendered
  await expect(page.locator('.batch-item:not(.batch-item--error)')).toHaveCount(2);
  await expect(page.locator('#status')).toContainText('Completed 2 of 3 files; 1 failed');

  // Local history only recorded the 2 valid files, skipping corrupt.jpg
  const historyNames = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('aicheck_history') || '[]');
    return raw.map((item) => item.name);
  });
  expect(historyNames).toContain('=evil,quote"name.png');
  expect(historyNames).toContain('clean-photo.jpg');
  expect(historyNames).not.toContain('corrupt.jpg');

  // JSON & CSV exports mark status: error
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#export-json-btn').click(),
  ]);
  const exportedJson = JSON.parse(await fs.readFile(await jsonDownload.path(), 'utf8'));
  expect(exportedJson.error_count).toBe(1);
  const failedRecord = exportedJson.reports.find((r) => r.file_name === 'corrupt.jpg');
  expect(failedRecord).toMatchObject({
    status: 'error',
    ai_verdict: 'Analysis error',
    evidence_state: 'ERROR',
  });
  expect(failedRecord.error).toContain('JPEG, PNG, WebP, GIF, BMP and TIFF');

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#export-csv-btn').click(),
  ]);
  const exportedCsv = (await fs.readFile(await csvDownload.path(), 'utf8')).slice(1);
  expect(exportedCsv).toContain('corrupt.jpg,image/jpeg,image,Analysis error,error,ERROR');
});

test('all-failed batch shows batch error summary and individual error rows instead of empty state', async ({
  page,
}) => {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          throw new Error('Corrupt payload <img src=x onerror=alert(1)> in ' + name);
        }
      `,
    });
  });

  await page.goto('/en/');
  await page.setInputFiles('#file-input', [
    { name: 'bad-1.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bad1') },
    { name: 'bad-2.png', mimeType: 'image/png', buffer: Buffer.from('bad2') },
  ]);
  await page.locator('#analyze-btn').click();

  await expect(page.locator('#empty-state')).toHaveClass(/hidden/);
  await expect(page.locator('.batch-summary')).toBeVisible();
  await expect(page.locator('[data-batch-error-count]')).toContainText('2 failed');
  await expect(page.locator('.batch-item--error')).toHaveCount(2);
  await expect(page.locator('#status')).toContainText('All 2 files failed to analyze');
  // Raw error rendered safely via textContent (zero injected <img> elements)
  await expect(page.locator('.batch-item-error-msg img')).toHaveCount(0);
  await expect(page.locator('.batch-item-error-msg').first()).toContainText(
    'Corrupt payload <img src=x onerror=alert(1)> in bad-1.jpg',
  );
});
