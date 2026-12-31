import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERIFIED_IMAGE = path.join(__dirname, '../public/samples/verified-ai-credentials.jpg');
const UNBOXING_VIDEO = path.join(__dirname, '../public/samples/unboxing-video.mp4');
const PNG_SAMPLE = path.join(__dirname, '../public/samples/generation-parameters.png');
const SUNO_MP3 = path.join(__dirname, '../../tests/fixtures/ai_suno.mp3');

test('runs real WASM video analysis in a single dedicated module Web Worker without main-thread stalls', async ({
  page,
}) => {
  test.setTimeout(90000);
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.__wasmWorkerStats = { created: 0, terminated: 0, urls: [] };
    window.Worker = class TrackedWorker extends NativeWorker {
      constructor(url, options) {
        super(url, options);
        const href = String(url);
        if (options?.type === 'module') {
          window.__wasmWorkerStats.created += 1;
          window.__wasmWorkerStats.urls.push(href);
        }
      }
      terminate() {
        window.__wasmWorkerStats.terminated += 1;
        return super.terminate();
      }
    };
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).toContainText('Ready');

  // Warm up the WASM worker once on an image sample so we measure steady-state analysis stall.
  await page.setInputFiles('#file-input', VERIFIED_IMAGE);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('#report')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#status')).toContainText('Analysis complete.');

  // Start a periodic main-thread timer and Long Task observer during unboxing-video.mp4 analysis
  // (which previously blocked the main thread for ~860 ms median).
  await page.locator('#file-meta .queue-clear-btn, #file-meta .file-chip-remove').first().click();
  await page.setInputFiles('#file-input', UNBOXING_VIDEO);

  await page.evaluate(() => {
    window.__stallMonitor = {
      maxLagMs: 0,
      ticks: 0,
      longTasks: [],
      lastTick: performance.now(),
      timerId: null,
      observer: null,
    };
    window.__stallMonitor.timerId = setInterval(() => {
      const now = performance.now();
      const lag = now - window.__stallMonitor.lastTick - 4;
      if (lag > window.__stallMonitor.maxLagMs) {
        window.__stallMonitor.maxLagMs = lag;
      }
      window.__stallMonitor.ticks += 1;
      window.__stallMonitor.lastTick = now;
    }, 4);
    if (typeof PerformanceObserver === 'function') {
      try {
        const obs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            window.__stallMonitor.longTasks.push(entry.duration);
          }
        });
        obs.observe({ type: 'longtask', buffered: false });
        window.__stallMonitor.observer = obs;
      } catch {}
    }
  });

  await page.locator('#analyze-btn').click();
  await expect(page.locator('#status')).toContainText('Analysis complete.', { timeout: 60000 });
  await expect(page.locator('#report .case-file-name')).toContainText('unboxing-video.mp4');
  await expect(page.locator('.evidence-summary .sig.sig-verified').first()).toBeVisible();

  const metrics = await page.evaluate(() => {
    clearInterval(window.__stallMonitor.timerId);
    window.__stallMonitor.observer?.disconnect();
    return {
      maxLagMs: window.__stallMonitor.maxLagMs,
      ticks: window.__stallMonitor.ticks,
      longTasks: window.__stallMonitor.longTasks,
      workerStats: window.__wasmWorkerStats,
    };
  });

  expect(pageErrors).toHaveLength(0);
  // Single worker instance reused across both scans in the same tab.
  expect(metrics.workerStats.created).toBe(1);
  // Periodic timer must keep ticking during WASM execution with no 50ms+ WASM main-thread block.
  expect(metrics.ticks).toBeGreaterThan(2);
  expect(metrics.maxLagMs).toBeLessThan(100);
  // No multi-hundred-millisecond WASM Long Tasks on the main thread.
  expect(metrics.longTasks.every((d) => d < 150)).toBe(true);
});

test('cancels a synchronous blocking WASM scan immediately, terminates the worker, and recovers on next scan', async ({
  page,
}) => {
  test.setTimeout(60000);
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  let scanCount = 0;

  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.__wasmWorkerStats = { created: 0, terminated: 0 };
    window.Worker = class TrackedWorker extends NativeWorker {
      constructor(url, options) {
        super(url, options);
        if (options?.type === 'module') {
          window.__wasmWorkerStats.created += 1;
        }
      }
      terminate() {
        window.__wasmWorkerStats.terminated += 1;
        return super.terminate();
      }
    };
  });

  await page.route(/\/pkg\/aicheck\.js(?:\?.*)?$/, async (route) => {
    scanCount += 1;
    const shouldBlock = scanCount === 1;
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export function analyzeMedia(bytes, name) {
          if (${shouldBlock}) {
            // Simulate a synchronous 3-second Rust WASM computation inside the worker.
            const deadline = Date.now() + 3000;
            while (Date.now() < deadline) {}
          }
          return {
            ai_generated: true,
            overall_confidence: 'high',
            file_name: name,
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
        }
      `,
    });
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).toContainText('Ready');

  await page.setInputFiles('#file-input', {
    name: 'heavy-sample.png',
    mimeType: 'image/png',
    buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  });

  await page.locator('#analyze-btn').click();
  const cancelBtn = page.locator('#cancel-btn');
  await expect(cancelBtn).toBeVisible();
  await expect(cancelBtn).toBeEnabled();

  // Give the worker a moment to enter the synchronous busy-loop, then click Cancel.
  await page.waitForTimeout(100);

  const cancelStart = Date.now();
  await cancelBtn.click();
  await expect(page.locator('#status')).toContainText('Analysis cancelled.');
  const cancelElapsedMs = Date.now() - cancelStart;

  // Main thread must cancel immediately instead of waiting for the 3000 ms synchronous WASM loop.
  expect(cancelElapsedMs).toBeLessThan(1000);
  await expect(cancelBtn).toHaveClass(/hidden/);
  await expect(page.locator('#report-skeleton')).toHaveClass(/hidden/);
  await expect(page.locator('#analyze-btn')).toBeEnabled();

  const statsAfterCancel = await page.evaluate(() => window.__wasmWorkerStats);
  expect(statsAfterCancel.created).toBe(1);
  expect(statsAfterCancel.terminated).toBe(1);

  // Starting a new scan must spawn a fresh worker and complete cleanly.
  await page.locator('#analyze-btn').click();
  await expect(page.locator('#report')).toBeVisible();
  await expect(page.locator('#report .signal-source')).toContainText('OpenAI');
  await expect(page.locator('#status')).toContainText('Analysis complete.');

  const statsAfterRecovery = await page.evaluate(() => window.__wasmWorkerStats);
  expect(statsAfterRecovery.created).toBe(2);
  expect(pageErrors).toHaveLength(0);
});

test('ai-image-metadata-viewer runs composite inspectAllImageMetadata in worker without buffer detachment', async ({
  page,
}) => {
  test.setTimeout(90000);
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.__wasmWorkerStats = { created: 0 };
    window.Worker = class TrackedWorker extends NativeWorker {
      constructor(url, options) {
        super(url, options);
        if (options?.type === 'module') {
          window.__wasmWorkerStats.created += 1;
        }
      }
    };
  });

  await page.goto('/en/tools/ai-image-metadata-viewer/');
  await page.locator('#tool-file-input').setInputFiles(PNG_SAMPLE);

  const out = page.locator('#tool-output');
  await expect(out).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#tool-status')).toContainText('Done');

  const result = await page.evaluate(() => ({
    report: window.__AICHECK_TOOL_LAST__,
    workerStats: window.__wasmWorkerStats,
  }));

  expect(pageErrors).toHaveLength(0);
  expect(result.workerStats.created).toBe(1);
  expect(result.report?.tool).toBe('ai-image-metadata-viewer');
  expect(result.report?.supported).toBe(true);
  expect(result.report?.fields?.length || result.report?.blobs?.length).toBeGreaterThan(0);
  expect(result.report?.c2pa).toBeTruthy();
});

test('analyzes real MP3 audio locally in WASM worker, renders inline audio player, and routes M4A without video frame extraction', async ({
  page,
}) => {
  test.setTimeout(90000);
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.addInitScript(() => {
    window.__videoFrameExtractorCalls = 0;
    window.__AICHECK_TEST_FRAME_EXTRACTOR__ = async () => {
      window.__videoFrameExtractorCalls += 1;
      return [];
    };
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).toContainText('Ready');

  await page.setInputFiles('#file-input', SUNO_MP3);
  await page.locator('#analyze-btn').click();
  await expect(page.locator('#status')).toContainText('Analysis complete.', { timeout: 60000 });
  await expect(page.locator('#report')).toBeVisible();
  await expect(page.locator('#report .case-file-name')).toContainText('ai_suno.mp3');
  await expect(page.locator('#report')).toContainText(/suno/i);
  await expect(page.locator('#report .signal-source').first()).toHaveText('ID3');
  await expect(page.locator('#report')).toContainText('audio/mpeg');
  await expect(
    page.locator('#report .report-preview[data-preview-kind="audio"] audio[controls]'),
  ).toBeVisible();

  // Verify M4A clip with ftyp M4A brand routes as audio and does NOT trigger video frame extraction.
  await page.locator('#file-meta .queue-clear-btn, #file-meta .file-chip-remove').first().click();
  const m4aBytes = Buffer.from([
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0x00, 0x00, 0x00, 0x00,
    0x4d, 0x34, 0x41, 0x20, 0x69, 0x73, 0x6f, 0x6d,
  ]);
  await page.setInputFiles('#file-input', {
    name: 'voice-memo.m4a',
    mimeType: 'audio/mp4',
    buffer: m4aBytes,
  });
  await page.locator('#analyze-btn').click();
  await expect(page.locator('#status')).toContainText('Analysis complete.', { timeout: 60000 });
  await expect(page.locator('#report .case-file-name')).toContainText('voice-memo.m4a');
  await expect(page.locator('#report')).toContainText('audio/mp4');
  await expect(
    page.locator('#report .report-preview[data-preview-kind="audio"] audio[controls]'),
  ).toBeVisible();

  const frameExtractorCalls = await page.evaluate(() => window.__videoFrameExtractorCalls);
  expect(frameExtractorCalls).toBe(0);
  expect(pageErrors).toHaveLength(0);
});
