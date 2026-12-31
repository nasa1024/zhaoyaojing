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
      'checked',
      'conclusion',
      'disclaimer',
      'file',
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
