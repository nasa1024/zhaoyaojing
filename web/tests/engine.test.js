// Runs the committed wasm engine (public/pkg, the build production serves) on
// real files, because src/web.rs only compiles for wasm.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { mock } from 'node:test';

import init, { analyzeMedia, inspectExifXmp, verifyC2pa } from '../public/pkg/aicheck.js';
import { deriveEvidenceState } from '../public/scripts/state.js';

// The engine reads the clock from JS. The signing certificates in the fixtures
// expire from 2027 on.
mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 1) });

const read = async (path) => new Uint8Array(await readFile(new URL(path, import.meta.url)));
await init({ module_or_path: await read('../public/pkg/aicheck_bg.wasm') });

const fixture = (name) => read(`../../tests/fixtures/${name}`);
const sample = (name) => read(`../public/samples/${name}`);

test('reports the model a signed file declares, whatever its extension', async () => {
  const seedream = await fixture('attr_seedream_5_0_lite_jpeg_named.png');
  const report = analyzeMedia(seedream, 'seedream.png');
  assert.equal(report.evidence_level, 'declared');
  assert.equal(report.attribution.scope, 'model_id');
  assert.equal(report.attribution.model, 'doubao-seedream-5-0');
  assert.equal(report.attribution.product_alias, 'Seedream 5.0 Lite');
  assert.equal(report.attribution.c2pa_validation, 'valid_untrusted');
  // The tools page passes the type guessed from the file name.
  assert.equal(verifyC2pa(seedream, 'image/png').state, 'valid');

  const openai = analyzeMedia(await fixture('attr_gpt_image_2.png'), 'a.png');
  assert.equal(openai.attribution.model, 'gpt-image-2');
  assert.equal(openai.provenance.manifest.model, 'gpt-image-2');
  assert.equal(openai.provenance.manifest.claim_generator, 'OpenAI Media Service API');
});

test('names the vendor behind an AIGC label', async () => {
  for (const [name, tool, field] of [
    ['attr_minimax_h3_image.jpeg', 'minimax', 'EXIF.UserComment.AIGC.ContentProducer'],
    ['attr_qwen_image_3_0_pro.png', 'qwen/wan', 'XMP.TC260.AIGC.ContentProducer'],
  ]) {
    const { attribution } = analyzeMedia(await fixture(name), 'a');
    assert.equal(attribution.tool, tool);
    assert.equal(attribution.evidence_field, field);
  }
});

test('ignores tool names in the media data of a signed video that is not AI', async () => {
  const signed = Buffer.from(await sample('signed-video.mp4'));
  const media = Buffer.from('....wan....veo....sora....kling....trainedAlgorithmicMedia....');
  const box = Buffer.alloc(8);
  box.writeUInt32BE(media.length + 8);
  box.write('free', 4);
  const ftypEnd = signed.readUInt32BE(0);
  const file = Buffer.concat([signed.subarray(0, ftypEnd), box, media, signed.subarray(ftypEnd)]);

  const report = analyzeMedia(new Uint8Array(file), 'clip.mp4');
  assert.notEqual(report.provenance.state, 'unsigned');
  assert.deepEqual(report.signals, []);
  assert.equal(report.evidence_level, 'none');
});

test('matches tool names in file names as whole words, as a heuristic', async () => {
  const photo = await sample('plain-photo.jpg');
  for (const name of ['taiwan-trip.jpg', 'sparkling.jpg', 'individual.jpg', 'pikachu.jpg'])
    assert.deepEqual(analyzeMedia(photo, name).signals, [], name);

  for (const [name, tool] of [
    ['wan2.6-t2v.jpg', 'wan'],
    ['KlingAI_0001.jpg', 'kling'],
    ['Gemini_Generated_Image_x1.jpg', 'gemini'],
    ['midjourneyv7.jpg', 'midjourney'],
  ]) {
    const report = analyzeMedia(photo, name);
    assert.equal(report.signals[0]?.tool, tool, name);
    assert.equal(report.evidence_level, 'heuristic', name);
    assert.equal(report.attribution, undefined, name);
  }
});

test('keeps the declared model when only the certificate has expired', async (t) => {
  mock.timers.setTime(Date.UTC(2029, 0, 1));
  t.after(() => mock.timers.setTime(Date.UTC(2026, 11, 1)));
  for (const [name, model] of [
    ['attr_seedream_5_0_lite_jpeg_named.png', 'doubao-seedream-5-0'],
    ['attr_gpt_image_2.png', 'gpt-image-2'],
  ]) {
    const bytes = await fixture(name);
    const intact = analyzeMedia(bytes, 'a');
    assert.equal(intact.provenance.state, 'invalid', name);
    assert.equal(intact.attribution.c2pa_validation, 'expired', name);
    assert.equal(intact.attribution.model, model);
    assert.equal(deriveEvidenceState(intact).certificateExpired, true, name);

    bytes[bytes.length - 2000] ^= 1; // image data
    const changed = analyzeMedia(bytes, 'a');
    assert.equal(changed.attribution.c2pa_validation, 'invalid', name);
    assert.equal(changed.attribution.model, undefined, name);
    assert.equal(deriveEvidenceState(changed).certificateExpired, false, name);
  }
});

test('inspectExifXmp handles multi-byte Unicode whitespace before XMP attributes', () => {
  const xml =
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">' +
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description\u00A0x="1"\u3000xmp:CreatorTool="UnicodeSpaceTest"\u00A0="skip"/>' +
    '</rdf:RDF></x:xmpmeta>';
  const header = Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'utf8');
  const payload = Buffer.concat([header, Buffer.from(xml, 'utf8')]);
  const app1Len = payload.length + 2;
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff]),
    payload,
    Buffer.from([0xff, 0xd9]),
  ]);

  const report = inspectExifXmp(new Uint8Array(jpeg));
  assert.ok(Array.isArray(report.fields));
  assert.ok(
    report.fields.some((f) => f.source === 'XMP' && f.key === 'x' && f.value === '1'),
    'expected XMP attribute x to be extracted',
  );
  assert.ok(
    report.fields.some(
      (f) => f.source === 'XMP' && f.key === 'xmp:CreatorTool' && f.value === 'UnicodeSpaceTest',
    ),
    'expected XMP attribute xmp:CreatorTool to be extracted',
  );
});
