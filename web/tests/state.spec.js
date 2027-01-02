import { test, expect } from '@playwright/test';

// 在浏览器上下文里 import ES module 并执行纯函数
async function derive(page, report) {
  return await page.evaluate(async (r) => {
    const mod = await import('/scripts/state.js'); // public/scripts -> dist /scripts，astro preview 服务构建产物
    return mod.deriveEvidenceState(r);
  }, report);
}

test.describe('deriveEvidenceState', () => {
  test('A: trusted provenance with AI source', async ({ page }) => {
    await page.goto('/');
    const r = await derive(page, {
      signals: [{ source: 'C2PA', confidence: 'high', tool: 'imagen', description: 'x' }],
      provenance: {
        state: 'trusted',
        manifest: { digital_source_type: 'trainedAlgorithmicMedia', claim_generator: 'Imagen' },
      },
      limitations: [],
    });
    expect(r.state).toBe('A');
    expect(r.signature).toBe('trusted');
  });

  test('D: invalid signature', async ({ page }) => {
    await page.goto('/');
    const r = await derive(page, {
      signals: [],
      provenance: {
        state: 'invalid',
        manifest: null,
        validation_status: [{ code: 'signingCredential.untrusted' }],
      },
      limitations: [],
    });
    expect(r.state).toBe('D');
  });

  test('D: an expired certificate is told apart from a broken signature', async ({ page }) => {
    await page.goto('/');
    const expired = ['signingCredential.expired', 'signingCredential.untrusted'];
    const camera = { source: 'EXIF', confidence: 'low', description: 'EXIF Make = Canon' };
    const aiTool = { source: 'C2PA', confidence: 'high', description: 'x', tool: 'flux' };
    for (const [codes, signals, certificateExpired] of [
      [[...expired, ...expired], [aiTool], true], // active manifest and ingredient
      [expired, [], true],
      [[...expired, 'assertion.dataHash.mismatch'], [aiTool], false],
      [['manifest.parseError'], [], false],
      [expired, [camera, aiTool], false],
    ]) {
      const r = await derive(page, {
        signals,
        provenance: { state: 'invalid', validation_status: codes.map((code) => ({ code })) },
        limitations: [],
      });
      expect(r, codes.join()).toMatchObject({ state: 'D', certificateExpired });
    }
  });

  test('B: unsigned AI metadata', async ({ page }) => {
    await page.goto('/');
    const r = await derive(page, {
      signals: [
        { source: 'XMP', confidence: 'medium', tool: 'midjourney', description: 'AISystemUsed' },
      ],
      provenance: { state: 'unsigned', manifest: null },
      limitations: [],
    });
    expect(r.state).toBe('B');
  });

  test('C: no signals', async ({ page }) => {
    await page.goto('/');
    const r = await derive(page, {
      signals: [],
      provenance: { state: 'unsigned', manifest: null },
      limitations: [],
    });
    expect(r.state).toBe('C');
  });

  test('D: camera EXIF + AI tool conflict', async ({ page }) => {
    await page.goto('/');
    const r = await derive(page, {
      signals: [
        { source: 'EXIF', confidence: 'low', description: 'EXIF Make = Canon', tool: null },
        { source: 'XMP', confidence: 'medium', description: 'AISystemUsed', tool: 'dall-e' },
      ],
      provenance: { state: 'unsigned', manifest: null },
      limitations: [],
    });
    expect(r.state).toBe('D');
  });

  test('B: missing camera fields support an AI tool instead of conflicting with it', async ({
    page,
  }) => {
    await page.goto('/');
    const r = await derive(page, {
      signals: [
        { source: 'EXIF', confidence: 'medium', description: 'AIGC label', tool: 'minimax' },
        {
          source: 'EXIF',
          confidence: 'low',
          description: 'EXIF 中缺少典型相机字段，和 AI 输出更一致。',
          details: [{ key: 'camera_tags_present', value: '0' }],
        },
      ],
      provenance: { state: 'unsigned', manifest: null },
      limitations: [],
    });
    expect(r.state).toBe('B');
    expect(r.conflicts).toEqual([]);
  });

  test('B: valid (not trusted) signature + AI digital_source_type downgrades to state B', async ({
    page,
  }) => {
    await page.goto('/');
    const r = await derive(page, {
      signals: [{ source: 'C2PA', confidence: 'high', tool: 'imagen', description: 'x' }],
      provenance: {
        state: 'valid',
        manifest: {
          digital_source_type: 'trainedAlgorithmicMedia',
          claim_generator: 'SomeUnknownTool',
        },
      },
      limitations: [],
    });
    expect(r.state).toBe('B');
    expect(r.level).toBe('weak');
    expect(r.signature).toBe('valid');
    expect(r.untrustedSignature).toBe(true);
  });

  test('C: trusted signature + Adobe Photoshop claim_generator is NOT state A', async ({
    page,
  }) => {
    await page.goto('/');
    const r = await derive(page, {
      signals: [],
      provenance: { state: 'trusted', manifest: { claim_generator: 'Adobe Photoshop 2024' } },
      limitations: [],
    });
    expect(r.state).toBe('C');
  });
});
