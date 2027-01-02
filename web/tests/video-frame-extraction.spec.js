import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_MP4_FIXTURE = path.join(__dirname, '../public/samples/signed-video.mp4');

const MOCK_CLEAN_VIDEO_REPORT = {
  ai_generated: false,
  overall_confidence: 'none',
  file_name: 'signed-video.mp4',
  mime_type: 'video/mp4',
  media_type: 'video',
  mode: 'browser-video-alpha',
  evidence_level: 'none',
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
  evidence_level: 'heuristic',
  signals: [
    {
      source: 'WATERMARK',
      confidence: 'medium',
      tool: null,
      description: 'Video frame matched invisible watermark signal.',
      details: [{ key: 'frame_timestamp', value: '1.0s' }],
    },
  ],
  limitations: [],
};

test('extracts 5 to 8 320x180 RGBA frames natively from a real MP4 without requesting FFmpeg CDN assets', async ({
  page,
}) => {
  const ffmpegCdnRequests = [];

  await page.route(/https:\/\/(unpkg\.com|cdn\.jsdelivr\.net)\/.*@ffmpeg/, async (route) => {
    ffmpegCdnRequests.push(route.request().url());
    await route.abort('failed');
  });

  await page.addInitScript(() => {
    window.__capturedVideoFrames = [];
    window.__frameExtractionElapsedMs = 0;
    const ch = new BroadcastChannel('aicheck-video-frame-mock-test');
    ch.addEventListener('message', (event) => {
      const data = event.data;
      if (!data) return;
      if (data.type === 'frame') {
        window.__capturedVideoFrames.push(data.frame);
        window.__frameExtractionElapsedMs = data.elapsedMs;
      }
    });
  });

  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        const __ch = new BroadcastChannel('aicheck-video-frame-mock-test');
        let __frameExtractionStartMs = 0;
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          __frameExtractionStartMs = performance.now();
          return { ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)}, file_name: name };
        }
        export async function analyzeVideoFrameRgba(rgba, width, height, timestamp) {
          let nonZeroCount = 0;
          for (let i = 0; i < rgba.length; i += 4) {
            if (rgba[i] !== 0 || rgba[i + 1] !== 0 || rgba[i + 2] !== 0) {
              nonZeroCount += 1;
              if (nonZeroCount >= 16) break;
            }
          }
          __ch.postMessage({
            type: 'frame',
            frame: {
              isUint8Array: rgba instanceof Uint8Array,
              byteLength: rgba?.length ?? -1,
              width,
              height,
              timestamp,
              nonZeroCount,
            },
            elapsedMs: performance.now() - __frameExtractionStartMs,
          });
          return ${JSON.stringify(MOCK_FRAME_SIGNAL)};
        }
      `,
    });
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', REAL_MP4_FIXTURE);

  const analyzeBtn = page.locator('#analyze-btn');
  await expect(analyzeBtn).toBeEnabled();
  await analyzeBtn.click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#report .signal-source').first()).toContainText('WATERMARK');
  await expect(page.locator('#status')).not.toHaveClass(/error/);
  await expect(page.locator('#status')).toContainText('Analysis complete.');

  // Zero requests to unpkg.com or cdn.jsdelivr.net for @ffmpeg/core.
  expect(ffmpegCdnRequests).toEqual([]);

  await expect
    .poll(async () => page.evaluate(() => (window.__capturedVideoFrames || []).length))
    .toBeGreaterThanOrEqual(5);

  const { frames, elapsedMs } = await page.evaluate(() => ({
    frames: window.__capturedVideoFrames || [],
    elapsedMs: window.__frameExtractionElapsedMs || 0,
  }));

  expect(frames.length).toBeGreaterThanOrEqual(5);
  expect(frames.length).toBeLessThanOrEqual(8);
  for (const frame of frames) {
    expect(frame.isUint8Array).toBe(true);
    expect(frame.width).toBe(320);
    expect(frame.height).toBe(180);
    expect(frame.byteLength).toBe(320 * 180 * 4);
    expect(frame.nonZeroCount).toBeGreaterThan(0);
    expect(frame.timestamp).toBe(Math.max(0, Math.round(frame.timestamp * 10) / 10));
  }
  for (let i = 1; i < frames.length; i += 1) {
    expect(frames[i - 1].timestamp).toBeLessThanOrEqual(frames[i].timestamp);
  }
  expect(elapsedMs).toBeGreaterThan(0);
  expect(elapsedMs).toBeLessThan(10000);
});

test('passes natively extracted RGBA Uint8Array frames to real WASM analyzeVideoFrameRgba without FFmpeg CDN requests', async ({
  page,
}) => {
  test.setTimeout(90000);
  const ffmpegCdnRequests = [];

  await page.route(/https:\/\/(unpkg\.com|cdn\.jsdelivr\.net)\/.*@ffmpeg/, async (route) => {
    ffmpegCdnRequests.push(route.request().url());
    await route.abort('failed');
  });

  await page.addInitScript(() => {
    window.__realWasmFrameCalls = [];
    const ch = new BroadcastChannel('aicheck-video-frame-real-test');
    ch.addEventListener('message', (event) => {
      if (event.data?.type === 'call') {
        window.__realWasmFrameCalls.push(event.data.call);
      }
    });
  });

  // Intercept /pkg/aicheck.js to wrap the real WASM module: keep real analyzeVideoFrameRgba
  // while forcing analyzeMedia to return an empty-signals video report so frame extraction runs.
  await page.route('**/pkg/aicheck.js', async (route) => {
    const response = await route.fetch();
    const originalBody = await response.text();
    const wrappedBody =
      `${originalBody}
      const __origAnalyzeVideoFrameRgba = analyzeVideoFrameRgba;
      const __realCh = new BroadcastChannel('aicheck-video-frame-real-test');
      export { __origAnalyzeVideoFrameRgba as __rawAnalyzeVideoFrameRgba };
    `
        .replace('export function analyzeMedia(', 'export function __origAnalyzeMedia(')
        .replace(
          'export function analyzeVideoFrameRgba(',
          'function __implAnalyzeVideoFrameRgba(',
        ) +
      `
      export function analyzeMedia(bytes, name) {
        return { ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)}, file_name: name };
      }
      export function analyzeVideoFrameRgba(rgba, width, height, timestamp) {
        const result = __implAnalyzeVideoFrameRgba(rgba, width, height, timestamp);
        __realCh.postMessage({
          type: 'call',
          call: {
            isUint8Array: rgba instanceof Uint8Array,
            byteLength: rgba.length,
            width,
            height,
            timestamp,
            mode: result?.mode,
            mime_type: result?.mime_type,
          },
        });
        return result;
      }
      `;
    await route.fulfill({
      status: response.status(),
      headers: response.headers(),
      body: wrappedBody,
    });
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', REAL_MP4_FIXTURE);

  const analyzeBtn = page.locator('#analyze-btn');
  await expect(analyzeBtn).toBeEnabled();
  await analyzeBtn.click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#status')).not.toHaveClass(/error/);
  await expect(page.locator('#status')).toContainText('Analysis complete.');
  expect(ffmpegCdnRequests).toEqual([]);

  await expect
    .poll(async () => page.evaluate(() => (window.__realWasmFrameCalls || []).length))
    .toBeGreaterThanOrEqual(5);

  const calls = await page.evaluate(() => window.__realWasmFrameCalls || []);
  expect(calls.length).toBeGreaterThanOrEqual(5);
  expect(calls.length).toBeLessThanOrEqual(8);
  for (const call of calls) {
    expect(call.isUint8Array).toBe(true);
    expect(call.byteLength).toBe(320 * 180 * 4);
    expect(call.width).toBe(320);
    expect(call.height).toBe(180);
    expect(call.mode).toBe('browser-video-frame');
    expect(call.mime_type).toBe('video/frame-rgba');
  }
});

test('lazily falls back to FFmpeg CDN mirrors when native video decoding fails on an unsupported container', async ({
  page,
}) => {
  const ffmpegCdnRequests = [];

  await page.addInitScript(() => {
    window.__AICHECK_LOADER_CONFIG__ = {
      wasmRetryDelayMs: 20,
      ffmpegTimeoutMs: 2000,
    };
  });

  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          return {
            ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)},
            file_name: name,
            mime_type: 'video/x-msvideo',
          };
        }
        export async function analyzeVideoFrameRgba() {
          return ${JSON.stringify(MOCK_FRAME_SIGNAL)};
        }
      `,
    });
  });

  await page.route(/https:\/\/(unpkg\.com|cdn\.jsdelivr\.net)\/.*@ffmpeg/, async (route) => {
    ffmpegCdnRequests.push(route.request().url());
    await route.abort('failed');
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', {
    name: 'legacy-clip.avi',
    mimeType: 'video/x-msvideo',
    buffer: Buffer.from('RIFF0000AVI fake-avi-payload'),
  });

  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#report')).toContainText(
    'Video frame watermark extraction could not be completed.',
  );
  await expect(page.locator('#status')).toHaveClass(/error/);
  await expect(
    page.locator('#status').getByRole('button', { name: 'Retry frame extraction' }),
  ).toBeVisible();

  expect(
    ffmpegCdnRequests.some((url) => url.startsWith('https://unpkg.com/@ffmpeg/core@0.12.10/')),
  ).toBe(true);
  expect(
    ffmpegCdnRequests.some((url) =>
      url.startsWith('https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/'),
    ),
  ).toBe(true);
});

test('renders clean frame timeline strip for zero-hit video, supports click-to-seek, and disables seek in saved history', async ({
  page,
}) => {
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          return { ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)}, file_name: name };
        }
        export async function analyzeVideoFrameRgba() {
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
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', REAL_MP4_FIXTURE);
  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report .frame-timeline')).toBeVisible({ timeout: 15000 });
  const pills = page.locator('#report .frame-timeline-pill');
  const pillCount = await pills.count();
  expect(pillCount).toBeGreaterThanOrEqual(5);
  expect(pillCount).toBeLessThanOrEqual(8);

  // Every sampled pill is marked clean and enabled for click-to-seek.
  for (let i = 0; i < pillCount; i += 1) {
    await expect(pills.nth(i)).toHaveAttribute('data-frame-status', 'clean');
    await expect(pills.nth(i)).toBeEnabled();
  }

  // Click the 3rd pill and verify video.currentTime seeks and active pill updates.
  const targetPill = pills.nth(2);
  const expectedTs = Number(await targetPill.getAttribute('data-seek-seconds'));
  await targetPill.click();
  await expect(targetPill).toHaveClass(/is-active/);
  await expect(targetPill).toHaveAttribute('aria-pressed', 'true');

  const currentTime = await page.evaluate(() => {
    const video = document.querySelector('#report video.report-preview-media');
    return video ? video.currentTime : -1;
  });
  expect(Math.abs(currentTime - expectedTs)).toBeLessThanOrEqual(0.25);

  // Reload and reopen from local history: timeline renders cleanly with disabled seek buttons.
  await page.reload();
  await expect(page.locator('.history-item').first()).toBeVisible();
  await page.locator('.history-item').first().click();

  await expect(page.locator('#report .frame-timeline')).toBeVisible();
  await expect(page.locator('#report video.report-preview-media')).toHaveCount(0);
  const historyPills = page.locator('#report .frame-timeline-pill');
  await expect(historyPills).toHaveCount(pillCount);
  await expect(historyPills.first()).toBeDisabled();
  await expect(page.locator('#report .frame-timeline-note')).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test('highlights flagged frames, seeks from evidence card timestamp button, and runs manual frame check on container-hit video', async ({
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
            ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)},
            file_name: name,
            ai_generated: true,
            overall_confidence: 'medium',
            evidence_level: 'declared',
            signals: [
              {
                source: 'MP4',
                confidence: 'medium',
                tool: 'sora',
                description: 'MP4 container metadata references Sora.',
                details: [{ key: 'encoder', value: 'sora-v1' }],
              },
            ],
          };
        }
        export async function analyzeVideoFrameRgba(rgba, width, height, timestamp) {
          if (Math.abs(timestamp - 0.7) < 0.25) {
            return {
              ai_generated: true,
              overall_confidence: 'high',
              file_name: null,
              mime_type: 'video/frame-rgba',
              media_type: 'video-frame',
              mode: 'browser-video-frame',
              evidence_level: 'heuristic',
              signals: [
                {
                  source: 'WATERMARK',
                  confidence: 'high',
                  tool: null,
                  description: 'Visible AI corner watermark detected.',
                  details: [
                    { key: 'corner', value: 'bottom-right' },
                    { key: 'frame_timestamp', value: timestamp.toFixed(1) + 's' },
                  ],
                },
              ],
              limitations: [],
            };
          }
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
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', REAL_MP4_FIXTURE);
  await page.locator('#analyze-btn').click();

  // Container signal skips frame sampling by default and offers an inline trigger button.
  await expect(page.locator('#report .frame-timeline--skipped')).toBeVisible({ timeout: 15000 });
  const runBtn = page.locator('#report button[data-action="run-frame-sampling"]');
  await expect(runBtn).toBeVisible();
  await runBtn.click();

  // Timeline populates with flagged + clean pills while preserving container signal.
  const flaggedPill = page.locator('#report .frame-timeline-pill--flagged').first();
  await expect(flaggedPill).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#report .signal-source')).toContainText(['MP4', 'WATERMARK']);

  // Clicking the evidence card frame_timestamp seek button seeks video and activates matching pill.
  const evidenceSeekBtn = page.locator('#report .evidence-card button.frame-seek-btn').first();
  await expect(evidenceSeekBtn).toBeVisible();
  await expect(evidenceSeekBtn).toBeEnabled();
  const expectedTs = Number(await evidenceSeekBtn.getAttribute('data-seek-seconds'));
  await evidenceSeekBtn.click();

  await expect(flaggedPill).toHaveClass(/is-active/);
  const currentTime = await page.evaluate(() => {
    const video = document.querySelector('#report video.report-preview-media');
    return video ? video.currentTime : -1;
  });
  expect(Math.abs(currentTime - expectedTs)).toBeLessThanOrEqual(0.25);
});

test('isolates click-to-seek across batch video reports', async ({ page }) => {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          return { ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)}, file_name: name };
        }
        export async function analyzeVideoFrameRgba() {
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
  await expect(page.locator('#status')).not.toHaveText('');
  const videoBuffer = (await import('node:fs')).readFileSync(REAL_MP4_FIXTURE);
  await page.setInputFiles('#file-input', [
    {
      name: 'first-clip.mp4',
      mimeType: 'video/mp4',
      buffer: videoBuffer,
    },
    {
      name: 'second-clip.mp4',
      mimeType: 'video/mp4',
      buffer: videoBuffer,
    },
  ]);
  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report .batch-item')).toHaveCount(2, { timeout: 20000 });
  // Open second batch item as well so both video elements are visible.
  await page.locator('#report .batch-item').nth(1).locator('> summary').click();

  const firstItem = page.locator('#report .batch-item-body[data-batch-idx="0"]');
  const secondItem = page.locator('#report .batch-item-body[data-batch-idx="1"]');

  const firstTargetPill = firstItem.locator('.frame-timeline-pill').nth(3);
  const expectedTs = Number(await firstTargetPill.getAttribute('data-seek-seconds'));
  await firstTargetPill.click();

  const times = await page.evaluate(() => {
    const v0 = document.querySelector(
      '#report .batch-item-body[data-batch-idx="0"] video.report-preview-media',
    );
    const v1 = document.querySelector(
      '#report .batch-item-body[data-batch-idx="1"] video.report-preview-media',
    );
    return { t0: v0 ? v0.currentTime : -1, t1: v1 ? v1.currentTime : -1 };
  });

  expect(Math.abs(times.t0 - expectedTs)).toBeLessThanOrEqual(0.25);
  expect(times.t1).toBe(0);
  await expect(secondItem.locator('.frame-timeline-pill.is-active')).toHaveCount(0);
});

test('pipelines frame 1 to wasmApi.analyzeVideoFrameRgba before frame 2 finishes seeking and keeps peak buffered RGBA frames at 1', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__pipelineEvents = [];
    window.__inFlightWasmCalls = 0;
    window.__peakInFlightWasmCalls = 0;
    let seekCount = 0;

    // Observe native video 'seeked' events on detached extraction <video> elements.
    const origAddEventListener = HTMLMediaElement.prototype.addEventListener;
    HTMLMediaElement.prototype.addEventListener = function (type, listener, options) {
      if (type === 'seeked' && typeof listener === 'function') {
        const wrapped = function (...args) {
          seekCount += 1;
          window.__pipelineEvents.push({ type: 'seeked', index: seekCount, t: performance.now() });
          return listener.apply(this, args);
        };
        return origAddEventListener.call(this, type, wrapped, options);
      }
      return origAddEventListener.call(this, type, listener, options);
    };

    const ch = new BroadcastChannel('aicheck-pipeline-order-test');
    ch.addEventListener('message', (event) => {
      const data = event.data;
      if (!data) return;
      if (data.type === 'wasm-start') {
        window.__inFlightWasmCalls += 1;
        window.__peakInFlightWasmCalls = Math.max(
          window.__peakInFlightWasmCalls,
          window.__inFlightWasmCalls,
        );
        window.__pipelineEvents.push({
          type: 'wasm-start',
          index: data.index,
          t: performance.now(),
        });
      } else if (data.type === 'wasm-end') {
        window.__inFlightWasmCalls -= 1;
        window.__pipelineEvents.push({
          type: 'wasm-end',
          index: data.index,
          t: performance.now(),
        });
      }
    });
  });

  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        const __ch = new BroadcastChannel('aicheck-pipeline-order-test');
        let __callIndex = 0;
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          return { ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)}, file_name: name };
        }
        export async function analyzeVideoFrameRgba(rgba, width, height, timestamp) {
          const idx = ++__callIndex;
          __ch.postMessage({ type: 'wasm-start', index: idx, timestamp });
          // Small delay so worker execution overlaps with the next main-thread seek.
          await new Promise((r) => setTimeout(r, 15));
          __ch.postMessage({ type: 'wasm-end', index: idx, timestamp });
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
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', REAL_MP4_FIXTURE);
  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report .frame-timeline')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#status')).toContainText('Analysis complete.');

  const stats = await page.evaluate(() => ({
    events: window.__pipelineEvents || [],
    peakInFlight: window.__peakInFlightWasmCalls || 0,
  }));

  const wasmStart1Idx = stats.events.findIndex((e) => e.type === 'wasm-start' && e.index === 1);
  const seeked2Idx = stats.events.findIndex((e) => e.type === 'seeked' && e.index === 2);
  expect(wasmStart1Idx).toBeGreaterThanOrEqual(0);
  expect(seeked2Idx).toBeGreaterThanOrEqual(0);
  // Frame 1 MUST be dispatched to the WASM worker before frame 2 finishes seeking.
  expect(wasmStart1Idx).toBeLessThan(seeked2Idx);
  // Peak in-flight/buffered RGBA frames must stay bounded at 1.
  expect(stats.peakInFlight).toBe(1);
});

test('FFmpeg.wasm fallback uses WORKERFS without a second file.arrayBuffer() read and runs ffmpeg.exec once', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__arrayBufferCalls = 0;
    const origArrayBuffer = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function (...args) {
      if (this instanceof File) {
        window.__arrayBufferCalls += 1;
      }
      return origArrayBuffer.apply(this, args);
    };

    const log = {
      createDirCalls: [],
      mountCalls: [],
      unmountCalls: [],
      deleteDirCalls: [],
      writeFileCalls: [],
      execCalls: [],
      readFileCalls: [],
      deleteFileCalls: [],
    };
    window.__ffmpegFallbackLog = log;

    window.__AICHECK_LOADER_CONFIG__ = {
      createFfmpeg: async () => {
        const files = new Map();
        return {
          createDir: async (dir) => {
            log.createDirCalls.push(dir);
            return true;
          },
          mount: async (fsType, options, mountPoint) => {
            log.mountCalls.push({
              fsType,
              mountPoint,
              blobCount: options?.blobs?.length || 0,
              blobName: options?.blobs?.[0]?.name || null,
            });
            return true;
          },
          unmount: async (mountPoint) => {
            log.unmountCalls.push(mountPoint);
            return true;
          },
          deleteDir: async (dir) => {
            log.deleteDirCalls.push(dir);
            return true;
          },
          writeFile: async (path, data) => {
            log.writeFileCalls.push(path);
            files.set(path, data);
            return true;
          },
          exec: async (args) => {
            log.execCalls.push(args);
            for (let i = 0; i < args.length; i += 1) {
              if (args[i] === 'rawvideo' && args[i + 1]) {
                const frame = new Uint8Array(320 * 180 * 4);
                frame.fill(42);
                files.set(args[i + 1], frame);
              }
            }
            return 0;
          },
          readFile: async (path) => {
            log.readFileCalls.push(path);
            return files.get(path);
          },
          deleteFile: async (path) => {
            log.deleteFileCalls.push(path);
            files.delete(path);
            return true;
          },
          terminate: () => {},
        };
      },
    };
  });

  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          return {
            ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)},
            file_name: name,
            mime_type: 'video/x-msvideo',
          };
        }
        export async function analyzeVideoFrameRgba() {
          return ${JSON.stringify(MOCK_FRAME_SIGNAL)};
        }
      `,
    });
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', {
    name: 'legacy-clip.avi',
    mimeType: 'video/x-msvideo',
    buffer: Buffer.from('RIFF0000AVI fake-avi-payload'),
  });

  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#report .signal-source').first()).toContainText('WATERMARK');
  await expect(page.locator('#status')).not.toHaveClass(/error/);
  await expect(page.locator('#status')).toContainText('Analysis complete.');

  const result = await page.evaluate(() => ({
    arrayBufferCalls: window.__arrayBufferCalls,
    log: window.__ffmpegFallbackLog,
  }));

  // file.arrayBuffer() is called only once (for runAnalysis -> analyzeMedia), never again for FFmpeg.
  expect(result.arrayBufferCalls).toBe(1);
  expect(result.log.writeFileCalls).toEqual([]);
  expect(result.log.mountCalls.length).toBe(1);
  expect(result.log.mountCalls[0].fsType).toBe('WORKERFS');
  expect(result.log.mountCalls[0].blobCount).toBe(1);
  // Single multi-seek ffmpeg.exec invocation instead of 5-8 sequential passes.
  expect(result.log.execCalls.length).toBe(1);
  const execArgs = result.log.execCalls[0];
  const ssCount = execArgs.filter((arg) => arg === '-ss').length;
  const inputCount = execArgs.filter((arg) => arg === '-i').length;
  expect(ssCount).toBeGreaterThanOrEqual(5);
  expect(inputCount).toBe(ssCount);
  // Mount point and extracted frame files are cleaned up.
  expect(result.log.unmountCalls).toEqual(result.log.createDirCalls);
  expect(result.log.deleteDirCalls).toEqual(result.log.createDirCalls);
  expect(result.log.deleteFileCalls.length).toBe(ssCount);
});
