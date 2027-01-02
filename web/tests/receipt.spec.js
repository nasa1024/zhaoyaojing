import { readdirSync, readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

async function model(page, report) {
  await page.goto('/');
  return await page.evaluate(async (r) => {
    const m = await import('/scripts/receipt.js');
    const mdl = m.buildReceiptModel(r);
    return {
      mdl,
      text: m.receiptToText(mdl),
      json: m.receiptToJSON(mdl),
      cite: m.receiptToCitation(mdl),
    };
  }, report);
}

test('receipt omits raw private data', async ({ page }) => {
  const r = {
    file_name: 'secret.jpg',
    signals: [
      {
        source: 'C2PA',
        confidence: 'high',
        tool: 'imagen',
        description: 'd',
        details: [{ key: 'GPS', value: '1.23,4.56' }],
      },
    ],
    provenance: {
      state: 'trusted',
      manifest: { claim_generator: 'Imagen', digital_source_type: 'trainedAlgorithmicMedia' },
    },
    limitations: [],
  };
  const { text, json } = await model(page, r);
  expect(text).not.toContain('1.23,4.56'); // no GPS
  expect(json).not.toContain('1.23,4.56');
  expect(text).toContain('SIGNAL RECEIPT');
  expect(text).toContain('Local browser only');
});

test('receipt JSON is valid and has conclusion', async ({ page }) => {
  const r = {
    file_name: 'x.jpg',
    signals: [],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
  };
  const { json } = await model(page, r);
  const parsed = JSON.parse(json);
  expect(parsed.processing).toBe('Local browser only');
  expect(parsed.conclusion).toBeTruthy();
});

async function renderPngReceipt(page, report, modelOverride = null) {
  await page.goto('/');
  return await page.evaluate(
    async ({ r, override }) => {
      const m = await import('/scripts/receipt.js');
      const mdl = override ? { ...m.buildReceiptModel(r), ...override } : m.buildReceiptModel(r);
      const calls = [];
      const origFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
        calls.push({
          text: String(text),
          x,
          y,
          font: this.font,
          fillStyle: this.fillStyle,
          width: this.measureText(String(text)).width,
        });
        return origFillText.call(this, text, x, y, maxWidth);
      };
      let blob;
      try {
        blob = await m.receiptToPngBlob(mdl);
      } finally {
        CanvasRenderingContext2D.prototype.fillText = origFillText;
      }
      const bitmap = await createImageBitmap(blob);
      const dims = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return { mdl, calls, dims, size: blob.size, type: blob.type };
    },
    { r: report, override: modelOverride },
  );
}

test('PNG receipt wraps long IPTC URLs, filenames, and CJK strings within 656px and expands height', async ({
  page,
}) => {
  const shortReport = {
    file_name: 'short.jpg',
    signals: [],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
  };
  const longFilename =
    'very_long_unbroken_ai_generated_portrait_filename_20261228_abcdefghijklmnopqrstuvwxyz_0123456789.png';
  const iptcUrl =
    'http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia?version=2026&source=extended_provenance_uri';
  const cjkOrigin =
    '这是一段没有空格的超长中文来源说明文本用于验证画布自动换行不会超出六百五十六像素边界并且能够完整显示所有字符';
  const longReport = {
    file_name: longFilename,
    signals: [{ source: 'C2PA', confidence: 'high', tool: 'imagen', description: 'signed' }],
    attribution: { tool: cjkOrigin },
    provenance: {
      state: 'trusted',
      manifest: {
        claim_generator:
          'Google_Imagen_3_C2PA_Provenance_Generator_Enterprise_Edition/2026.12.28_build_9876543210',
        digital_source_type: iptcUrl,
      },
    },
    limitations: [],
  };

  const shortRes = await renderPngReceipt(page, shortReport);
  const longRes = await renderPngReceipt(page, longReport);

  expect(longRes.type).toBe('image/png');
  expect(longRes.size).toBeGreaterThan(0);
  expect(longRes.dims.width).toBe(720);
  expect(longRes.dims.height).toBeGreaterThan(shortRes.dims.height);

  for (const call of longRes.calls) {
    expect(call.x).toBe(32);
    expect(call.width).toBeLessThanOrEqual(656);
    expect(call.y).toBeLessThanOrEqual(longRes.dims.height - 32);
  }

  const joinedNoBreak = longRes.calls.map((c) => c.text).join('');
  expect(joinedNoBreak).toContain(longFilename);
  expect(joinedNoBreak).toContain(iptcUrl);
  expect(joinedNoBreak).toContain(cjkOrigin);
});

test('PNG receipt renders HEURISTIC_CONCLUSION and EXPIRED_CONCLUSION under Conclusion:', async ({
  page,
}) => {
  const heuristicReport = {
    file_name: 'midjourney_upscaled_v6.png',
    evidence_level: 'heuristic',
    signals: [
      {
        source: 'Filename',
        confidence: 'low',
        tool: null,
        description: 'Filename contains AI keyword',
      },
    ],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
  };
  const heuristicRes = await renderPngReceipt(page, heuristicReport);
  const heuristicTexts = heuristicRes.calls.map((c) => c.text);
  expect(heuristicTexts).toContain('Conclusion:');
  expect(heuristicTexts.join(' ')).toContain(heuristicRes.mdl.conclusion);
  expect(heuristicRes.mdl.conclusion).toContain('Only heuristic clues were found');

  const expiredReport = {
    file_name: 'expired_c2pa.jpg',
    signals: [{ source: 'C2PA', confidence: 'high', tool: 'openai', description: 'C2PA manifest' }],
    provenance: {
      state: 'invalid',
      validation_status: [{ code: 'signingCredential.expired' }],
      manifest: {
        claim_generator: 'ChatGPT / DALL-E',
        digital_source_type:
          'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
      },
    },
    limitations: [],
  };
  const expiredRes = await renderPngReceipt(page, expiredReport);
  const expiredTexts = expiredRes.calls.map((c) => c.text);
  expect(expiredTexts).toContain('Signature: certificate expired');
  expect(expiredTexts).toContain('Conclusion:');
  expect(expiredTexts.join(' ')).toContain(expiredRes.mdl.conclusion);
  expect(expiredRes.mdl.conclusion).toContain('signing certificate has expired');
});

test('PNG receipt handles missing conclusion and disclaimer cleanly', async ({ page }) => {
  const report = {
    file_name: 'minimal.jpg',
    signals: [],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
  };
  const res = await renderPngReceipt(page, report, { conclusion: '', disclaimer: '' });
  expect(res.type).toBe('image/png');
  expect(res.size).toBeGreaterThan(0);
  expect(res.dims.width).toBe(720);
  expect(res.calls.map((c) => c.text)).not.toContain('Conclusion:');
});

test('localized text, citation, and PNG receipts match active non-English locales and stay within 656px', async ({
  page,
}) => {
  const report = {
    file_name: 'localized_sample.jpg',
    signals: [
      {
        source: 'C2PA',
        confidence: 'high',
        tool: 'imagen',
        description: 'signed',
        details: [{ key: 'GPS', value: '37.77,-122.42' }],
      },
    ],
    provenance: {
      state: 'trusted',
      manifest: { claim_generator: 'Imagen', digital_source_type: 'trainedAlgorithmicMedia' },
    },
    limitations: [],
  };

  for (const {
    url,
    expectedHeader,
    expectedProcessing,
    expectedConclusionHeading,
    expectedSig,
  } of [
    {
      url: '/',
      expectedHeader: 'AICheck365 — 信号回执',
      expectedProcessing: '仅浏览器本地处理',
      expectedConclusionHeading: '结论:',
      expectedSig: '受信任',
    },
    {
      url: '/ja/',
      expectedHeader: 'AICheck365 — シグナル受領書',
      expectedProcessing: 'ブラウザ内ローカル処理のみ',
      expectedConclusionHeading: '結論:',
      expectedSig: '信頼済み',
    },
    {
      url: '/de/',
      expectedHeader: 'AICheck365 — SIGNAL-NACHWEIS',
      expectedProcessing: 'Nur lokal im Browser',
      expectedConclusionHeading: 'Fazit:',
      expectedSig: 'vertrauenswürdig',
    },
  ]) {
    await page.goto(url);
    const res = await page.evaluate(async (r) => {
      const i18n = await import('/scripts/i18n.js');
      const m = await import('/scripts/receipt.js');
      const mdl = m.buildReceiptModel(r, i18n.t);
      const text = m.receiptToText(mdl, i18n.t);
      const cite = m.receiptToCitation(mdl, i18n.t);
      const json = m.receiptToJSON(mdl);
      const calls = [];
      const origFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (t, x, y, maxWidth) {
        calls.push({
          text: String(t),
          x,
          y,
          font: this.font,
          width: this.measureText(String(t)).width,
        });
        return origFillText.call(this, t, x, y, maxWidth);
      };
      let blob;
      try {
        blob = await m.receiptToPngBlob(mdl, i18n.t);
      } finally {
        CanvasRenderingContext2D.prototype.fillText = origFillText;
      }
      const bitmap = await createImageBitmap(blob);
      const dims = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return { mdl, text, cite, json, calls, dims, type: blob.type, size: blob.size };
    }, report);

    // Text and citation are localized and omit private GPS metadata
    expect(res.text).toContain(expectedHeader);
    expect(res.text).toContain(expectedProcessing);
    expect(res.text).toContain(expectedSig);
    expect(res.text).toContain(expectedConclusionHeading);
    expect(res.text).not.toContain('SIGNAL RECEIPT');
    expect(res.text).not.toContain('Local browser only');
    expect(res.text).not.toContain('37.77,-122.42');
    expect(res.cite).toContain('localized_sample.jpg');
    expect(res.cite).not.toContain('provenance reading of');
    expect(res.cite).not.toContain('37.77,-122.42');

    // JSON keeps stable machine-readable keys
    const parsedJson = JSON.parse(res.json);
    expect(Object.keys(parsedJson).sort()).toEqual([
      'certificateExpired',
      'checked',
      'conclusion',
      'disclaimer',
      'file',
      'heuristicOnly',
      'lines',
      'processing',
      'state',
      'tool',
    ]);
    expect(res.json).not.toContain('37.77,-122.42');

    // PNG renders localized header/conclusion within 656px and uses CJK-capable font stack
    expect(res.type).toBe('image/png');
    expect(res.size).toBeGreaterThan(0);
    expect(res.dims.width).toBe(720);
    const pngTexts = res.calls.map((c) => c.text);
    expect(pngTexts).toContain(expectedHeader);
    expect(pngTexts).toContain(expectedConclusionHeading);
    expect(res.calls[0].font).toContain('Noto Sans CJK');
    for (const call of res.calls) {
      expect(call.x).toBe(32);
      expect(call.width).toBeLessThanOrEqual(656);
      expect(call.y).toBeLessThanOrEqual(res.dims.height - 32);
    }
  }
});

const SENSITIVE_REPORT = {
  file_name: 'portrait-原图.png',
  overall_confidence: 'high',
  ai_generated: true,
  evidence_level: 'declared',
  attribution: { tool: 'openai', model: 'gpt-image-2' },
  signals: [
    {
      source: 'PNG',
      confidence: 'high',
      tool: 'comfyui',
      description: 'SECRET-DESCRIPTION',
      raw_value: 'SECRET-PROMPT a castle at night',
      details: [
        { key: 'GPSLatitude', value: '48.8584' },
        { key: 'prompt', value: 'SECRET-PROMPT' },
      ],
    },
  ],
  provenance: {
    state: 'valid',
    manifest: {
      claim_generator: 'ChatGPT',
      digital_source_type: 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
      title: 'SECRET-TITLE',
    },
  },
  limitations: [],
};

test('share link carries only the summary fields and round-trips', async ({ page }) => {
  await page.goto('/en/');
  const result = await page.evaluate(async (report) => {
    const m = await import('/scripts/receipt.js');
    const checkedAt = Date.UTC(2026, 10, 5, 12);
    const url = m.encodeShareReceipt(report, checkedAt);
    const token = url.split('#receipt=')[1];
    const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const long = m.encodeShareReceipt({
      ...report,
      file_name: '超长文件名😀\u0000\u202e'.repeat(500),
      provenance: {
        state: 'valid',
        manifest: { claim_generator: '"\\生成'.repeat(500), digital_source_type: 'x'.repeat(5000) },
      },
      attribution: { tool: '"\\'.repeat(900) },
    });
    return {
      url,
      payload: JSON.parse(new TextDecoder().decode(bytes)),
      decoded: m.decodeShareReceipt(new URL(url).hash),
      original: m.buildReceiptModel(report, checkedAt),
      longToken: long.split('#receipt=')[1].length,
      longDecoded: m.decodeShareReceipt(new URL(long).hash),
    };
  }, SENSITIVE_REPORT);

  expect(Object.keys(result.payload).sort()).toEqual([
    'checked',
    'dst',
    'expired',
    'file',
    'gen',
    'heuristic',
    'origin',
    'sig',
    'signals',
    'state',
    'v',
  ]);
  expect(JSON.stringify(result.payload)).not.toMatch(/SECRET|48\.8584|GPS/);
  expect(result.original.checked).toBe('2026-11-05');
  // Same facts, but a decoded summary never passes for a check made here.
  for (const key of ['file', 'checked', 'state', 'heuristicOnly', 'certificateExpired']) {
    expect(result.decoded[key], key).toEqual(result.original[key]);
  }
  const own = (lines) =>
    lines.filter(({ label }) => !['Source', 'Processing', 'Checked'].includes(label));
  expect(own(result.decoded.lines)).toEqual(own(result.original.lines));
  expect(result.decoded).toMatchObject({
    source: 'share_link',
    verified: false,
    processing: 'Not checked here',
  });
  expect(result.original.source).toBeUndefined();
  expect(result.longToken).toBeLessThanOrEqual(2048);
  expect(result.longDecoded.file).not.toMatch(/\p{C}/u);
});

test('malformed or forged share links are rejected without errors', async ({ page }) => {
  await page.goto('/en/');
  const accepted = await page.evaluate(async () => {
    const m = await import('/scripts/receipt.js');
    const ok = {
      v: 1,
      file: 'a.png',
      checked: '2027-01-01',
      state: 'A',
      sig: 'trusted',
      gen: '',
      dst: 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
      origin: '',
      signals: 1,
      heuristic: false,
      expired: false,
    };
    const utf8 = (value) => String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)));
    const enc = (value) =>
      `#receipt=${btoa(typeof value === 'string' ? value : JSON.stringify(value)).replace(/=+$/, '')}`;
    const plain = { ...ok, state: 'C', sig: 'unsigned', dst: '', signals: 0 };
    const good = {
      ok,
      untrustedValidAi: { ...ok, state: 'B', sig: 'valid' },
      plain,
      signedCamera: { ...plain, sig: 'valid', gen: 'Leica' },
      // Evidence that was cut off while encoding must not look like a contradiction.
      cutSource: { ...ok, dst: '…' },
      cutGenerator: { ...ok, dst: '', gen: `${'x'.repeat(99)}…` },
      signedConflict: { ...ok, state: 'D', signals: 2 },
      mostSignals: { ...ok, signals: 999 },
    };
    const rejected = Object.entries(good)
      .filter(([, value]) => !m.decodeShareReceipt(enc(utf8(value))))
      .map(([name]) => `${name} rejected`);
    if (rejected.length) return rejected;
    const bad = {
      empty: '#receipt=',
      otherHash: '#upload-zone',
      notBase64: '#receipt=%%%',
      notJson: enc('hello'),
      array: enc([1]),
      nullValue: enc('null'),
      invalidUtf8: `#receipt=${btoa('\xff\xfe')}`.replace(/=+$/, ''),
      oversized: `#receipt=${'A'.repeat(5000)}`,
      version: enc({ ...ok, v: 2 }),
      state: enc({ ...ok, state: 'Z' }),
      protoState: enc({ ...ok, state: 'constructor' }),
      signature: enc({ ...ok, sig: 'verified' }),
      unsignedA: enc({ ...ok, sig: 'unsigned' }),
      untrustedA: enc({ ...ok, sig: 'valid' }),
      objectFile: enc({ ...ok, file: { toString: 1 } }),
      markupSource: enc({ ...ok, dst: '<img src=x onerror=alert(1)>' }),
      date: enc({ ...ok, checked: 'today' }),
      arrayState: enc({ ...ok, state: ['A'] }),
      arrayDate: enc({ ...ok, checked: ['2027-01-01'] }),
      impossibleDate: enc({ ...ok, checked: '2027-99-99' }),
      rolledOverDate: enc({ ...ok, checked: '2027-02-30' }),
      emptyB: enc({ ...ok, state: 'B', sig: 'unsigned', signals: 0 }),
      emptyConflict: enc({ ...ok, state: 'D', sig: 'unsigned', signals: 1 }),
      signals: enc({ ...ok, signals: '1' }),
      tooManySignals: enc({ ...ok, signals: 1000 }),
      longFile: enc({ ...ok, file: 'x'.repeat(81) }),
      signedAiAsC: enc({ ...ok, state: 'C' }),
      signedAiAsB: enc({ ...ok, state: 'B' }),
      signedAiToolAsC: enc({ ...plain, sig: 'trusted', gen: 'Adobe Firefly' }),
      stateAWithoutAiSource: enc({ ...ok, dst: '', gen: 'Leica' }),
      unsignedManifest: enc({ ...plain, dst: ok.dst }),
      originWithoutEvidence: enc({ ...plain, origin: 'openai' }),
      heuristicOrigin: enc({ ...plain, state: 'B', signals: 1, heuristic: true, origin: 'x' }),
    };
    return Object.entries(bad)
      .filter(([, hash]) => m.decodeShareReceipt(hash) !== null)
      .map(([name]) => name);
  });
  expect(accepted).toEqual([]);
});

test('every link that can be copied can also be opened', async ({ page }) => {
  await page.goto('/en/');
  const result = await page.evaluate(async () => {
    const m = await import('/scripts/receipt.js');
    const camera = { source: 'EXIF', confidence: 'low', tool: null, description: 'Camera lens' };
    const tool = { source: 'XMP', confidence: 'high', tool: 'openai', description: 'Tool' };
    const aiSource = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';
    const longGenerator = `${'Vendor '.repeat(20)}Firefly`;
    const outcome = (report) => {
      const { state } = m.buildReceiptModel(report);
      const url = m.encodeShareReceipt(report);
      return [state, url && m.decodeShareReceipt(new URL(url).hash)?.state];
    };
    const mismatches = [];
    for (const sig of ['trusted', 'valid', 'invalid', 'unsigned']) {
      for (const signals of [[], [camera], [tool], [camera, tool]]) {
        for (const claim_generator of [null, 'Leica', 'ChatGPT', longGenerator]) {
          for (const digital_source_type of [null, aiSource, `${aiSource}?${'x'.repeat(200)}`]) {
            const report = {
              file_name: 'x.png',
              signals,
              attribution: signals.includes(tool) ? { tool: 'openai' } : null,
              provenance: {
                state: sig,
                // The engine never returns a manifest for a file without C2PA data.
                manifest: sig === 'unsigned' ? null : { claim_generator, digital_source_type },
              },
            };
            const [expected, actual] = outcome(report);
            if (expected !== actual) mismatches.push([expected, actual, report]);
          }
        }
      }
    }
    const many = (count) => outcome({ file_name: 'x.png', signals: Array(count).fill(tool) });
    return { mismatches, most: many(999), tooMany: many(1000) };
  });
  expect(result.mismatches).toEqual([]);
  expect(result.most).toEqual(['B', 'B']);
  // Too large for a link: nothing is copied and the button reports a failure.
  expect(result.tooMany).toEqual(['B', '']);
});

test('every bundled sample can be shared with the result the engine gives it', async ({ page }) => {
  const samples = readdirSync(new URL('../public/samples/', import.meta.url)).filter(
    (name) => !name.endsWith('.md'),
  );
  expect(samples.length).toBeGreaterThan(5);
  await page.goto('/en/');
  const results = await page.evaluate(async (names) => {
    const engine = await import('/pkg/aicheck.js');
    await engine.default();
    const m = await import('/scripts/receipt.js');
    const out = [];
    for (const name of names) {
      const response = await fetch(`/samples/${name}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      const report = await engine.analyzeMedia(bytes, name);
      const url = m.encodeShareReceipt(report);
      const shared = url && m.decodeShareReceipt(new URL(url).hash)?.state;
      out.push({ name, state: m.buildReceiptModel(report).state, shared });
    }
    return out;
  }, samples);
  for (const { name, state, shared } of results) expect(shared, name).toBe(state);
  expect(new Set(results.map(({ state }) => state)).size).toBeGreaterThan(2);
});

test('opening a share link shows a read-only summary and leaks nothing', async ({ page }) => {
  // Stand-in for gtag.js: report the URL the way an analytics script would see it.
  await page.route('https://www.googletagmanager.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `navigator.sendBeacon('/__collect?dl=' + encodeURIComponent(location.href));
        addEventListener('popstate', () => navigator.sendBeacon('/__collect?dl=' + encodeURIComponent(location.href)));`,
    }),
  );
  await page.goto('/en/');
  const token = await page.evaluate(async (report) => {
    const m = await import('/scripts/receipt.js');
    const file = '<img src=x onerror="window.__xss=1">.png';
    return m.encodeShareReceipt({ ...report, file_name: file }).split('#receipt=')[1];
  }, SENSITIVE_REPORT);

  const errors = [];
  const requests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) =>
    requests.push([request.method(), request.url(), request.postData()]),
  );
  await page.goto('about:blank');
  await page.goto(`/en/#receipt=${token}`);

  const shared = page.locator('[data-shared-receipt]');
  await expect(shared).toBeVisible();
  await expect(shared).toContainText('No media file was uploaded');
  await expect(shared).toContainText('<img src=x onerror=');
  await expect(shared.locator('img')).toHaveCount(0);
  await expect(shared.locator('[data-act]')).toHaveCount(3);
  await expect(page.locator('#empty-state')).toBeHidden();
  expect(new URL(page.url()).hash).toBe('');
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  expect(await page.evaluate(() => localStorage.getItem('aicheck_history'))).toBeNull();

  await page.reload();
  await expect(shared).toBeVisible();

  // A link pasted into the open tab only changes the fragment.
  await page.evaluate(() => (document.querySelector('#report').innerHTML = ''));
  await page.evaluate((value) => (location.hash = `receipt=${value}`), token);
  await expect(shared).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');

  expect(
    requests.filter(([method, url]) => method !== 'GET' && !url.includes('/__collect')),
  ).toEqual([]);
  expect(JSON.stringify(requests.slice(1))).not.toContain(token.slice(0, 40));
  expect(requests.some(([, url]) => url.includes('/__collect'))).toBe(true);
  expect(errors).toEqual([]);
});

test('a broken share link leaves the normal page untouched', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/en/#receipt=not-a-receipt');
  await expect(page.locator('#status')).not.toBeEmpty();
  await expect(page.locator('#empty-state')).toBeVisible();
  await expect(page.locator('[data-shared-receipt]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('printing a report leaves only the result card', async ({ page }) => {
  await page.goto('/en/');
  const token = await page.evaluate(async (report) => {
    const m = await import('/scripts/receipt.js');
    return m.encodeShareReceipt(report).split('#receipt=')[1];
  }, SENSITIVE_REPORT);
  await page.evaluate((value) => (location.hash = `receipt=${value}`), token);
  await expect(page.locator('[data-shared-receipt]')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-shared-receipt]')).toBeVisible();
  for (const hidden of [
    '.hero',
    '.upload-card',
    '.history-section',
    '.site-header',
    '.receipt-actions',
  ]) {
    await expect(page.locator(hidden).first(), hidden).toBeHidden();
  }
});

// style.css has a fixed address, so for days after a deploy a browser can combine
// the new page and scripts with the style sheet it already has.
const PRINT_BLOCK = /@media print\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g;
const OLD_PRINT_BLOCK = `@media print {
  .site-header, .site-nav, .site-footer, .ad-slot, .upload-card, .receipt-actions, .expert-block { display:none !important; }
  body { background:#fff; color:#000; }
  .evidence-summary, .signal-list, .limitation-list { break-inside: avoid; }
}`;

test('printing hides the local history even with a style sheet cached before the deploy', async ({
  page,
}) => {
  const current = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  expect(current.match(PRINT_BLOCK)).toHaveLength(1);
  const cached = current.replace(PRINT_BLOCK, OLD_PRINT_BLOCK);
  expect(cached).not.toContain(':has(#report');
  let served = 0;
  await page.route(/\/style\.css/, (route) => {
    served += 1;
    return route.fulfill({ contentType: 'text/css', body: cached });
  });

  await page.goto('/en/');
  const token = await page.evaluate(async (report) => {
    localStorage.setItem(
      'aicheck_history',
      JSON.stringify([
        { name: 'private-holiday.png', size: 1, confidence: 'none', ts: Date.now(), report },
      ]),
    );
    const m = await import('/scripts/receipt.js');
    return m.encodeShareReceipt(report).split('#receipt=')[1];
  }, SENSITIVE_REPORT);

  // One page per layout that contains the detector.
  for (const path of ['/en/', '/', '/en/ai-video-detector/', '/ja/ai-illust-checker/']) {
    await page.emulateMedia({ media: 'screen' });
    await page.goto('about:blank');
    await page.goto(`${path}#receipt=${token}`);
    await expect(page.locator('[data-shared-receipt]')).toBeVisible();
    await expect(page.locator('.history-section')).toContainText('private-holiday.png');

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('[data-shared-receipt]')).toBeVisible();
    await expect(page.locator('.history-section'), path).toBeHidden();
    await expect(page.locator('h1').first(), path).toBeHidden();
    // innerText leaves out everything that is not displayed.
    const printed = await page.locator('body').innerText();
    expect(printed).toContain(SENSITIVE_REPORT.file_name);
    expect(printed).not.toContain('private-holiday.png');
  }

  // Without a report on screen the history stays out of a printout as well.
  await page.emulateMedia({ media: 'print' });
  await page.goto('about:blank');
  await page.goto('/en/');
  await expect(page.locator('.history-section')).toContainText('private-holiday.png');
  await expect(page.locator('.history-section')).toBeHidden();
  expect(served).toBeGreaterThan(0);
});

test('invisible characters cannot hide a contradiction in a share link', async ({ page }) => {
  await page.goto('/en/');
  const results = await page.evaluate(async () => {
    const m = await import('/scripts/receipt.js');
    const open = (fields) => {
      const payload = {
        v: 1,
        file: 'a.png',
        checked: '2027-01-01',
        state: 'C',
        sig: 'valid',
        gen: '',
        dst: '',
        origin: '',
        signals: 1,
        heuristic: false,
        expired: false,
        ...fields,
      };
      const binary = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload)));
      const token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const model = m.decodeShareReceipt(`#receipt=${token}`);
      return model && Object.fromEntries(model.lines.map(({ label, value }) => [label, value]));
    };
    const hidden = {
      zeroWidthSpace: '\u200b',
      zeroWidthJoiner: '\u200d',
      byteOrderMark: '\ufeff',
      bidiOverride: '\u202e',
      bidiIsolate: '\u2066',
      graphemeJoiner: '\u034f',
      hangulFiller: '\u3164',
      variationSelector: '\ufe0f',
    };
    const byCharacter = Object.entries(hidden).map(([name, ch]) => ({
      name,
      asC: open({ gen: `Open${ch}AI` }),
      // The same text is fine when the level fits what is displayed.
      asA: open({ sig: 'trusted', gen: `Open${ch}AI`, state: 'A' })?.['Claim Generator'],
    }));
    return {
      byCharacter,
      // Exactly at the limit before cleaning, so it looks cut off but is not.
      fakeCut: open({ sig: 'trusted', state: 'A', gen: `${'x'.repeat(98)}\u200b…` }),
      realCut: open({ sig: 'trusted', state: 'A', gen: `${'x'.repeat(99)}…` })?.['Evidence State'],
      blankManifest: open({ sig: 'unsigned', gen: '\u200b' })?.['Claim Generator'],
      file: open({ file: 'gnp\u202e.\u2066photo\u200b.jpg' })?.File,
    };
  });
  for (const { name, asC, asA } of results.byCharacter) {
    expect(asC, name).toBeNull();
    expect(asA, name).toBe('OpenAI');
  }
  expect(results.fakeCut).toBeNull();
  expect(results.realCut).toBe('A');
  expect(results.blankManifest).toBe('—');
  expect(results.file).toBe('gnp.photo.jpg');
});

test.describe('shared summary and browser history', () => {
  const tokenFor = (page, file) =>
    page.evaluate(
      async (report) => {
        const m = await import('/scripts/receipt.js');
        return m.encodeShareReceipt(report).split('#receipt=')[1];
      },
      { ...SENSITIVE_REPORT, file_name: file },
    );
  const openLink = (page, token) =>
    page.evaluate((value) => {
      location.hash = `receipt=${value}`;
    }, token);
  const entryToken = (page) => page.evaluate(() => history.state?.aicheckReceipt ?? null);

  test('back, forward and reload show the summary of that entry', async ({ page }) => {
    await page.goto('/en/');
    const shared = page.locator('[data-shared-receipt]');
    const empty = page.locator('#empty-state');
    const first = await tokenFor(page, 'first.png');
    const second = await tokenFor(page, 'second.png');
    await openLink(page, first);
    await expect(shared).toContainText('first.png');
    await openLink(page, second);
    await expect(shared).toContainText('second.png');
    await openLink(page, 'broken');
    await expect(shared).toHaveCount(0);
    await expect(empty).toBeVisible();

    await page.goBack();
    await expect(shared).toContainText('second.png');
    await expect(empty).toBeHidden();
    await page.goBack();
    await expect(shared).toContainText('first.png');
    await page.reload();
    await expect(shared).toContainText('first.png');
    await page.goBack();
    await expect(shared).toHaveCount(0);
    await expect(empty).toBeVisible();
    await page.goForward();
    await expect(shared).toContainText('first.png');
    await page.goForward();
    await expect(shared).toContainText('second.png');
    expect(new URL(page.url()).hash).toBe('');
  });

  test('links inside the page keep the summary', async ({ page }) => {
    await page.goto('/en/');
    const shared = page.locator('[data-shared-receipt]');
    const token = await tokenFor(page, 'first.png');
    // An entry from before the summary must stay without one.
    await page.evaluate(() => (location.hash = 'upload-zone'));
    await openLink(page, token);
    await expect(shared).toContainText('first.png');
    await shared.locator('.shared-receipt-cta').click();
    await expect(page).toHaveURL(/#upload-zone$/);
    await expect(shared).toContainText('first.png');
    await page.reload();
    await expect(shared).toContainText('first.png');
    await page.goBack();
    await expect(shared).toContainText('first.png');
    await page.goBack();
    await expect(page).toHaveURL(/#upload-zone$/);
    await expect(shared).toHaveCount(0);
  });

  test('opening a local history item or checking a file drops the summary', async ({ page }) => {
    await page.goto('/en/');
    const shared = page.locator('[data-shared-receipt]');
    const token = await tokenFor(page, 'first.png');
    await page.evaluate(
      (report) =>
        localStorage.setItem(
          'aicheck_history',
          JSON.stringify([{ name: 'own.png', size: 1, confidence: 'none', ts: 1, report }]),
        ),
      { ...SENSITIVE_REPORT, file_name: 'own.png' },
    );
    await page.reload();
    await openLink(page, token);
    await expect(shared).toBeVisible();
    await page.locator('.history-item').click();
    await expect(shared).toHaveCount(0);
    await expect(page.locator('#report')).toBeVisible();
    expect(await entryToken(page)).toBeNull();
    await page.reload();
    await expect(page.locator('.history-item')).toBeVisible();
    await expect(shared).toHaveCount(0);

    await openLink(page, token);
    await expect(shared).toBeVisible();
    await page.locator('button[data-file-ref]').first().click();
    await expect(page.locator('#report .evidence-summary')).toBeVisible({ timeout: 30_000 });
    await expect(shared).toHaveCount(0);
    expect(await entryToken(page)).toBeNull();
    await page.reload();
    await expect(page.locator('#empty-state')).toBeVisible();
    await expect(shared).toHaveCount(0);
  });

  test('going back during a check shows the summary once the check is cancelled', async ({
    page,
  }) => {
    // The engine never finishes loading, so the check runs until it is cancelled.
    await page.route(/\/pkg\//, () => {});
    await page.goto('/en/');
    const shared = page.locator('[data-shared-receipt]');
    const first = await tokenFor(page, 'first.png');
    const second = await tokenFor(page, 'second.png');
    await openLink(page, first);
    await expect(shared).toContainText('first.png');
    await openLink(page, second);
    await expect(shared).toContainText('second.png');
    await page.setInputFiles('#file-input', {
      name: 'own.png',
      mimeType: 'image/png',
      buffer: Buffer.from('own'),
    });
    await page.locator('#analyze-btn').click();
    await expect(page.locator('#report-skeleton')).toBeVisible();
    await expect(shared).toHaveCount(0);
    await page.goBack();
    await expect.poll(() => entryToken(page)).toBe(first);
    await expect(shared).toHaveCount(0);
    await page.locator('#cancel-btn').click();
    await expect(shared).toContainText('first.png');
    await expect(page.locator('#empty-state')).toBeHidden();
    // The check replaced the second summary, so its entry stays empty.
    await page.goForward();
    await expect(shared).toHaveCount(0);
    await expect(page.locator('#empty-state')).toBeVisible();
  });
});

const STATE_REPORTS = {
  A: {
    ...SENSITIVE_REPORT,
    provenance: { ...SENSITIVE_REPORT.provenance, state: 'trusted' },
  },
  untrusted: SENSITIVE_REPORT,
  B: { ...SENSITIVE_REPORT, provenance: { state: 'unsigned', manifest: null } },
  heuristic: {
    file_name: 'sora.mp4',
    evidence_level: 'heuristic',
    signals: [{ source: 'Filename', confidence: 'low', tool: null, description: 'File name' }],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
  },
  C: {
    file_name: 'photo.jpg',
    signals: [{ source: 'EXIF', confidence: 'none', tool: null, description: 'Plain' }],
    provenance: { state: 'valid', manifest: null },
    limitations: [],
  },
  invalid: {
    file_name: 'tampered.jpg',
    signals: [],
    provenance: { state: 'invalid', manifest: null },
    limitations: [],
  },
  conflict: {
    file_name: 'conflict.jpg',
    signals: [
      { source: 'EXIF', confidence: 'none', tool: null, description: 'Camera lens' },
      { source: 'XMP', confidence: 'high', tool: 'openai', description: 'Tool' },
    ],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
  },
  expired: {
    file_name: 'expired.jpg',
    signals: [{ source: 'C2PA', confidence: 'high', tool: 'openai', description: 'Manifest' }],
    provenance: {
      state: 'invalid',
      validation_status: [{ code: 'signingCredential.expired' }],
      manifest: { claim_generator: 'ChatGPT', digital_source_type: '' },
    },
    limitations: [],
  },
};

test('shared summaries use the same headline as the report in all nine languages', async ({
  page,
}) => {
  for (const lang of ['', 'zh-TW/', 'en/', 'ja/', 'ko/', 'de/', 'fr/', 'es/', 'pt-BR/']) {
    await page.goto(`/${lang}`);
    const headlines = await page.evaluate(async (reports) => {
      const receipt = await import('/scripts/receipt.js');
      const render = await import('/scripts/render.js');
      const { t } = await import('/scripts/i18n.js');
      return Object.entries(reports).map(([name, report]) => {
        const model = receipt.decodeShareReceipt(new URL(receipt.encodeShareReceipt(report)).hash);
        if (!model) return [name, 'report', 'rejected link'];
        const normal = document.createElement('div');
        const shared = document.createElement('div');
        render.renderResult(normal, report);
        render.renderSharedReceipt(shared, model);
        return [
          name,
          normal.querySelector('.evidence-summary .sig').textContent,
          shared.querySelector('h3').textContent,
          t('receipt.share_name_note'),
        ];
      });
    }, STATE_REPORTS);
    for (const [name, normal, shared, note] of headlines) {
      expect(shared, `${lang}${name}`).toBe(normal);
      expect(note).not.toBe('receipt.share_name_note');
    }
    expect(new Set(headlines.map(([, normal]) => normal)).size, lang).toBe(7);
  }
});

test('exports of a shared summary say that it was not verified', async ({ page }) => {
  await page.goto('/en/');
  const token = await page.evaluate(async (report) => {
    const m = await import('/scripts/receipt.js');
    return m.encodeShareReceipt(report, Date.UTC(2026, 10, 5)).split('#receipt=')[1];
  }, SENSITIVE_REPORT);
  await page.evaluate((value) => (location.hash = `receipt=${value}`), token);
  const shared = page.locator('[data-shared-receipt]');
  await expect(shared).toContainText('not verified by AICheck365');
  await expect(shared).toContainText('2026-11-05');
  await expect(shared).not.toContainText('Local browser only');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    shared.locator('[data-act="json"]').click(),
  ]);
  expect(download.suggestedFilename()).toBe('aicheck365-shared-summary.json');
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const json = JSON.parse(Buffer.concat(chunks).toString());
  expect(json).toMatchObject({ source: 'share_link', verified: false, checked: '2026-11-05' });
  expect(json.processing).not.toContain('Local browser only');
  expect(json.disclaimer).toContain('editable share link');

  await page.evaluate(() => {
    window.__drawn = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      window.__drawn.push(String(text));
      return original.call(this, text, ...rest);
    };
  });
  await Promise.all([page.waitForEvent('download'), shared.locator('[data-act="png"]').click()]);
  const drawn = (await page.evaluate(() => window.__drawn)).join(' ');
  expect(drawn).toContain('NOT VERIFIED');
  expect(drawn).toContain('editable share link');
  expect(drawn).not.toContain('SIGNAL RECEIPT');

  await page.emulateMedia({ media: 'print' });
  await expect(shared.locator('.shared-receipt-banner')).toBeVisible();
});
