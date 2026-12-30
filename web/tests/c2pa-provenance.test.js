import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import init, { verifyC2pa } from '../public/pkg/aicheck.js';
import {
  normalizeDigitalSourceType,
  parseC2paProvenance,
  renderProvenanceHtml,
} from '../public/scripts/c2pa-provenance.js';
import { renderProvenanceRaw } from '../src/scripts/tool-inspector.js';

const readSample = async (name) =>
  new Uint8Array(await readFile(new URL(`../public/samples/${name}`, import.meta.url)));

await init({
  module_or_path: await readFile(new URL('../public/pkg/aicheck_bg.wasm', import.meta.url)),
});

test('traverses nested ingredient manifests and extracts c2pa.actions v1 & v2', () => {
  const raw = JSON.stringify({
    active_manifest: 'urn:uuid:root',
    validation_state: 'Valid',
    manifests: {
      'urn:uuid:root': {
        title: 'final-composite.jpg',
        format: 'image/jpeg',
        claim_generator: 'Adobe Photoshop 26.0',
        signature_info: {
          issuer: 'Adobe Inc.',
          common_name: 'Adobe C2PA Signer',
          time: '2026-03-10T12:00:00Z',
          alg: 'Ps256',
        },
        ingredients: [
          {
            title: 'ai-base.png',
            format: 'image/png',
            relationship: 'parentOf',
            active_manifest: 'urn:uuid:mid',
          },
          {
            title: 'overlay-texture.png',
            format: 'image/png',
            relationship: 'componentOf',
          },
        ],
        assertions: [
          {
            label: 'c2pa.actions.v2',
            data: {
              actions: [
                {
                  action: 'c2pa.opened',
                  softwareAgent: { name: 'Adobe Photoshop', version: '26.0' },
                  when: '2026-03-10T11:55:00Z',
                },
                {
                  action: 'c2pa.edited',
                  softwareAgent: 'Adobe Photoshop',
                  when: '2026-03-10T11:58:00Z',
                  parameters: { description: 'Generative Fill' },
                },
              ],
            },
          },
        ],
      },
      'urn:uuid:mid': {
        title: 'ai-base.png',
        format: 'image/png',
        claim_generator_info: [{ name: 'ChatGPT', version: '2.0' }],
        signature_info: {
          issuer: 'OpenAI',
          time: '2026-03-09T09:00:00Z',
        },
        ingredients: [
          {
            title: 'seed-sketch.jpg',
            format: 'image/jpeg',
            relationship: 'inputTo',
            active_manifest: 'urn:uuid:leaf',
          },
        ],
        assertions: [
          {
            label: 'c2pa.actions',
            data: {
              actions: [
                {
                  action: 'c2pa.created',
                  softwareAgent: { name: 'GPT-4o', version: 'gpt-image-1' },
                  when: '2026-03-09T08:59:00Z',
                  digitalSourceType:
                    'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
                  parameters: { model_name: 'gpt-image-1' },
                },
              ],
            },
          },
        ],
      },
      'urn:uuid:leaf': {
        title: 'seed-sketch.jpg',
        format: 'image/jpeg',
        claim_generator: 'Procreate 5.3',
        assertions: [
          {
            label: 'c2pa.actions',
            data: {
              actions: [
                {
                  action: 'c2pa.drawing',
                  softwareAgent: 'Procreate',
                  when: '2026-03-08T18:30:00Z',
                  digitalSourceType: 'http://cv.iptc.org/newscodes/digitalsourcetype/digitalArt',
                },
              ],
            },
          },
        ],
      },
    },
  });

  const parsed = parseC2paProvenance(raw, { state: 'valid' });
  assert.ok(parsed);
  assert.equal(parsed.root.title, 'final-composite.jpg');
  assert.equal(parsed.root.ingredients.length, 2);
  assert.equal(parsed.root.ingredients[0].title, 'ai-base.png');
  assert.equal(parsed.root.ingredients[0].relationship, 'parentOf');
  assert.equal(parsed.root.ingredients[0].claimGenerator, 'ChatGPT 2.0');
  assert.equal(parsed.root.ingredients[0].ingredients.length, 1);
  assert.equal(parsed.root.ingredients[0].ingredients[0].title, 'seed-sketch.jpg');
  assert.equal(parsed.root.ingredients[0].ingredients[0].relationship, 'inputTo');
  assert.equal(parsed.root.ingredients[1].hasManifest, false);

  // Chronological timeline sorted by ISO timestamps
  assert.deepEqual(
    parsed.timeline.map((a) => a.action),
    ['c2pa.drawing', 'c2pa.created', 'c2pa.opened', 'c2pa.edited'],
  );
  assert.equal(parsed.timeline[1].softwareAgent, 'GPT-4o gpt-image-1');
  assert.equal(parsed.timeline[1].digitalSourceType, 'trainedAlgorithmicMedia');
  assert.deepEqual(parsed.timeline[1].parameters, [{ key: 'model_name', value: 'gpt-image-1' }]);
  assert.equal(parsed.timeline[2].softwareAgent, 'Adobe Photoshop 26.0');

  const html = renderProvenanceHtml(parsed, { state: 'valid', includeSearchAttrs: true });
  assert.match(html, /final-composite\.jpg/);
  assert.match(html, /ai-base\.png/);
  assert.match(html, /seed-sketch\.jpg/);
  assert.match(html, /Adobe Inc\./);
  assert.match(html, /GPT-4o gpt-image-1/);
  // Root node's data-search includes nested leaf terms so #tool-filter keeps parent open
  const rootNodeMatch = html.match(
    /<details class="c2pa-node c2pa-node--depth-0"[^>]*data-search="([^"]+)"/,
  );
  assert.ok(rootNodeMatch);
  assert.ok(rootNodeMatch[1].includes('seed-sketch.jpg'));
  assert.ok(rootNodeMatch[1].includes('procreate'));
});

test('detects cycles in active_manifest references without infinite recursion', () => {
  const cyclic = JSON.stringify({
    active_manifest: 'urn:a',
    manifests: {
      'urn:a': {
        title: 'Node A',
        ingredients: [{ title: 'Node B', relationship: 'parentOf', active_manifest: 'urn:b' }],
      },
      'urn:b': {
        title: 'Node B',
        ingredients: [
          { title: 'Back to A', relationship: 'parentOf', active_manifest: 'urn:a' },
          { title: 'Self loop B', relationship: 'componentOf', active_manifest: 'urn:b' },
        ],
      },
    },
  });

  const parsed = parseC2paProvenance(cyclic);
  assert.ok(parsed);
  const nodeB = parsed.root.ingredients[0];
  assert.equal(nodeB.title, 'Node B');
  assert.equal(nodeB.ingredients.length, 2);
  assert.equal(nodeB.ingredients[0].cycle, true);
  assert.equal(nodeB.ingredients[1].cycle, true);
  assert.deepEqual(nodeB.ingredients[0].ingredients, []);

  const html = renderProvenanceHtml(parsed);
  assert.match(html, /Cycle detected/);
});

test('enforces depth cap on deeply nested ingredient chains', () => {
  const manifests = {};
  for (let i = 0; i <= 15; i += 1) {
    manifests[`urn:m:${i}`] = {
      title: `Layer ${i}`,
      ingredients:
        i < 15
          ? [
              {
                title: `Layer ${i + 1}`,
                relationship: 'parentOf',
                active_manifest: `urn:m:${i + 1}`,
              },
            ]
          : [],
    };
  }
  const raw = JSON.stringify({ active_manifest: 'urn:m:0', manifests });
  const parsed = parseC2paProvenance(raw, { maxDepth: 3 });
  assert.ok(parsed);

  let cur = parsed.root;
  let depth = 0;
  while (cur.ingredients.length) {
    cur = cur.ingredients[0];
    depth += 1;
  }
  assert.equal(depth, 3);
  assert.equal(cur.truncated, true);

  const html = renderProvenanceHtml(parsed);
  assert.match(html, /depth limit/i);
});

test('degrades cleanly on missing, malformed, or unrecognized raw_json', () => {
  assert.equal(parseC2paProvenance(null), null);
  assert.equal(parseC2paProvenance(''), null);
  assert.equal(parseC2paProvenance('{not valid json'), null);
  assert.equal(parseC2paProvenance('{"unrelated": 123}'), null);
  assert.equal(parseC2paProvenance('{"manifests": {}}'), null);
  assert.equal(parseC2paProvenance('[]'), null);

  // Fallback manifest summary renders cleanly when raw_json is absent
  const fallbackHtml = renderProvenanceHtml(null, {
    state: 'valid',
    fallbackManifest: {
      title: 'fallback.jpg',
      claim_generator: 'TestGen 1.0',
      format: 'image/jpeg',
      digital_source_type: 'trainedAlgorithmicMedia',
    },
  });
  assert.match(fallbackHtml, /fallback\.jpg/);
  assert.match(fallbackHtml, /TestGen 1\.0/);

  // tool-inspector.js degrades cleanly when raw_json is malformed
  const toolHtml = renderProvenanceRaw({
    state: 'valid',
    manifest: { title: 'safe.jpg', claim_generator: 'Gen' },
    raw_json: '{corrupt json',
  });
  assert.match(toolHtml, /safe\.jpg/);
  assert.match(toolHtml, /\{corrupt json/);
});

test('escapes XSS payloads in every untrusted C2PA manifest field', () => {
  const xss = '<img src=x onerror=alert(1)>';
  const raw = JSON.stringify({
    active_manifest: 'urn:xss',
    manifests: {
      'urn:xss': {
        title: `Title ${xss}`,
        format: `image/${xss}`,
        claim_generator: `Gen ${xss}`,
        signature_info: {
          issuer: `Issuer ${xss}`,
          common_name: `CN ${xss}`,
          time: `2026-01-01${xss}`,
          alg: `Ps256${xss}`,
        },
        ingredients: [
          {
            title: `Ing ${xss}`,
            format: `fmt/${xss}`,
            relationship: `parentOf${xss}`,
            validation_status: [{ code: `err.${xss}`, explanation: `exp ${xss}` }],
          },
        ],
        assertions: [
          {
            label: 'c2pa.actions.v2',
            data: {
              actions: [
                {
                  action: `c2pa.custom.${xss}`,
                  softwareAgent: `Agent ${xss}`,
                  when: `2026-01-02${xss}`,
                  digitalSourceType: `http://example.com/${xss}`,
                  parameters: { [`k${xss}`]: `v${xss}` },
                },
              ],
            },
          },
        ],
      },
    },
  });

  const parsed = parseC2paProvenance(raw, { state: 'invalid' });
  const html = renderProvenanceHtml(parsed, { state: 'invalid', includeSearchAttrs: true });
  assert.equal(html.includes('<img'), false);
  assert.equal(html.includes('onerror=alert(1)>'), false);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('parses real bundled WASM C2PA samples with nested ingredients and actions', async () => {
  // 1. expired-credentials.png: nested OpenAI ChatGPT GPT-4o parent ingredient
  const expiredReport = verifyC2pa(await readSample('expired-credentials.png'), 'image/png');
  const expiredParsed = parseC2paProvenance(expiredReport.raw_json, {
    state: expiredReport.state,
    validationStatus: expiredReport.validation_status,
  });
  assert.ok(expiredParsed);
  assert.equal(expiredParsed.manifestCount, 2);
  assert.equal(expiredParsed.root.ingredients.length, 1);
  assert.equal(expiredParsed.root.ingredients[0].relationship, 'parentOf');
  assert.equal(expiredParsed.root.ingredients[0].claimGenerator, 'ChatGPT');
  assert.equal(expiredParsed.rootValidation.status, 'expired');
  assert.ok(expiredParsed.timeline.some((a) => a.action === 'c2pa.created'));
  assert.ok(expiredParsed.timeline.some((a) => a.softwareAgent === 'GPT-4o'));

  // 2. verified-ai-credentials.jpg: Adobe Firefly c2pa.actions.v2
  const fireflyReport = verifyC2pa(await readSample('verified-ai-credentials.jpg'), 'image/jpeg');
  const fireflyParsed = parseC2paProvenance(fireflyReport.raw_json, {
    state: fireflyReport.state,
    validationStatus: fireflyReport.validation_status,
  });
  assert.ok(fireflyParsed);
  assert.equal(fireflyParsed.signer?.issuer, 'Adobe Inc.');
  assert.equal(fireflyParsed.timeline[0]?.action, 'c2pa.created');
  assert.equal(fireflyParsed.timeline[0]?.softwareAgent, 'Adobe Firefly');
  assert.equal(fireflyParsed.timeline[0]?.digitalSourceType, 'trainedAlgorithmicMedia');

  // 3. signed-video.mp4: nested video ingredient
  const videoReport = verifyC2pa(await readSample('signed-video.mp4'), 'video/mp4');
  const videoParsed = parseC2paProvenance(videoReport.raw_json, {
    state: videoReport.state,
    validationStatus: videoReport.validation_status,
  });
  assert.ok(videoParsed);
  assert.equal(videoParsed.root.ingredients.length, 1);
  assert.equal(videoParsed.root.ingredients[0].title, 'My Title');
  assert.equal(videoParsed.root.ingredients[0].relationship, 'parentOf');
  assert.equal(videoParsed.root.ingredients[0].hasManifest, true);
});

test('normalizeDigitalSourceType strips IPTC URL prefix cleanly', () => {
  assert.equal(
    normalizeDigitalSourceType(
      'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
    ),
    'trainedAlgorithmicMedia',
  );
  assert.equal(normalizeDigitalSourceType('digitalCapture'), 'digitalCapture');
  assert.equal(normalizeDigitalSourceType(''), '');
});
