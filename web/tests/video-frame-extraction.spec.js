import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setPageLang } from './page-lang.js';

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

test('in-place retried video preserves raw reports for subsequent frame retry and langchange', async ({
  page,
}) => {
  await page.route(/https:\/\/(unpkg\.com|cdn\.jsdelivr\.net)\/.*@ffmpeg/, async (route) => {
    await route.abort('failed');
  });

  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        let mediaAttempts = 0;
        let frameAttempts = 0;
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          mediaAttempts += 1;
          if (mediaAttempts === 1) {
            throw new Error('Transient video container error');
          }
          return {
            ...${JSON.stringify(MOCK_CLEAN_VIDEO_REPORT)},
            file_name: name,
            limitations: ['这不是万能 AI 鉴定器，只基于元数据、水印和启发式信号判断。'],
          };
        }
        export async function analyzeVideoFrameRgba(rgba, width, height, timestamp) {
          frameAttempts += 1;
          if (frameAttempts === 1) {
            throw new Error('Transient frame decode error');
          }
          return {
            ...${JSON.stringify(MOCK_FRAME_SIGNAL)},
            signals: [
              {
                source: 'WATERMARK',
                confidence: 'medium',
                tool: null,
                description: 'Video frame matched invisible watermark signal.',
                details: [{ key: 'frame_timestamp', value: timestamp.toFixed(1) + 's' }],
              },
            ],
          };
        }
      `,
    });
  });

  await page.goto('/');
  await expect(page.locator('#status')).not.toHaveText('');
  await setPageLang(page, 'en');
  await page.setInputFiles('#file-input', REAL_MP4_FIXTURE);
  await page.locator('#analyze-btn').click();

  // 1. Initial analysis fails with single-error card
  await expect(page.locator('.single-error-card')).toBeVisible({ timeout: 15000 });

  // 2. In-place retry succeeds for container, but frame extraction fails once
  await page.locator('[data-single-retry]').click();
  await expect(page.locator('.single-error-card')).toHaveCount(0);
  await expect(page.locator('#report')).toContainText(
    'Video frame watermark extraction could not be completed.',
    { timeout: 15000 },
  );
  const retryFramesBtn = page
    .locator('#status')
    .getByRole('button', { name: 'Retry frame extraction' });
  await expect(retryFramesBtn).toBeVisible();

  // 3. Clicking Retry frame extraction merges cleanly without wiping entry.report
  await retryFramesBtn.click();
  await expect(page.locator('#report .frame-timeline-pill--flagged').first()).toBeVisible({
    timeout: 15000,
  });
  await expect(page.locator('#report .signal-source').first()).toContainText('WATERMARK');
  await expect(page.locator('#status')).not.toHaveClass(/error/);
  await expect(page.locator('#status')).toContainText('Analysis complete.');

  // 4. Switching language re-localizes the retried + frame-merged report
  await setPageLang(page, 'de');
  await expect(page.locator('#report')).toContainText('Kein universeller KI-Detektor');
});

test('manual frame sampling button restores cleanly on cancel and busy clicks', async ({
  page,
}) => {
  await page.route('**/pkg/aicheck.js*', async (route) => {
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
          await new Promise((resolve) => setTimeout(resolve, 400));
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
    { name: 'clip-one.mp4', mimeType: 'video/mp4', buffer: videoBuffer },
    { name: 'clip-two.mp4', mimeType: 'video/mp4', buffer: videoBuffer },
  ]);
  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report .batch-item')).toHaveCount(2, { timeout: 15000 });
  // Expand the second batch item so both manual frame sampling buttons are visible
  await page.locator('#report .batch-item').nth(1).locator('> summary').click();

  const firstRunBtn = page.locator(
    '#report .batch-item-body[data-batch-idx="0"] button[data-action="run-frame-sampling"]',
  );
  const secondRunBtn = page.locator(
    '#report .batch-item-body[data-batch-idx="1"] button[data-action="run-frame-sampling"]',
  );
  await expect(firstRunBtn).toBeVisible();
  await expect(secondRunBtn).toBeVisible();
  const initialLabel = await firstRunBtn.textContent();

  // 1. Start manual frame sampling on first video -> first button becomes disabled
  await firstRunBtn.click();
  await expect(firstRunBtn).toBeDisabled();
  await expect(page.locator('#cancel-btn')).toBeVisible();

  // 2. Clicking second video's button while busy exits early and restores second button
  await secondRunBtn.click();
  await expect(secondRunBtn).toBeEnabled();
  await expect(secondRunBtn).toHaveText(initialLabel);
  await expect(firstRunBtn).toBeDisabled();

  // 3. Cancelling the active manual frame pass re-renders and restores the first button
  await page.locator('#cancel-btn').click();
  await expect(page.locator('#status')).toContainText('cancelled', { ignoreCase: true });
  await expect(firstRunBtn).toBeVisible();
  await expect(firstRunBtn).toBeEnabled();
  await expect(firstRunBtn).toHaveText(initialLabel);
});
