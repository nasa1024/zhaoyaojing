import { test, expect } from '@playwright/test';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERIFIED_IMAGE = path.join(__dirname, '../public/samples/verified-ai-credentials.jpg');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter: None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw);

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function buildSyntheticVisibleWatermarkPng() {
  const w = 800;
  const h = 600;
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 80;
    rgba[i + 1] = 80;
    rgba[i + 2] = 80;
    rgba[i + 3] = 255;
  }
  for (let y = 565; y < 590; y++) {
    for (let x = 692; x + 5 < 790; x += 7) {
      for (let dx = 0; dx < 4; dx++) {
        const idx = (y * w + x + dx) * 4;
        rgba[idx] = 230;
        rgba[idx + 1] = 230;
        rgba[idx + 2] = 230;
        rgba[idx + 3] = 255;
      }
    }
  }
  return encodePngRgba(w, h, rgba);
}

function buildSyntheticInvisibleWatermarkPng() {
  const w = 128;
  const h = 128;
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const blockVal = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 0 ? 180 : 80;
      const r = Math.min(255, blockVal + ((x + y) % 2 === 0 ? 18 : 0));
      const g = Math.min(255, blockVal + ((x ^ y) % 3 === 0 ? 4 : 0));
      const b = blockVal;
      const idx = (y * w + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }
  return encodePngRgba(w, h, rgba);
}

test('metadata-stripped PNG with synthetic visible corner watermark triggers real WASM analyzeImageRgba and renders heuristic State B card', async ({
  page,
}) => {
  test.setTimeout(90000);

  await page.addInitScript(() => {
    window.__imageWatermarkCalls = [];
    const ch = new BroadcastChannel('aicheck-image-wm-real-test');
    ch.addEventListener('message', (event) => {
      if (event.data?.type === 'call') {
        window.__imageWatermarkCalls.push(event.data.call);
      }
    });
  });

  await page.route('**/pkg/aicheck.js', async (route) => {
    const response = await route.fetch();
    const originalBody = await response.text();
    const wrappedBody =
      originalBody.replace(
        'export function analyzeImageRgba(',
        'function __implAnalyzeImageRgba(',
      ) +
      `
      const __imgWmCh = new BroadcastChannel('aicheck-image-wm-real-test');
      export function analyzeImageRgba(rgba, width, height) {
        const result = __implAnalyzeImageRgba(rgba, width, height);
        __imgWmCh.postMessage({
          type: 'call',
          call: {
            isUint8Array: rgba instanceof Uint8Array,
            byteLength: rgba?.length ?? -1,
            width,
            height,
            mode: result?.mode,
            evidence_level: result?.evidence_level,
            signalCount: (result?.signals || []).length,
          },
        });
        return result;
      }
      `;
    await route.fulfill({
      status: response.status(),
      headers: response.headers(),
      contentType: 'application/javascript',
      body: wrappedBody,
    });
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).toContainText('Ready');

  const pngBuffer = buildSyntheticVisibleWatermarkPng();
  await page.setInputFiles('#file-input', {
    name: 'screenshot-clean.png',
    mimeType: 'image/png',
    buffer: pngBuffer,
  });

  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#status')).toContainText('Analysis complete.');
  // Renders heuristic State B copy, never State A / verified
  await expect(page.locator('.evidence-summary .sig.sig-weak').first()).toBeVisible();
  await expect(page.locator('.evidence-summary .sig.sig-verified')).toHaveCount(0);
  await expect(page.locator('#report')).toContainText('Heuristic clues only');
  await expect(page.locator('#report .signal-source').first()).toContainText('WATERMARK');
  await expect(page.locator('#report')).toContainText(
    'Possible visible AI watermark in an image corner (bottom-right).',
  );
  await expect(page.locator('#report')).not.toContainText('video frame');

  await expect
    .poll(async () => page.evaluate(() => (window.__imageWatermarkCalls || []).length))
    .toBe(1);

  const calls = await page.evaluate(() => window.__imageWatermarkCalls || []);
  expect(calls[0]).toMatchObject({
    isUint8Array: true,
    width: 800,
    height: 600,
    byteLength: 800 * 600 * 4,
    mode: 'browser-image-watermark',
    evidence_level: 'heuristic',
  });
  expect(calls[0].signalCount).toBeGreaterThanOrEqual(1);
});

test('metadata-stripped PNG with synthetic invisible watermark triggers real WASM analyzeImageRgba and renders heuristic State B card', async ({
  page,
}) => {
  test.setTimeout(90000);

  await page.goto('/en/');
  await expect(page.locator('#status')).toContainText('Ready');

  const pngBuffer = buildSyntheticInvisibleWatermarkPng();
  await page.setInputFiles('#file-input', {
    name: 'recompressed-share.png',
    mimeType: 'image/png',
    buffer: pngBuffer,
  });

  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#status')).toContainText('Analysis complete.');
  await expect(page.locator('.evidence-summary .sig.sig-weak').first()).toBeVisible();
  await expect(page.locator('#report .signal-source').first()).toContainText('WATERMARK');
  await expect(page.locator('#report')).toContainText('Possible invisible watermark signal.');
});

test('image with intact metadata skips canvas decoding and does not call analyzeImageRgba', async ({
  page,
}) => {
  test.setTimeout(90000);

  await page.addInitScript(() => {
    window.__imageWatermarkCalls = 0;
    window.__imageDecodeCalls = 0;
    const origCreateImageBitmap = window.createImageBitmap?.bind(window);
    if (origCreateImageBitmap) {
      window.createImageBitmap = (...args) => {
        window.__imageDecodeCalls += 1;
        return origCreateImageBitmap(...args);
      };
    }
    const ch = new BroadcastChannel('aicheck-image-wm-skip-test');
    ch.addEventListener('message', (event) => {
      if (event.data?.type === 'call') {
        window.__imageWatermarkCalls += 1;
      }
    });
  });

  await page.route('**/pkg/aicheck.js', async (route) => {
    const response = await route.fetch();
    const originalBody = await response.text();
    const wrappedBody =
      originalBody.replace(
        'export function analyzeImageRgba(',
        'function __implAnalyzeImageRgba(',
      ) +
      `
      const __skipCh = new BroadcastChannel('aicheck-image-wm-skip-test');
      export function analyzeImageRgba(rgba, width, height) {
        __skipCh.postMessage({ type: 'call' });
        return __implAnalyzeImageRgba(rgba, width, height);
      }
      `;
    await route.fulfill({
      status: response.status(),
      headers: response.headers(),
      contentType: 'application/javascript',
      body: wrappedBody,
    });
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).toContainText('Ready');

  await page.setInputFiles('#file-input', VERIFIED_IMAGE);
  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#status')).toContainText('Analysis complete.');
  await expect(page.locator('.evidence-summary .sig.sig-verified').first()).toBeVisible();

  const stats = await page.evaluate(() => ({
    wmCalls: window.__imageWatermarkCalls,
    decodeCalls: window.__imageDecodeCalls,
  }));
  expect(stats.wmCalls).toBe(0);
  expect(stats.decodeCalls).toBe(0);
});

test('canceling during image pixel decoding aborts cleanly without stale UI updates or leaked object URLs', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__createdUrls = new Set();
    window.__revokedUrls = new Set();
    const origCreate = URL.createObjectURL.bind(URL);
    const origRevoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = origCreate(blob);
      window.__createdUrls.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      window.__revokedUrls.add(url);
      return origRevoke(url);
    };

    // Force HTMLImageElement fallback path and stall decoding until abort
    window.createImageBitmap = undefined;
    window.__imageDecodeStarted = false;
    const NativeImage = window.Image;
    window.Image = class StalledImage extends NativeImage {
      set src(val) {
        if (val && val.startsWith('blob:')) {
          window.__imageDecodeStarted = true;
          // Intentionally never fire load/error so user can cancel mid-decode
          return;
        }
        super.src = val;
      }
      get src() {
        return super.src;
      }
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
            ai_generated: false,
            overall_confidence: 'none',
            file_name: name,
            mime_type: 'image/png',
            media_type: 'image',
            mode: 'browser-image-alpha',
            evidence_level: 'none',
            signals: [],
            limitations: [],
          };
        }
        export async function analyzeImageRgba() {
          throw new Error('analyzeImageRgba should not run after cancel');
        }
      `,
    });
  });

  await page.goto('/en/');
  await expect(page.locator('#status')).toContainText('Ready');

  const pngBuffer = buildSyntheticInvisibleWatermarkPng();
  await page.setInputFiles('#file-input', {
    name: 'slow-decode.png',
    mimeType: 'image/png',
    buffer: pngBuffer,
  });

  await page.locator('#analyze-btn').click();
  await expect.poll(async () => page.evaluate(() => window.__imageDecodeStarted)).toBe(true);

  const cancelBtn = page.locator('#cancel-btn');
  await expect(cancelBtn).toBeVisible();
  await cancelBtn.click();

  await expect(page.locator('#status')).toContainText(/cancelled|canceled/i);
  await expect(page.locator('#report')).toBeHidden();
  await expect(page.locator('#empty-state')).toBeVisible();

  // Every object URL created for image decoding was revoked (queue preview URL may still be active until queue cleared)
  await page.locator('#file-meta .file-chip-remove').first().click();
  const leakedUrls = await page.evaluate(() => {
    const leaked = [];
    for (const url of window.__createdUrls) {
      if (!window.__revokedUrls.has(url)) leaked.push(url);
    }
    return leaked;
  });
  expect(leakedUrls).toEqual([]);
});

test('undecodable image falls back to State C metadata report with localized limitation and does not block batch', async ({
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
            ai_generated: false,
            overall_confidence: 'none',
            file_name: name,
            mime_type: 'image/png',
            media_type: 'image',
            mode: 'browser-image-alpha',
            evidence_level: 'none',
            signals: [],
            limitations: [],
          };
        }
        export async function analyzeImageRgba() {
          return {
            ai_generated: true,
            overall_confidence: 'medium',
            file_name: null,
            mime_type: 'image/rgba',
            media_type: 'image',
            mode: 'browser-image-watermark',
            evidence_level: 'heuristic',
            signals: [
              {
                source: 'WATERMARK',
                confidence: 'medium',
                tool: null,
                description: '发现疑似隐形水印信号。',
                details: [],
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

  // Corrupted PNG (valid magic header so analyzeMedia accepts it, invalid body so canvas decode fails)
  const corruptedPng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xde, 0xad, 0xbe, 0xef,
  ]);
  const validPng = buildSyntheticInvisibleWatermarkPng();

  await page.setInputFiles('#file-input', [
    { name: 'corrupted.png', mimeType: 'image/png', buffer: corruptedPng },
    { name: 'valid-second.png', mimeType: 'image/png', buffer: validPng },
  ]);

  await page.locator('#analyze-btn').click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#status')).toContainText('Analysis complete.');
  await expect(page.locator('#report')).toContainText('corrupted.png');
  await expect(page.locator('#report')).toContainText('valid-second.png');

  // Open the corrupted file's report card and verify State C + localized limitation message
  await page.locator('#report').getByText('corrupted.png').first().click();
  await expect(page.locator('#report')).toContainText(
    'Image pixel watermark analysis could not be completed. Metadata results above remain available.',
  );
});
