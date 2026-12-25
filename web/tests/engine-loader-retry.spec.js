import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_SAMPLE = path.join(__dirname, '../public/samples/verified-ai-credentials.jpg');

const MOCK_IMAGE_REPORT = {
  ai_generated: true,
  overall_confidence: 'high',
  file_name: 'sample.png',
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
  file_name: 'clean-video.mp4',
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

const MOCK_C2PA_REPORT = {
  state: 'valid',
  validation_status: [],
  manifest: {
    title: 'sample.jpg',
    format: 'image/jpeg',
    claim_generator: 'Adobe Firefly',
    digital_source_type: 'trainedAlgorithmicMedia',
    assertions: ['c2pa.actions'],
  },
  raw_json: JSON.stringify({ active_manifest: 'm1', manifests: { m1: { title: 'sample.jpg' } } }),
};

const MOCK_EXIF_REPORT = {
  tool: 'exif-xmp-reader',
  parser_version: '0.2.0',
  mime_type: 'image/jpeg',
  media_type: 'image',
  supported: true,
  summary: ['EXIF/XMP metadata found'],
  warnings: [],
  signals: [],
  fields: [{ group: 'EXIF', key: 'Software', value: 'Adobe Firefly', ai_related: true }],
  blobs: [],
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
    export async function verifyC2pa() {
      return ${JSON.stringify(MOCK_C2PA_REPORT)};
    }
    export async function inspectExifXmp() {
      return ${JSON.stringify(MOCK_EXIF_REPORT)};
    }
  `;
}

test('homepage recovers from blocked /pkg/aicheck.js via inline Retry without reload', async ({
  page,
}) => {
  let blockEngine = true;
  let requestCount = 0;

  await page.addInitScript(() => {
    window.__AICHECK_LOADER_CONFIG__ = { wasmRetryDelayMs: 20 };
  });

  await page.route(/\/pkg\/aicheck\.js(?:\?.*)?$/, async (route) => {
    requestCount += 1;
    if (blockEngine) {
      await route.abort('failed');
      return;
    }
    await route.fulfill({
      contentType: 'application/javascript',
      body: mockWasmModuleBody(),
    });
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', {
    name: 'sample.png',
    mimeType: 'image/png',
    buffer: Buffer.from([137, 80, 78, 71]),
  });

  const analyzeBtn = page.locator('#analyze-btn');
  await expect(analyzeBtn).toBeEnabled();
  await analyzeBtn.click();

  const status = page.locator('#status');
  await expect(status).toHaveClass(/error/);
  await expect(status).toContainText('Could not load the local detection engine.');
  await expect(status).not.toContainText('Failed to fetch');
  await expect(status).not.toContainText('TypeError');

  // Automatic retry should have attempted at least 2 requests before surfacing error.
  expect(requestCount).toBeGreaterThanOrEqual(2);

  const retryBtn = status.getByRole('button', { name: 'Retry' });
  await expect(retryBtn).toBeVisible();

  // Unblock and click Retry without reloading or re-selecting the file.
  blockEngine = false;
  await retryBtn.click();

  await expect(page.locator('#report')).toBeVisible();
  await expect(page.locator('#report .signal-source')).toContainText('OpenAI');
  await expect(status).not.toHaveClass(/error/);
  await expect(status).toContainText('Analysis complete.');
});

test('homepage recovers from blocked /pkg/aicheck_bg.wasm via inline Retry without reload', async ({
  page,
}) => {
  test.setTimeout(90000);
  let blockWasm = true;
  let wasmRequests = 0;

  await page.addInitScript(() => {
    window.__AICHECK_LOADER_CONFIG__ = { wasmRetryDelayMs: 20 };
  });

  await page.route('**/pkg/aicheck_bg.wasm', async (route) => {
    wasmRequests += 1;
    if (blockWasm) {
      await route.abort('failed');
      return;
    }
    await route.continue();
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', REAL_SAMPLE);
  const analyzeBtn = page.locator('#analyze-btn');
  await expect(analyzeBtn).toBeEnabled();
  await analyzeBtn.click();

  const status = page.locator('#status');
  await expect(status).toHaveClass(/error/, { timeout: 20000 });
  await expect(status).toContainText('Could not load the local detection engine.');
  expect(wasmRequests).toBeGreaterThanOrEqual(2);

  const retryBtn = status.getByRole('button', { name: 'Retry' });
  await expect(retryBtn).toBeVisible();

  blockWasm = false;
  await retryBtn.click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 60000 });
  await expect(status).not.toHaveClass(/error/);
});

for (const routePath of ['/tools/c2pa-validator/', '/tools/exif-xmp-reader/']) {
  test(`tool page ${routePath} shows error styling and recovers on Retry without reload`, async ({
    page,
  }) => {
    let blockEngine = true;
    let requestCount = 0;

    await page.addInitScript(() => {
      window.__AICHECK_LOADER_CONFIG__ = { wasmRetryDelayMs: 20 };
    });

    await page.route(/\/pkg\/aicheck\.js(?:\?.*)?$/, async (route) => {
      requestCount += 1;
      if (blockEngine) {
        await route.abort('failed');
        return;
      }
      await route.fulfill({
        contentType: 'application/javascript',
        body: mockWasmModuleBody(),
      });
    });

    await page.goto(routePath);
    await expect(page.locator('#tool-status')).not.toHaveText('');
    await page.locator('#tool-file-input').setInputFiles({
      name: 'sample.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    });

    const status = page.locator('#tool-status');
    await expect(status).toHaveClass(/error/);
    await expect(status).toContainText('本地解析引擎加载失败');
    await expect(status).not.toContainText('Failed to fetch');
    await expect(status).not.toContainText('TypeError');
    expect(requestCount).toBeGreaterThanOrEqual(2);

    const retryBtn = status.getByRole('button', { name: '重试' });
    await expect(retryBtn).toBeVisible();

    blockEngine = false;
    await retryBtn.click();

    await expect(page.locator('#tool-output')).toBeVisible();
    await expect(status).not.toHaveClass(/error/);
    await expect(status).toContainText('完成');
  });
}

test('video frame extraction fails over from unpkg.com to cdn.jsdelivr.net and recovers on retry after total outage', async ({
  page,
}) => {
  const requestedUrls = [];
  let blockUnpkg = true;
  let blockJsdelivr = true;

  await page.addInitScript(() => {
    window.__AICHECK_LOADER_CONFIG__ = {
      wasmRetryDelayMs: 20,
      ffmpegTimeoutMs: 2000,
    };
  });

  await page.route('**/pkg/aicheck.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: mockWasmModuleBody(),
    });
  });

  await page.route('https://unpkg.com/@ffmpeg/core@0.12.10/**', async (route) => {
    requestedUrls.push(route.request().url());
    if (blockUnpkg) {
      await route.abort('failed');
      return;
    }
    await route.abort('failed');
  });

  await page.route('https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/**', async (route) => {
    requestedUrls.push(route.request().url());
    if (blockJsdelivr) {
      await route.abort('failed');
      return;
    }
    await route.abort('failed');
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).not.toHaveText('');
  await page.setInputFiles('#file-input', {
    name: 'clean-video.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('fake-video'),
  });

  const analyzeBtn = page.locator('#analyze-btn');
  await expect(analyzeBtn).toBeEnabled();
  await analyzeBtn.click();

  // Container metadata report must remain visible even when all FFmpeg CDN mirrors fail.
  await expect(page.locator('#report')).toBeVisible();
  await expect(page.locator('#report')).toContainText(
    'Video frame watermark extraction could not be completed.',
  );
  await expect(page.locator('#report')).not.toContainText('Failed to fetch');

  // Verify primary mirror (unpkg.com) was tried first and backup mirror (cdn.jsdelivr.net) was tried next.
  expect(
    requestedUrls.some((url) => url.startsWith('https://unpkg.com/@ffmpeg/core@0.12.10/')),
  ).toBe(true);
  expect(
    requestedUrls.some((url) =>
      url.startsWith('https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/'),
    ),
  ).toBe(true);

  const status = page.locator('#status');
  await expect(status).toHaveClass(/error/);
  const retryFramesBtn = status.getByRole('button', { name: 'Retry frame extraction' });
  await expect(retryFramesBtn).toBeVisible();

  // Simulate restored frame extraction on second attempt without page reload.
  await page.evaluate(() => {
    window.__AICHECK_TEST_FRAME_EXTRACTOR__ = async () => [
      { rgba: new Uint8Array([128, 128, 128, 255]), width: 1, height: 1, timestamp: 1 },
    ];
  });

  await retryFramesBtn.click();

  await expect(page.locator('#report .signal-source')).toContainText('WATERMARK');
  await expect(status).not.toHaveClass(/error/);
  await expect(status).toContainText('Analysis complete.');
});
