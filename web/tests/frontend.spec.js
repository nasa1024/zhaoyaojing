import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_MP4_FIXTURE = path.join(__dirname, '../public/samples/signed-video.mp4');
const FFMPEG_CORE_ESM_DIR = path.join(__dirname, '../node_modules/@ffmpeg/core/dist/esm');

test.use({ locale: 'zh-CN' });

const mockCapabilities = {
  supported_platforms: ['Midjourney', 'OpenAI', 'Adobe Firefly'],
  supported_formats: ['JPEG', 'PNG', 'WebP', 'MP4', 'MOV'],
  supported_signal_types: ['EXIF', 'XMP', 'PNG 文本块', 'MP4 元数据', '视频帧水印'],
};

const mockReport = {
  ai_generated: true,
  overall_confidence: 'high',
  file_name: 'sample.png',
  mime_type: 'image/png',
  mode: 'browser-image-alpha',
  signals: [
    {
      source: 'OpenAI',
      confidence: 'high',
      tool: 'gpt-image-1',
      description: '检测到 OpenAI 生成图片元数据。',
      details: [{ key: 'Software', value: 'OpenAI' }],
    },
  ],
  limitations: ['截图或二次导出可能移除元数据。'],
};

const mockVideoReport = {
  ai_generated: true,
  overall_confidence: 'medium',
  file_name: 'sample.mp4',
  mime_type: 'video/mp4',
  media_type: 'video',
  mode: 'browser-video-alpha',
  signals: [
    {
      source: 'MP4',
      confidence: 'medium',
      tool: 'kling',
      description: 'MP4 SEI marker 命中已知 AI 视频工具。',
      details: [{ key: 'SEI marker', value: 'kling-ai' }],
    },
  ],
  limitations: ['视频帧分析可能较慢。'],
};

const mockFrameReport = {
  ai_generated: false,
  overall_confidence: 'none',
  file_name: 'clean-video.mp4',
  mime_type: 'video/mp4',
  media_type: 'video',
  mode: 'browser-video-alpha',
  signals: [],
  limitations: ['视频帧分析可能较慢。'],
};

const mockFrameSignal = {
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
      description: '视频帧 1.0s 命中隐形水印信号。',
      details: [{ key: 'frame_timestamp', value: '1.0s' }],
    },
  ],
  limitations: [],
};

test.beforeEach(async ({ page }) => {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function supportedImageCapabilities() { return ${JSON.stringify(mockCapabilities)}; }
        export async function supportedMediaCapabilities() { return ${JSON.stringify(mockCapabilities)}; }
        export async function analyzeImage(bytes, name) { return { ...${JSON.stringify(mockReport)}, file_name: name }; }
        export async function analyzeMedia(bytes, name) {
          if (name.endsWith('.mp4')) {
            return name === 'clean-video.mp4'
              ? { ...${JSON.stringify(mockFrameReport)}, file_name: name }
              : { ...${JSON.stringify(mockVideoReport)}, file_name: name };
          }
          return { ...${JSON.stringify(mockReport)}, file_name: name };
        }
        export async function analyzeVideoFrameRgba(bytes, width, height, timestamp) {
          return { ...${JSON.stringify(mockFrameSignal)}, file_name: null };
        }
      `,
    });
  });
});

test('shows trust indicators, selected file metadata, and accessible controls', async ({
  page,
}) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: 'AI 图片/视频检测：别问它像不像，看它留下了什么' }),
  ).toBeVisible();
  await expect(page.getByText('文件在你的浏览器中处理，不会离开你的设备。')).toBeVisible();
  await expect(page.getByText('隐私优先')).toBeVisible();
  await expect(page.getByText('适合原图检测')).toBeVisible();

  // capability lists are static server-rendered HTML (no wasm needed to show them)
  await expect(page.locator('#platform-list')).toContainText('Midjourney');
  await expect(page.locator('#platform-list')).toContainText('Adobe Firefly');
  await expect(page.locator('#format-list')).toContainText('image/png');
  await expect(page.locator('#signal-types')).toContainText('EXIF 元数据');

  await page.setInputFiles('#file-input', {
    name: 'sample.png',
    mimeType: 'image/png',
    buffer: Buffer.from([137, 80, 78, 71]),
  });

  await expect(page.locator('#file-meta').getByText('sample.png', { exact: true })).toBeVisible();
  await expect(page.locator('#file-meta').getByText('4 B')).toBeVisible();
  await expect(page.getByRole('button', { name: '开始检测' })).toBeEnabled();

  await page.getByRole('button', { name: '开始检测' }).click();
  await expect(page.locator('#report').getByText('检测到 AI 来源信号')).toBeVisible();
  await expect(
    page.locator('#report .signal-source').getByText('OpenAI', { exact: true }),
  ).toBeVisible();
});

test('does not load the engine wasm until analysis is triggered', async ({ page }) => {
  let pkgRequested = false;
  page.on('request', (req) => {
    if (req.url().includes('/pkg/aicheck.js')) pkgRequested = true;
  });

  await page.goto('/');
  await expect(page.getByRole('button', { name: '开始检测' })).toBeVisible();
  // engine wasm must NOT be fetched on initial page load
  expect(pkgRequested).toBe(false);

  await page.setInputFiles('#file-input', {
    name: 'sample.png',
    mimeType: 'image/png',
    buffer: Buffer.from([137, 80, 78, 71]),
  });
  await expect(page.getByRole('button', { name: '开始检测' })).toBeEnabled();
  await page.getByRole('button', { name: '开始检测' }).click();
  await expect(page.locator('#report')).toBeVisible();
  // engine wasm is fetched lazily on first analysis
  expect(pkgRequested).toBe(true);
});

test('preloads wasm concurrently when clicking Try Sample while keeping initial load lazy', async ({
  page,
}) => {
  let pkgRequested = false;
  let pkgRequestedBeforeSampleFinish = false;
  let releaseSample;
  const sampleHeld = new Promise((resolve) => {
    releaseSample = resolve;
  });

  page.on('request', (req) => {
    if (req.url().includes('/pkg/aicheck.js')) pkgRequested = true;
  });

  await page.route('**/data/samples.json', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify([{ id: 'sample-test', fileRef: '/samples/test-sample.png' }]),
    });
  });

  await page.route('**/samples/test-sample.png', async (route) => {
    await sampleHeld;
    pkgRequestedBeforeSampleFinish = pkgRequested;
    await route.fulfill({
      contentType: 'image/png',
      body: Buffer.from([137, 80, 78, 71]),
    });
  });

  await page.goto('/');
  await expect(page.locator('#open-sample')).toBeVisible();
  expect(pkgRequested).toBe(false);

  await page.locator('#open-sample').click();
  await expect.poll(() => pkgRequested).toBe(true);
  releaseSample();

  await expect(page.locator('#report')).toBeVisible();
  expect(pkgRequestedBeforeSampleFinish).toBe(true);
});

test('accepts and renders video metadata reports', async ({ page }) => {
  await page.goto('/');

  await page.setInputFiles('#file-input', {
    name: 'sample.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('fake-video'),
  });

  await expect(page.locator('#file-meta').getByText('sample.mp4', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '开始检测' })).toBeEnabled();

  await page.getByRole('button', { name: '开始检测' }).click();
  await expect(page.locator('#report').getByText('检测到 AI 来源信号')).toBeVisible();
  await expect(
    page.locator('#report .signal-source').getByText('MP4', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('#report').getByText('video/mp4')).toBeVisible();
});

test('merges video frame watermark analysis when video metadata has no signals', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__AICHECK_TEST_FRAME_EXTRACTOR__ = async () => [
      { rgba: new Uint8Array([128, 128, 128, 255]), width: 1, height: 1, timestamp: 1 },
    ];
  });
  await page.goto('/');

  await page.setInputFiles('#file-input', {
    name: 'clean-video.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('fake-video'),
  });

  await page.getByRole('button', { name: '开始检测' }).click();
  await expect(page.locator('#report').getByText('视频帧 1.0s 命中隐形水印信号。')).toBeVisible();
  await expect(
    page.locator('#report .signal-source').getByText('WATERMARK', { exact: true }),
  ).toBeVisible();
});

test('keeps the primary interface usable on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: 'AI 图片/视频检测：别问它像不像，看它留下了什么' }),
  ).toBeVisible();
  await expect(page.getByLabel('点击、拖拽或粘贴图片/视频到此处')).toBeVisible();

  const metrics = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width);
});

test('home pages in every language fit phone and tablet widths', async ({ page }) => {
  // Layout only needs local files; waiting for third-party scripts makes nine pages slow.
  await page.route(
    (url) => url.hostname !== '127.0.0.1',
    (route) => route.abort(),
  );
  for (const path of ['/', '/zh-TW/', '/en/', '/ja/', '/ko/', '/de/', '/fr/', '/es/', '/pt-BR/']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [360, 768]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect.soft(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test('keeps language in the URL and localized links', async ({ page }) => {
  await page.goto('/en/platforms/midjourney/');

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://www.aicheck365.com/en/platforms/midjourney/',
  );
  await expect(page.locator('.site-logo')).toHaveAttribute('href', '/en/');
  await expect(page.locator('.site-nav a').first()).toHaveAttribute('href', '/en/platforms/');
  await expect(page.locator('.related-links a').first()).toHaveAttribute(
    'href',
    '/en/platforms/dall-e/',
  );

  await page.locator('#lang-switch').click();
  await page.locator('#lang-menu a[lang="ja"]').click();
  await expect(page).toHaveURL('/ja/platforms/midjourney/');
});

test('serves sitemap entrypoint and includes localized routes', async ({ request }) => {
  const sitemap = await request.get('/sitemap-index.xml');
  expect(sitemap.ok()).toBeTruthy();
  expect(sitemap.headers()['content-type']).toMatch(/xml/);

  const sitemapText = await sitemap.text();
  expect(sitemapText).toContain('https://www.aicheck365.com/sitemap-0.xml');

  const urlset = await request.get('/sitemap-0.xml');
  expect(urlset.ok()).toBeTruthy();

  const urlsetText = await urlset.text();
  expect(urlsetText).toContain('https://www.aicheck365.com/en/platforms/midjourney/');
  expect(urlsetText).toContain('https://www.aicheck365.com/blog/how-to-detect-ai-videos/');
});

test('pastes an unnamed clipboard image, auto-runs on empty queue, ignores editable inputs, and emits paste analytics', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__ga_calls__ = [];
    window.gtag = function (type, name, params) {
      window.__ga_calls__.push({ type, name, params: params || {} });
    };
  });

  await page.goto('/');
  await expect(page.locator('#status')).toContainText('就绪');

  // Paste inside an editable input must be ignored by the detector.
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.id = 'temp-editable-input';
    input.type = 'text';
    document.body.appendChild(input);
    input.focus();

    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], '', { type: 'image/png' }));
    const ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    input.dispatchEvent(ev);
    input.remove();
  });

  await expect(page.locator('#file-meta')).toHaveClass(/hidden/);
  await expect(page.locator('#report')).toHaveClass(/hidden/);

  // Paste an unnamed PNG blob at document level -> fallback filename pasted-image.png + auto-run.
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], '', { type: 'image/png' }));
    const ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    document.dispatchEvent(ev);
  });

  await expect(
    page.locator('#file-meta').getByText('pasted-image.png', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('#report')).toBeVisible();
  await expect(page.locator('#report').getByText('检测到 AI 来源信号')).toBeVisible();

  const gaCalls = await page.evaluate(() => window.__ga_calls__ || []);
  const pasteEvent = gaCalls.find(
    (c) => c.name === 'upload_started' && c.params.input_source === 'paste',
  );
  expect(pasteEvent).toBeTruthy();
  expect(pasteEvent.params.file_count).toBe(1);
});

test('ready status survives a language script that loads after the detector', async ({ page }) => {
  await page.route('**/scripts/lang-init.js*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });
  await page.goto('/');
  await expect(page.locator('#status')).toContainText('就绪');
});

test('auto-runs analysis when a single supported file is dropped onto an empty queue', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#status')).toContainText('就绪');

  await page.evaluate(() => {
    const zone = document.getElementById('upload-zone');
    const dt = new DataTransfer();
    dt.items.add(
      new File([new Uint8Array([137, 80, 78, 71])], 'dropped-single.png', { type: 'image/png' }),
    );
    zone.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }),
    );
  });

  await expect(
    page.locator('#file-meta').getByText('dropped-single.png', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('#report')).toBeVisible();
  await expect(
    page.locator('#report .signal-source').getByText('OpenAI', { exact: true }),
  ).toBeVisible();
});

test('appends files additively with deduplication, removes individual chips, and clears queue', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  // Pick first file (does not auto-run).
  await page.setInputFiles('#file-input', {
    name: 'first-image.png',
    mimeType: 'image/png',
    buffer: Buffer.from([137, 80, 78, 71]),
  });
  await expect(page.locator('#file-meta .file-chip')).toHaveCount(1);
  await expect(page.locator('#file-meta .queue-clear-btn')).toHaveCount(0);

  // Drop a second file while queue is non-empty -> appends without auto-running.
  await page.evaluate(() => {
    const zone = document.getElementById('upload-zone');
    const dt = new DataTransfer();
    dt.items.add(
      new File(
        [new Uint8Array([1, 2, 3, 4, 5, 6])],
        'second-very-long-filename-for-mobile-overflow-check.png',
        { type: 'image/png', lastModified: 1700000000000 },
      ),
    );
    zone.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }),
    );
  });

  await expect(page.locator('#file-meta .file-chip')).toHaveCount(2);
  await expect(page.locator('#report')).toHaveClass(/hidden/);
  await expect(page.locator('#file-meta .queue-clear-btn')).toBeVisible();

  // Dropping the exact same file again is deduplicated.
  await page.evaluate(() => {
    const zone = document.getElementById('upload-zone');
    const dt = new DataTransfer();
    dt.items.add(
      new File(
        [new Uint8Array([1, 2, 3, 4, 5, 6])],
        'second-very-long-filename-for-mobile-overflow-check.png',
        { type: 'image/png', lastModified: 1700000000000 },
      ),
    );
    zone.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }),
    );
  });
  await expect(page.locator('#file-meta .file-chip')).toHaveCount(2);

  // Verify no horizontal overflow on 390px mobile with long chip filename.
  const metrics = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width);

  // Remove only the first chip.
  await page.locator('#file-meta .file-chip-remove').first().click();
  await expect(page.locator('#file-meta .file-chip')).toHaveCount(1);
  await expect(page.locator('#file-meta').getByText('first-image.png')).toHaveCount(0);
  await expect(
    page.locator('#file-meta').getByText('second-very-long-filename-for-mobile-overflow-check.png'),
  ).toBeVisible();
  await expect(page.locator('#analyze-btn')).toBeEnabled();

  // Add another file and test Clear all.
  await page.setInputFiles('#file-input', {
    name: 'third-image.png',
    mimeType: 'image/png',
    buffer: Buffer.from([137, 80, 78, 71, 0]),
  });
  await expect(page.locator('#file-meta .file-chip')).toHaveCount(2);
  await page.locator('#file-meta .queue-clear-btn').click();
  await expect(page.locator('#file-meta')).toHaveClass(/hidden/);
  await expect(page.locator('#analyze-btn')).toBeDisabled();
});

test('cancels an active video frame scan cleanly, emits analysis_cancelled without analysis_failed, and recovers for a fresh run', async ({
  page,
}) => {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.addInitScript(() => {
    window.__ga_calls__ = [];
    window.gtag = function (type, name, params) {
      window.__ga_calls__.push({ type, name, params: params || {} });
    };
    window.__extractStarted = false;
    window.__extractAborted = false;
    window.__AICHECK_TEST_FRAME_EXTRACTOR__ = (_file, _bytes, signal) =>
      new Promise((resolve, reject) => {
        window.__extractStarted = true;
        if (signal?.aborted) {
          window.__extractAborted = true;
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
          return;
        }
        signal?.addEventListener(
          'abort',
          () => {
            window.__extractAborted = true;
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          },
          { once: true },
        );
      });
  });

  await page.goto('/');

  await page.setInputFiles('#file-input', {
    name: 'clean-video.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('fake-video'),
  });

  const cancelBtn = page.locator('#cancel-btn');
  await expect(cancelBtn).toHaveClass(/hidden/);
  await expect(cancelBtn).toBeDisabled();

  await page.locator('#analyze-btn').click();

  await expect(cancelBtn).toBeVisible();
  await expect(cancelBtn).toBeEnabled();
  await expect(page.locator('#file-meta .file-chip-remove').first()).toBeDisabled();
  await page.waitForFunction(() => window.__extractStarted === true);

  await cancelBtn.click();

  await expect(page.locator('#report-skeleton')).toHaveClass(/hidden/);
  await expect(cancelBtn).toHaveClass(/hidden/);
  await expect(page.locator('#status')).toContainText('检测已取消。');
  await expect(page.locator('#analyze-btn')).toBeEnabled();
  await expect(page.locator('#file-meta .file-chip-remove').first()).toBeEnabled();

  const aborted = await page.evaluate(() => window.__extractAborted);
  expect(aborted).toBe(true);

  const gaCalls = await page.evaluate(() => window.__ga_calls__ || []);
  expect(gaCalls.some((c) => c.name === 'analysis_cancelled')).toBe(true);
  expect(gaCalls.some((c) => c.name === 'analysis_failed')).toBe(false);
  expect(pageErrors).toHaveLength(0);

  // Subsequent fresh analysis must succeed cleanly.
  await page.evaluate(() => {
    window.__AICHECK_TEST_FRAME_EXTRACTOR__ = async () => [
      { rgba: new Uint8Array([128, 128, 128, 255]), width: 1, height: 1, timestamp: 1 },
    ];
  });
  await page.locator('#analyze-btn').click();
  await expect(page.locator('#report').getByText('视频帧 1.0s 命中隐形水印信号。')).toBeVisible();
  await expect(page.locator('#status')).toContainText('分析完成。');
});

test('cancels an active multi-file batch mid-run and preserves completed partial results', async ({
  page,
}) => {
  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        export default async function init() {}
        export function initPanicHook() {}
        export async function analyzeMedia(bytes, name) {
          if (name === 'second-slow.png') {
            await new Promise((resolve) => setTimeout(resolve, 10000));
          }
          return { ...${JSON.stringify(mockReport)}, file_name: name };
        }
      `,
    });
  });

  await page.goto('/');
  await expect(page.locator('#status')).toContainText('就绪');

  await page.setInputFiles('#file-input', [
    { name: 'first-fast.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) },
    { name: 'second-slow.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71, 1]) },
  ]);

  await page.locator('#analyze-btn').click();
  await expect(page.locator('#status')).toContainText('(2/2)');
  await expect(page.locator('#cancel-btn')).toBeVisible();

  await page.locator('#cancel-btn').click();

  await expect(page.locator('#report-skeleton')).toHaveClass(/hidden/);
  await expect(page.locator('#status')).toContainText('检测已取消。');
  await expect(page.locator('#report')).toBeVisible();
  await expect(page.locator('#report')).toContainText('first-fast.png');
  await expect(page.locator('#file-meta .file-chip')).toHaveCount(2);
  await expect(page.locator('#analyze-btn')).toBeEnabled();
});

test('defers video file.arrayBuffer() reads until FFmpeg fallback across native scan, retry, and fallback', async ({
  page,
}) => {
  test.setTimeout(90000);
  const realMp4Buffer = fs.readFileSync(REAL_MP4_FIXTURE);
  let serveLocalFfmpeg = false;
  let ffmpegRequests = 0;

  await page.route(/https:\/\/(unpkg\.com|cdn\.jsdelivr\.net)\/.*@ffmpeg/, async (route) => {
    ffmpegRequests += 1;
    const url = route.request().url();
    if (serveLocalFfmpeg && url.endsWith('/ffmpeg-core.js')) {
      await route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/javascript',
        body: fs.readFileSync(path.join(FFMPEG_CORE_ESM_DIR, 'ffmpeg-core.js')),
      });
      return;
    }
    if (serveLocalFfmpeg && url.endsWith('/ffmpeg-core.wasm')) {
      await route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/wasm',
        body: fs.readFileSync(path.join(FFMPEG_CORE_ESM_DIR, 'ffmpeg-core.wasm')),
      });
      return;
    }
    await route.abort('failed');
  });

  await page.addInitScript(() => {
    window.__AICHECK_LOADER_CONFIG__ = {
      wasmRetryDelayMs: 20,
      ffmpegTimeoutMs: 5000,
    };
    window.__fileArrayBufferCalls = 0;
    const origArrayBuffer = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function (...args) {
      window.__fileArrayBufferCalls += 1;
      return origArrayBuffer.apply(this, args);
    };

    window.__failNativeCanvas = false;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      if (window.__failNativeCanvas && args[0] === '2d') {
        return null;
      }
      return origGetContext.apply(this, args);
    };
  });

  await page.goto('/');
  await expect(page.locator('#status')).toContainText('就绪');

  await page.setInputFiles('#file-input', {
    name: 'clean-video.mp4',
    mimeType: 'video/mp4',
    buffer: realMp4Buffer,
  });

  // 1. Initial native video scan: exactly one arrayBuffer() read (for WASM metadata only).
  await page.locator('#analyze-btn').click();
  await expect(
    page.locator('#report').getByText('视频帧 1.0s 命中隐形水印信号。').first(),
  ).toBeVisible({
    timeout: 15000,
  });
  await expect(page.locator('#status')).toContainText('分析完成。');
  expect(ffmpegRequests).toBe(0);
  expect(await page.evaluate(() => window.__fileArrayBufferCalls)).toBe(1);

  // 2. Failed initial frame extraction + native retry:
  //    - Failed FFmpeg load does not allocate arrayBuffer() (initial scan still reads once).
  //    - Native retry reads arrayBuffer() zero times.
  await page.evaluate(() => {
    window.__fileArrayBufferCalls = 0;
    window.__failNativeCanvas = true;
  });
  await page.locator('#analyze-btn').click();
  const retryBtn = page.locator('#status button');
  await expect(retryBtn).toBeVisible({ timeout: 15000 });
  expect(ffmpegRequests).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__fileArrayBufferCalls)).toBe(1);

  await page.evaluate(() => {
    window.__fileArrayBufferCalls = 0;
    window.__failNativeCanvas = false;
  });
  await retryBtn.click();
  await expect(
    page.locator('#report').getByText('视频帧 1.0s 命中隐形水印信号。').first(),
  ).toBeVisible({
    timeout: 15000,
  });
  await expect(page.locator('#status')).toContainText('分析完成。');
  expect(await page.evaluate(() => window.__fileArrayBufferCalls)).toBe(0);

  // 3. FFmpeg fallback: lazily calls file.arrayBuffer() once after getFfmpeg() resolves
  //    (total 2 calls on full scan: 1 for WASM metadata + 1 for FFmpeg writeFile).
  serveLocalFfmpeg = true;
  ffmpegRequests = 0;
  await page.evaluate(() => {
    window.__fileArrayBufferCalls = 0;
    window.__failNativeCanvas = true;
  });
  await page.locator('#analyze-btn').click();
  await expect(
    page.locator('#report').getByText('视频帧 1.0s 命中隐形水印信号。').first(),
  ).toBeVisible({
    timeout: 45000,
  });
  await expect(page.locator('#status')).toContainText('分析完成。');
  expect(ffmpegRequests).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__fileArrayBufferCalls)).toBe(2);
});
