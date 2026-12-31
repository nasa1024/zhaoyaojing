import { test, expect } from '@playwright/test';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6p0AAAAASUVORK5CYII=',
  'base64',
);

const MOCK_IMAGE_REPORT = {
  ai_generated: true,
  overall_confidence: 'high',
  file_name: 'remote-sample.png',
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

const MOCK_VIDEO_REPORT = {
  ai_generated: true,
  overall_confidence: 'medium',
  file_name: 'remote-clip.mp4',
  mime_type: 'video/mp4',
  media_type: 'video',
  mode: 'browser-video-alpha',
  signals: [
    {
      source: 'MP4',
      confidence: 'medium',
      tool: 'kling',
      description: 'MP4 SEI marker matched known AI video tool.',
      details: [{ key: 'SEI marker', value: 'kling-ai' }],
    },
  ],
  limitations: [],
};

function mockDetectorWasmBody() {
  return `
    export default async function init() {}
    export function initPanicHook() {}
    export async function analyzeImage(bytes, name) {
      return { ...${JSON.stringify(MOCK_IMAGE_REPORT)}, file_name: name };
    }
    export async function analyzeMedia(bytes, name) {
      if (name && name.endsWith('.mp4')) {
        return { ...${JSON.stringify(MOCK_VIDEO_REPORT)}, file_name: name };
      }
      return { ...${JSON.stringify(MOCK_IMAGE_REPORT)}, file_name: name };
    }
    export async function inspectExifXmp() {
      return {
        tool: 'exif-xmp-reader',
        supported: true,
        mime_type: 'image/png',
        media_type: 'image',
        summary: ['PNG metadata inspected'],
        fields: [{ key: 'Software', value: 'OpenAI', source: 'PNG tEXt' }],
        signals: [],
        warnings: [],
        blobs: [],
      };
    }
    export async function inspectPngMetadata() {
      return {
        tool: 'png-parameter-extractor',
        supported: true,
        mime_type: 'image/png',
        media_type: 'image',
        summary: ['PNG chunks inspected'],
        fields: [{ key: 'parameters', value: 'Steps: 20', source: 'PNG tEXt' }],
        signals: [],
        warnings: [],
        blobs: [],
      };
    }
  `;
}

async function installObjectUrlSpy(page) {
  await page.addInitScript(() => {
    const origCreate = URL.createObjectURL.bind(URL);
    const origRevoke = URL.revokeObjectURL.bind(URL);
    window.__OBJ_URL_SPY__ = { created: [], revoked: [], active: [] };
    URL.createObjectURL = (obj) => {
      const url = origCreate(obj);
      window.__OBJ_URL_SPY__.created.push(url);
      window.__OBJ_URL_SPY__.active.push(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      window.__OBJ_URL_SPY__.revoked.push(url);
      const idx = window.__OBJ_URL_SPY__.active.indexOf(url);
      if (idx >= 0) window.__OBJ_URL_SPY__.active.splice(idx, 1);
      return origRevoke(url);
    };
  });
}

test.describe('Client-side URL fetch and object-URL media previews', () => {
  test.beforeEach(async ({ page }) => {
    await installObjectUrlSpy(page);
    await page.route('**/pkg/aicheck.js', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: mockDetectorWasmBody(),
      });
    });
  });

  test('main detector submits CORS-enabled https:// URL, renders thumbnails, and analyzes locally', async ({
    page,
  }) => {
    const remoteUrl = 'https://media.example.test/assets/firefly-test.png';
    await page.route(remoteUrl, async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'image/png',
          'access-control-allow-origin': '*',
        },
        body: TINY_PNG,
      });
    });

    await page.goto('/en/');
    await page.fill('#url-input', remoteUrl);
    await page.click('#url-load-btn');

    // Queue chip renders filename + blob <img> thumbnail
    const chipImg = page.locator('#file-meta .file-chip img.media-thumb--chip');
    await expect(chipImg).toBeVisible();
    await expect(chipImg).toHaveAttribute('src', /^blob:/);
    await expect(page.locator('#file-meta .file-chip-name')).toHaveText('firefly-test.png');

    // Single report renders preview beside verdict
    const reportImg = page.locator('#report .report-preview img.report-preview-media');
    await expect(reportImg).toBeVisible();
    await expect(reportImg).toHaveAttribute('src', /^blob:/);
    await expect(page.locator('#report .case-file-name')).toHaveText('firefly-test.png');
  });

  test('main detector handles global paste of https:// URL outside editable inputs', async ({
    page,
  }) => {
    const remoteUrl = 'https://media.example.test/pasted-shot.png';
    await page.route(remoteUrl, async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'image/png',
          'access-control-allow-origin': '*',
        },
        body: TINY_PNG,
      });
    });

    await page.goto('/en/');
    await expect(page.locator('#status')).not.toHaveAttribute('data-i18n');
    await page.evaluate((url) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', url);
      const evt = new ClipboardEvent('paste', {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(evt);
    }, remoteUrl);

    await expect(page.locator('#report .case-file-name')).toHaveText('pasted-shot.png');
    await expect(page.locator('#report .report-preview img.report-preview-media')).toBeVisible();
  });

  test('main detector shows localized CORS notice with fallback link and recovers cleanly', async ({
    page,
  }) => {
    const blockedUrl = 'https://blocked.example.test/private-img.jpg';
    await page.route(blockedUrl, async (route) => {
      await route.abort('failed');
    });

    await page.goto('/en/');
    await page.fill('#url-input', blockedUrl);
    await page.click('#url-load-btn');

    const status = page.locator('#status');
    await expect(status).toHaveClass(/error/);
    await expect(status).toContainText('blocks direct browser access');
    const link = status.locator('a.status-link');
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', blockedUrl);
    await expect(link).toHaveAttribute('target', '_blank');

    // Controls are NOT stuck in loading state
    await expect(page.locator('#url-load-btn')).toBeEnabled();
    await expect(page.locator('#url-load-btn')).toHaveText('Load URL');
    await expect(page.locator('#url-input')).toBeEnabled();

    // Non-HTTPS scheme is rejected cleanly
    await page.fill('#url-input', 'http://insecure.example.test/photo.jpg');
    await page.click('#url-load-btn');
    await expect(status).toContainText('Only https:// URLs are supported');
  });

  test('batch thumbnails render for image and video and object URLs are revoked on queue edit and replacement', async ({
    page,
  }) => {
    await page.goto('/en/');

    await page.setInputFiles('#file-input', [
      { name: 'batch-img.png', mimeType: 'image/png', buffer: TINY_PNG },
      {
        name: 'batch-vid.mp4',
        mimeType: 'video/mp4',
        buffer: Buffer.from([0, 0, 0, 24, 102, 116, 121, 112]),
      },
    ]);

    // Queue chips show both image and video thumbnails
    await expect(page.locator('#file-meta .file-chip img.media-thumb--chip')).toHaveCount(1);
    const chipVideo = page.locator('#file-meta .file-chip video.media-thumb--chip');
    await expect(chipVideo).toHaveCount(1);
    await expect(chipVideo).toHaveAttribute('preload', 'metadata');

    // Run batch analysis
    await page.click('#analyze-btn');
    await expect(page.locator('#report .batch-item')).toHaveCount(2);

    // Batch <details> headers show thumbnails
    await expect(page.locator('#report .batch-item-header img.media-thumb--batch')).toHaveCount(1);
    await expect(page.locator('#report .batch-item-header video.media-thumb--batch')).toHaveCount(
      1,
    );

    // Expanded item shows report preview
    await expect(
      page.locator('#report .batch-item[open] .report-preview img.report-preview-media'),
    ).toHaveCount(1);

    // Remove one chip -> revokes its queue object URL
    const beforeRemove = await page.evaluate(() => window.__OBJ_URL_SPY__.revoked.length);
    await page.locator('#file-meta .file-chip-remove').first().click();
    const afterRemove = await page.evaluate(() => window.__OBJ_URL_SPY__.revoked.length);
    expect(afterRemove).toBeGreaterThan(beforeRemove);

    // Re-add and clear queue -> revokes all queue URLs
    await page.setInputFiles('#file-input', [
      { name: 'extra.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);
    await page.locator('#file-meta .queue-clear-btn').click();
    await expect(page.locator('#file-meta')).toHaveClass(/hidden/);

    // Start a new single run -> revokes previous batch report URLs
    const beforeNewBatch = await page.evaluate(() => window.__OBJ_URL_SPY__.revoked.length);
    await page.setInputFiles('#file-input', [
      { name: 'fresh.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);
    await page.click('#analyze-btn');
    await expect(page.locator('#report .batch-item')).toHaveCount(0);
    await expect(page.locator('#report .case-file-name')).toHaveText('fresh.png');
    const afterNewBatch = await page.evaluate(() => window.__OBJ_URL_SPY__.revoked.length);
    expect(afterNewBatch).toBeGreaterThanOrEqual(beforeNewBatch + 2);

    // Reopen local history item -> zero blob URLs in localStorage, zero broken preview images
    const historyRaw = await page.evaluate(() => localStorage.getItem('aicheck_history') || '');
    expect(historyRaw).not.toContain('blob:');
    await page.locator('#history-list .history-item').first().click();
    await expect(page.locator('#report .report-preview')).toHaveCount(0);
    await expect(page.locator('#report img, #report video')).toHaveCount(0);
  });

  test('dedicated tool page supports URL fetch, paste, preview card, CORS notice, and revocation', async ({
    page,
  }) => {
    const remotePng = 'https://media.example.test/tool-sample.png';
    const remotePng2 = 'https://media.example.test/tool-sample-2.png';
    const blockedUrl = 'https://blocked.example.test/tool-blocked.png';

    await page.route(remotePng, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' },
        body: TINY_PNG,
      });
    });
    await page.route(remotePng2, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' },
        body: TINY_PNG,
      });
    });
    await page.route(blockedUrl, async (route) => {
      await route.abort('failed');
    });

    await page.goto('/en/tools/exif-xmp-reader/');
    await page.fill('#tool-url-input', remotePng);
    await page.click('#tool-url-btn');

    const previewCard = page.locator('#tool-output .tool-preview-card');
    await expect(previewCard).toBeVisible();
    const previewImg = previewCard.locator('img.media-thumb--tool');
    await expect(previewImg).toHaveAttribute('src', /^blob:/);
    const firstBlobUrl = await previewImg.getAttribute('src');

    // Paste second URL -> replaces preview and revokes first blob URL
    await page.evaluate((url) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', url);
      const evt = new ClipboardEvent('paste', {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(evt);
    }, remotePng2);

    await expect(previewCard.locator('.tool-preview-name')).toHaveText('tool-sample-2.png');
    const spyAfterSwitch = await page.evaluate(() => window.__OBJ_URL_SPY__);
    expect(spyAfterSwitch.revoked).toContain(firstBlobUrl);

    // CORS blocked URL shows localized notice + fallback link
    await page.fill('#tool-url-input', blockedUrl);
    await page.click('#tool-url-btn');
    const toolStatus = page.locator('#tool-status');
    await expect(toolStatus).toHaveClass(/error/);
    await expect(toolStatus.locator('a.status-link')).toHaveAttribute('href', blockedUrl);
    await expect(page.locator('#tool-url-btn')).toBeEnabled();
  });

  test('homepage cancel button aborts pending URL fetch, restores idle controls, and announces cancellation', async ({
    page,
  }) => {
    const stalledUrl = 'https://slow.example.test/stalled-image.png';
    let releaseRoute;
    const routeStarted = new Promise((resolve) => {
      page.route(stalledUrl, async (route) => {
        resolve();
        await new Promise((done) => {
          releaseRoute = done;
        });
        await route.abort('aborted').catch(() => {});
      });
    });

    await page.goto('/en/');
    await page.fill('#url-input', stalledUrl);
    await page.click('#url-load-btn');
    await routeStarted;

    // Cancel button is visible and enabled while URL fetch is in progress
    const cancelBtn = page.locator('#cancel-btn');
    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn).toBeEnabled();
    await expect(page.locator('#url-load-btn')).toBeDisabled();
    await expect(page.locator('#url-input')).toBeDisabled();

    await cancelBtn.click();

    // Controls return to idle and cancellation is announced
    await expect(cancelBtn).toBeHidden();
    await expect(page.locator('#url-load-btn')).toBeEnabled();
    await expect(page.locator('#url-load-btn')).toHaveText('Load URL');
    await expect(page.locator('#url-input')).toBeEnabled();
    await expect(page.locator('#status')).toContainText('URL fetch cancelled');
    await expect(page.locator('#file-meta .file-chip')).toHaveCount(0);

    releaseRoute?.();
  });

  test('tool inspector cancel button aborts pending URL fetch, restores idle controls, and announces cancellation', async ({
    page,
  }) => {
    const stalledUrl = 'https://slow.example.test/stalled-tool.png';
    let releaseRoute;
    const routeStarted = new Promise((resolve) => {
      page.route(stalledUrl, async (route) => {
        resolve();
        await new Promise((done) => {
          releaseRoute = done;
        });
        await route.abort('aborted').catch(() => {});
      });
    });

    await page.goto('/en/tools/exif-xmp-reader/');
    await expect(page.locator('#tool-url-cancel-btn')).toBeHidden();

    await page.fill('#tool-url-input', stalledUrl);
    await page.click('#tool-url-btn');
    await routeStarted;

    const toolCancelBtn = page.locator('#tool-url-cancel-btn');
    await expect(toolCancelBtn).toBeVisible();
    await expect(toolCancelBtn).toBeEnabled();
    await expect(page.locator('#tool-url-btn')).toBeDisabled();
    await expect(page.locator('#tool-url-input')).toBeDisabled();

    await toolCancelBtn.click();

    await expect(toolCancelBtn).toBeHidden();
    await expect(page.locator('#tool-url-btn')).toBeEnabled();
    await expect(page.locator('#tool-url-btn')).toHaveText('Load URL');
    await expect(page.locator('#tool-url-input')).toBeEnabled();
    await expect(page.locator('#tool-status')).toContainText('URL fetch cancelled');
    await expect(page.locator('#tool-output')).toHaveClass(/hidden/);

    releaseRoute?.();
  });

  test('dropping a local file on homepage aborts pending URL fetch and renders only local file result', async ({
    page,
  }) => {
    const stalledUrl = 'https://slow.example.test/stale-remote.png';
    let releaseRoute;
    const routeStarted = new Promise((resolve) => {
      page.route(stalledUrl, async (route) => {
        resolve();
        await new Promise((done) => {
          releaseRoute = done;
        });
        await route
          .fulfill({
            status: 200,
            headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' },
            body: TINY_PNG,
          })
          .catch(() => {});
      });
    });

    await page.goto('/en/');
    await page.fill('#url-input', stalledUrl);
    await page.click('#url-load-btn');
    await routeStarted;

    await expect(page.locator('#cancel-btn')).toBeVisible();

    // Drop a local file while URL fetch is still pending
    await page.evaluate((pngBase64) => {
      const bin = atob(pngBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], 'local-drop.png', { type: 'image/png' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const dropEvent = new DragEvent('drop', {
        dataTransfer: dt,
        bubbles: true,
        cancelable: true,
      });
      document.querySelector('#upload-zone').dispatchEvent(dropEvent);
    }, TINY_PNG.toString('base64'));

    await expect(page.locator('#report .case-file-name')).toHaveText('local-drop.png');
    await expect(page.locator('#file-meta .file-chip-name')).toHaveText('local-drop.png');

    // Release the stale remote response and ensure it never overwrites the local result
    releaseRoute?.();
    await page.waitForTimeout(150);
    await expect(page.locator('#report .case-file-name')).toHaveText('local-drop.png');
    await expect(page.locator('#file-meta .file-chip')).toHaveCount(1);
  });

  test('clicking a sample on tool page aborts pending URL fetch and renders only sample result', async ({
    page,
  }) => {
    const stalledUrl = 'https://slow.example.test/stale-tool-remote.png';
    let releaseRoute;
    const routeStarted = new Promise((resolve) => {
      page.route(stalledUrl, async (route) => {
        resolve();
        await new Promise((done) => {
          releaseRoute = done;
        });
        await route
          .fulfill({
            status: 200,
            headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' },
            body: TINY_PNG,
          })
          .catch(() => {});
      });
    });

    await page.goto('/en/tools/exif-xmp-reader/');
    await page.fill('#tool-url-input', stalledUrl);
    await page.click('#tool-url-btn');
    await routeStarted;

    await expect(page.locator('#tool-url-cancel-btn')).toBeVisible();

    const sampleBtn = page.locator('#tool-inspector [data-sample-url]').first();
    const expectedSampleName = await sampleBtn.getAttribute('data-sample-name');
    await sampleBtn.click();

    await expect(page.locator('#tool-url-cancel-btn')).toBeHidden();
    await expect(page.locator('#tool-output .tool-preview-name')).toHaveText(expectedSampleName);

    // Release the stale remote response and verify the sample result stays intact
    releaseRoute?.();
    await page.waitForTimeout(150);
    await expect(page.locator('#tool-output .tool-preview-name')).toHaveText(expectedSampleName);
  });
});
