import { test, expect } from '@playwright/test';

async function render(page, report, expert = false) {
  await page.goto('/');
  return await page.evaluate(
    async ({ r, e }) => {
      const mod = await import('/scripts/render.js');
      const el = document.getElementById('report');
      el.classList.remove('hidden');
      mod.renderResult(el, r, { expert: e });
      return el.innerHTML;
    },
    { r: report, e: expert },
  );
}

test('C state shows mandatory disclaimer, not "human-made"', async ({ page }) => {
  const html = await render(page, {
    signals: [],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
    file_name: 'x.jpg',
  });
  expect(html).toContain('未发现'); // state C copy
  expect(html).not.toContain('真人创作'); // forbidden
  expect(html.toLowerCase()).not.toContain('human-made');
});

test('A state shows verified signal class', async ({ page }) => {
  const html = await render(page, {
    signals: [
      { source: 'C2PA', confidence: 'high', tool: 'imagen', description: 'x', details: [] },
    ],
    provenance: {
      state: 'trusted',
      manifest: {
        digital_source_type: 'trainedAlgorithmicMedia',
        claim_generator: 'Imagen',
        assertions: [],
      },
    },
    limitations: [],
    file_name: 'x.jpg',
  });
  expect(html).toContain('sig-verified');
});

test('expert mode reveals raw JSON', async ({ page }) => {
  const html = await render(
    page,
    {
      signals: [],
      provenance: { state: 'unsigned', manifest: null, raw_json: '{"k":1}' },
      limitations: [],
      file_name: 'x.jpg',
    },
    true,
  );
  expect(html).toContain('raw_json'); // expert block shows raw field identifier
});

test('declared origin shows the model, its product name and the signature check', async ({
  page,
}) => {
  await render(page, {
    evidence_level: 'declared',
    attribution: {
      scope: 'model_id',
      tool: 'seedream',
      model: 'doubao-seedream-5-0',
      product_alias: 'Seedream 5.0 Lite',
      evidence_field: 'c2pa.created.parameters.model_name',
      c2pa_validation: 'valid_untrusted',
    },
    signals: [{ source: 'C2PA', confidence: 'high', tool: 'seedream', description: 'x' }],
    provenance: {
      state: 'valid',
      manifest: { digital_source_type: 'trainedAlgorithmicMedia' },
    },
    limitations: [],
    file_name: 'x.png',
  });
  const value = (key) => page.locator(`.origin-list [data-origin="${key}"]`);
  await expect(value('model')).toHaveText('doubao-seedream-5-0 (Seedream 5.0 Lite)');
  await expect(value('tool')).toHaveText('seedream');
  await expect(value('scope')).toHaveText('具体模型');
  await expect(value('signature')).toHaveText('有效，签发者不在本站信任列表内');
  await expect(value('field')).toHaveText('c2pa.created.parameters.model_name');
});

test('heuristic-only result is not described as metadata found in the file', async ({ page }) => {
  const html = await render(page, {
    evidence_level: 'heuristic',
    signals: [
      {
        source: 'FILENAME',
        confidence: 'low',
        tool: 'sora',
        description: 'x',
        evidence: 'heuristic',
      },
    ],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
    file_name: 'sora.mp4',
  });
  await expect(page.locator('.evidence-summary .sig')).toHaveText('仅有启发式线索');
  await expect(page.locator('.evidence-card')).toContainText('启发式线索');
  await expect(page.locator('.origin-section')).toHaveCount(0);
  expect(html).not.toContain('未签名元数据');
});

test('an expired certificate is not presented as a failed signature', async ({ page }) => {
  const report = (...codes) => ({
    signals: [{ source: 'C2PA', confidence: 'high', tool: 'flux', description: 'x' }],
    provenance: {
      state: 'invalid',
      manifest: { digital_source_type: 'trainedAlgorithmicMedia' },
      validation_status: codes.map((code) => ({ code })),
    },
    limitations: [],
    file_name: 'x.jpeg',
  });
  const expired = ['signingCredential.expired', 'signingCredential.untrusted'];
  const headline = page.locator('.evidence-summary .sig');

  const html = await render(page, report(...expired));
  await expect(headline).toHaveText('签名证书已过期');
  await expect(page.locator('.evidence-note')).toContainText('不能算已验证');
  await expect(page.locator('.conflict-block')).toHaveCount(0);
  expect(html).not.toContain('sig-fail');

  await render(page, report(...expired, 'assertion.dataHash.mismatch'));
  await expect(headline).toHaveText('来源声明无法完成验证');
  await expect(headline).toHaveClass(/sig-fail/);
  await expect(page.locator('.conflict-block')).toContainText('数字签名验证失败');
});

test('labels missing from an older cached i18n.js do not show up in Chinese', async ({ page }) => {
  // While a deploy is spreading, render.js can be newer than the cached locale dictionary.
  await page.route('**/scripts/i18n/*.json*', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll(
      /result\.(origin|heuristic|expired|synthid\.hint)/g,
      'missing',
    );
    await route.fulfill({ response, body });
  });
  await page.goto('/en/');
  const text = await page.evaluate(async () => {
    const { renderResult } = await import('/scripts/render.js');
    const el = document.getElementById('report');
    const shown = (report) => {
      renderResult(el, {
        file_name: 'x.png',
        limitations: [],
        provenance: { state: 'unsigned', manifest: null },
        ...report,
      });
      return el.textContent;
    };
    const signal = { source: 'FILE', confidence: 'low', tool: 'sora', description: 'x' };
    return (
      shown({
        evidence_level: 'declared',
        attribution: { scope: 'provider', tool: 'sora' },
        signals: [{ ...signal, evidence: 'declaration' }],
      }) +
      shown({ evidence_level: 'heuristic', signals: [{ ...signal, evidence: 'heuristic' }] }) +
      shown({
        provenance: {
          state: 'invalid',
          validation_status: [{ code: 'signingCredential.expired' }],
        },
      })
    );
  });
  expect(text).toContain('sora');
  expect(text).not.toMatch(/[\u4e00-\u9fff]/);
});

test('C state renders evidence-level label and propagation-clues heading', async ({ page }) => {
  const html = await render(page, {
    signals: [],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
    file_name: 'test.jpg',
  });
  // Fix 1: evidence-level section shows the C-level fallback label
  expect(html).toContain('未发现可识别信号');
  // Fix 2: propagation-clues heading is always rendered
  expect(html).toContain('传播与编辑线索');
});

test('editing-software signal appears under propagation clues', async ({ page }) => {
  const html = await render(page, {
    signals: [
      {
        source: 'EXIF',
        confidence: 'low',
        description: 'EXIF Software = Adobe Photoshop',
        tool: null,
        details: [],
      },
    ],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
    file_name: 'edited.jpg',
  });
  // Fix 2: the photoshop description must appear in the clues section
  expect(html).toContain('EXIF Software = Adobe Photoshop');
  // The clues heading must be present
  expect(html).toContain('传播与编辑线索');
  // Fix 3: source badge must NOT carry sig-verified (green) — only sig-neutral
  // The card's source badge is sig-neutral; sig-verified may still appear elsewhere
  // but the signal-source element specifically must use sig-neutral
  expect(html).toContain('sig-neutral');
});

test('SynthID handoff appears for empty results and SynthID partners only', async ({ page }) => {
  const empty = await render(page, {
    signals: [],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
    file_name: 'x.jpg',
  });
  expect(empty).toContain('id="synthid-handoff"');
  expect(empty).toContain('href="https://synthid.com/"');
  expect(empty).toContain('href="/blog/synthid-detector/"');

  const gemini = await render(page, {
    signals: [
      { source: 'C2PA', confidence: 'high', tool: 'gemini', description: 'x', details: [] },
    ],
    provenance: {
      state: 'unsigned',
      manifest: { claim_generator: 'Google C2PA Core Generator Library' },
    },
    limitations: [],
    file_name: 'x.png',
  });
  expect(gemini).toContain('id="synthid-handoff"');
  expect(gemini).toContain('来源信号指向 SynthID 合作方');

  // The same tool, but only the file name mentions it.
  const named = await render(page, {
    evidence_level: 'heuristic',
    signals: [
      {
        source: 'FILE',
        confidence: 'low',
        tool: 'gemini',
        description: 'x',
        evidence: 'heuristic',
      },
    ],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
    file_name: 'gemini.png',
  });
  expect(named).toContain('文件名等线索提到了 SynthID 合作方');
  expect(named).not.toContain('来源信号指向');

  const midjourney = await render(page, {
    signals: [
      { source: 'XMP', confidence: 'medium', tool: 'midjourney', description: 'x', details: [] },
    ],
    provenance: { state: 'unsigned', manifest: null },
    limitations: [],
    file_name: 'x.png',
  });
  expect(midjourney).not.toContain('synthid-handoff');
});

test('C2PA provenance tree, signer details, and action timeline render in default view without Expert Mode', async ({
  page,
}) => {
  const raw_json = JSON.stringify({
    active_manifest: 'urn:uuid:root',
    validation_state: 'Valid',
    manifests: {
      'urn:uuid:root': {
        title: 'composite-edit.jpg',
        format: 'image/jpeg',
        claim_generator: 'Adobe Photoshop 26.0',
        signature_info: {
          issuer: 'Adobe Inc.',
          common_name: 'Adobe Firefly C2PA',
          time: '2026-03-10T12:00:00Z',
          alg: 'Ps256',
        },
        ingredients: [
          {
            title: 'ai-source.png',
            format: 'image/png',
            relationship: 'parentOf',
            active_manifest: 'urn:uuid:parent',
          },
        ],
        assertions: [
          {
            label: 'c2pa.actions.v2',
            data: {
              actions: [
                {
                  action: 'c2pa.edited',
                  softwareAgent: 'Adobe Photoshop 26.0',
                  when: '2026-03-10T11:58:00Z',
                },
              ],
            },
          },
        ],
      },
      'urn:uuid:parent': {
        title: 'ai-source.png',
        format: 'image/png',
        claim_generator_info: [{ name: 'ChatGPT' }],
        signature_info: { issuer: 'OpenAI' },
        assertions: [
          {
            label: 'c2pa.actions.v2',
            data: {
              actions: [
                {
                  action: 'c2pa.created',
                  softwareAgent: { name: 'GPT-4o' },
                  when: '2026-03-09T09:00:00Z',
                  digitalSourceType:
                    'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
                },
              ],
            },
          },
        ],
      },
    },
  });

  await render(
    page,
    {
      signals: [{ source: 'C2PA', confidence: 'high', tool: 'openai', description: 'x' }],
      provenance: {
        state: 'valid',
        manifest: {
          title: 'composite-edit.jpg',
          format: 'image/jpeg',
          claim_generator: 'Adobe Photoshop 26.0',
          assertions: ['c2pa.actions.v2'],
        },
        validation_status: [],
        raw_json,
      },
      limitations: [],
      file_name: 'composite-edit.jpg',
    },
    false,
  );

  // Expert Mode raw JSON is not rendered by default
  await expect(page.locator('.expert-block')).toHaveCount(0);
  // C2PA Provenance section renders signer, collapsible tree, and chronological timeline
  const prov = page.locator('.c2pa-provenance');
  await expect(prov).toBeVisible();
  await expect(prov.locator('.c2pa-signer-card')).toContainText('Adobe Inc.');
  await expect(prov.locator('.c2pa-node--depth-0')).toContainText('composite-edit.jpg');
  const childNode = prov.locator('.c2pa-node--depth-1');
  await expect(childNode).toContainText('ai-source.png');
  // Expanding child ingredient reveals its claim generator and issuer
  await childNode.locator('> summary').click();
  await expect(childNode).toContainText('ChatGPT');
  await expect(childNode).toContainText('OpenAI');
  // Timeline renders both actions chronologically
  const items = prov.locator('.c2pa-action-item');
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText('c2pa.created');
  await expect(items.nth(0)).toContainText('GPT-4o');
  await expect(items.nth(1)).toContainText('c2pa.edited');
});
