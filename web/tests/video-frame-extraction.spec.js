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

test('extracts three 320x180 RGBA frames natively from a real MP4 without requesting FFmpeg CDN assets', async ({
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
    .toBe(3);

  const { frames, elapsedMs } = await page.evaluate(() => ({
    frames: window.__capturedVideoFrames || [],
    elapsedMs: window.__frameExtractionElapsedMs || 0,
  }));

  expect(frames).toHaveLength(3);
  for (const frame of frames) {
    expect(frame.isUint8Array).toBe(true);
    expect(frame.width).toBe(320);
    expect(frame.height).toBe(180);
    expect(frame.byteLength).toBe(320 * 180 * 4);
    expect(frame.nonZeroCount).toBeGreaterThan(0);
    expect(frame.timestamp).toBe(Math.max(0, Math.round(frame.timestamp * 10) / 10));
  }
  expect(frames[0].timestamp).toBeLessThanOrEqual(frames[1].timestamp);
  expect(frames[1].timestamp).toBeLessThanOrEqual(frames[2].timestamp);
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
    .toBe(3);

  const calls = await page.evaluate(() => window.__realWasmFrameCalls || []);
  expect(calls).toHaveLength(3);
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
