// Runs the committed wasm engine (public/pkg, the build production serves) on
// real files, because src/web.rs only compiles for wasm.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { mock } from 'node:test';

import init, {
  analyzeMedia,
  inspectExifXmp,
  supportedMediaCapabilities,
  verifyC2pa,
} from '../public/pkg/aicheck.js';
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

function buildSyntheticWav({ channels, sampleRate, bitsPerSample, infoChunks = [], pcmSamples }) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const dataSize = pcmSamples.length * 2;
  const infoParts = [];
  if (infoChunks.length) {
    infoParts.push(Buffer.from('INFO', 'ascii'));
    for (const [key, value] of infoChunks) {
      const valBuf = Buffer.from(value, 'utf8');
      const paddedLen = (valBuf.length + 2) & ~1;
      const hdr = Buffer.alloc(8);
      hdr.write(key, 0, 4, 'ascii');
      hdr.writeUInt32LE(paddedLen, 4);
      const pad = Buffer.alloc(paddedLen - valBuf.length);
      infoParts.push(hdr, valBuf, pad);
    }
  }
  const infoBuf = Buffer.concat(infoParts);
  const listSize = infoBuf.length ? 8 + infoBuf.length : 0;
  const riffSize = 4 + 24 + listSize + 8 + dataSize;
  const parts = [];
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 4, 'ascii');
  riff.writeUInt32LE(riffSize, 4);
  riff.write('WAVE', 8, 4, 'ascii');
  parts.push(riff);

  const fmt = Buffer.alloc(24);
  fmt.write('fmt ', 0, 4, 'ascii');
  fmt.writeUInt32LE(16, 4);
  fmt.writeUInt16LE(1, 8);
  fmt.writeUInt16LE(channels, 10);
  fmt.writeUInt32LE(sampleRate, 12);
  fmt.writeUInt32LE(byteRate, 16);
  fmt.writeUInt16LE(blockAlign, 20);
  fmt.writeUInt16LE(bitsPerSample, 22);
  parts.push(fmt);

  if (infoBuf.length) {
    const listHdr = Buffer.alloc(8);
    listHdr.write('LIST', 0, 4, 'ascii');
    listHdr.writeUInt32LE(infoBuf.length, 4);
    parts.push(listHdr, infoBuf);
  }

  const dataHdr = Buffer.alloc(8);
  dataHdr.write('data', 0, 4, 'ascii');
  dataHdr.writeUInt32LE(dataSize, 4);
  const pcmBuf = Buffer.alloc(dataSize);
  for (let i = 0; i < pcmSamples.length; i++) pcmBuf.writeInt16LE(pcmSamples[i], i * 2);
  parts.push(dataHdr, pcmBuf);

  return new Uint8Array(Buffer.concat(parts));
}

function buildMp4Box(type, payload) {
  const hdr = Buffer.alloc(8);
  hdr.writeUInt32BE(8 + payload.length, 0);
  if (typeof type === 'string') hdr.write(type, 4, 4, 'latin1');
  else Buffer.from(type).copy(hdr, 4, 0, 4);
  return Buffer.concat([hdr, payload]);
}

function buildSyntheticM4a(toolValue) {
  const ftyp = buildMp4Box('ftyp', Buffer.concat([Buffer.from('M4A \0\0\0\0M4A isom', 'ascii')]));
  const dataPayload = Buffer.concat([
    Buffer.from([0, 0, 0, 1, 0, 0, 0, 0]),
    Buffer.from(toolValue, 'utf8'),
  ]);
  const dataBox = buildMp4Box('data', dataPayload);
  const tooBox = buildMp4Box([0xa9, 0x74, 0x6f, 0x6f], dataBox);
  const ilst = buildMp4Box('ilst', tooBox);
  const meta = buildMp4Box('meta', Buffer.concat([Buffer.alloc(4), ilst]));
  const udta = buildMp4Box('udta', meta);
  const moov = buildMp4Box('moov', udta);
  return new Uint8Array(Buffer.concat([ftyp, moov]));
}

test('supportedMediaCapabilities exposes audio media type, formats, and platforms', () => {
  const caps = supportedMediaCapabilities();
  assert.ok(caps.media_types.includes('audio'));
  for (const fmt of ['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/m4a']) {
    assert.ok(caps.supported_formats.includes(fmt), `missing format ${fmt}`);
  }
  for (const platform of ['Suno', 'Udio', 'ElevenLabs']) {
    assert.ok(caps.supported_platforms.includes(platform), `missing platform ${platform}`);
  }
});

test('analyzes Suno ID3 MP3 and ElevenLabs C2PA MP3 audio fixtures in WASM', async () => {
  const sunoReport = analyzeMedia(await fixture('ai_suno.mp3'), 'ai_suno.mp3');
  assert.equal(sunoReport.media_type, 'audio');
  assert.equal(sunoReport.mime_type, 'audio/mpeg');
  assert.equal(sunoReport.ai_generated, true);
  assert.ok(
    sunoReport.signals.some((s) => s.source === 'ID3' && s.tool === 'suno'),
    'expected ID3 suno signal',
  );

  const elevenReport = analyzeMedia(await fixture('ai_elevenlabs.mp3'), 'ai_elevenlabs.mp3');
  assert.equal(elevenReport.media_type, 'audio');
  assert.equal(elevenReport.mime_type, 'audio/mpeg');
  assert.equal(elevenReport.ai_generated, true);
  assert.ok(
    elevenReport.signals.some((s) => s.source === 'C2PA' && s.tool === 'elevenlabs'),
    'expected C2PA elevenlabs signal',
  );
  assert.notEqual(verifyC2pa(await fixture('ai_elevenlabs.mp3'), 'audio/mpeg').state, 'unsigned');
});

test('analyzes WAV RIFF INFO, mono 24 kHz TTS heuristic, and spectral cutoff in WASM', () => {
  const sampleRate = 24000;
  const pcmSamples = Array.from({ length: 8192 }, (_, i) =>
    Math.round(16000 * Math.sin((2 * Math.PI * 1000 * i) / sampleRate)),
  );
  const wav = buildSyntheticWav({
    channels: 1,
    sampleRate,
    bitsPerSample: 16,
    infoChunks: [['ISFT', 'ElevenLabs TTS']],
    pcmSamples,
  });

  const report = analyzeMedia(wav, 'voice.wav');
  assert.equal(report.media_type, 'audio');
  assert.equal(report.mime_type, 'audio/wav');
  assert.equal(report.ai_generated, true);
  assert.ok(
    report.signals.some((s) => s.source === 'WAV' && s.tool === 'elevenlabs'),
    'expected WAV ISFT elevenlabs signal',
  );
  assert.ok(
    report.signals.some((s) => s.source === 'WAV' && s.confidence === 'low'),
    'expected WAV mono 24kHz TTS heuristic signal',
  );
  assert.ok(
    report.signals.some((s) => s.source === 'SPEC'),
    'expected SPEC bandwidth cutoff signal',
  );
});

test('routes M4A audio through analyze_audio_report instead of video/mp4', () => {
  const m4a = buildSyntheticM4a('Suno AI');
  const report = analyzeMedia(m4a, 'track.m4a');
  assert.equal(report.media_type, 'audio');
  assert.equal(report.mime_type, 'audio/mp4');
  assert.equal(report.ai_generated, true);
  assert.ok(
    report.signals.some((s) => s.source === 'MP4' && s.tool === 'suno'),
    'expected MP4 container suno signal on M4A',
  );
});

function buildFtypBox(major, compat = []) {
  const parts = [Buffer.from(major, 'ascii'), Buffer.alloc(4)];
  for (const brand of compat) parts.push(Buffer.from(brand, 'ascii'));
  return buildMp4Box('ftyp', Buffer.concat(parts));
}

function buildMinimalPdfWithXmp(xmpXml) {
  const xmp = Buffer.from(xmpXml, 'utf8');
  const parts = [Buffer.from('%PDF-1.7\n', 'ascii')];
  let len = parts[0].length;
  const push = (strOrBuf) => {
    const buf = typeof strOrBuf === 'string' ? Buffer.from(strOrBuf, 'ascii') : strOrBuf;
    const off = len;
    parts.push(buf);
    len += buf.length;
    return off;
  };
  const off1 = push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Metadata 3 0 R >>\nendobj\n');
  const off2 = push('2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n');
  const off3 = push(`3 0 obj\n<< /Type /Metadata /Subtype /XML /Length ${xmp.length} >>\nstream\n`);
  push(xmp);
  push('\nendstream\nendobj\n');
  const xrefOffset = len;
  push('xref\n0 4\n0000000000 65535 f \n');
  push(`${String(off1).padStart(10, '0')} 00000 n \n`);
  push(`${String(off2).padStart(10, '0')} 00000 n \n`);
  push(`${String(off3).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  return new Uint8Array(Buffer.concat(parts));
}

test('supportedMediaCapabilities exposes AVIF, HEIC/HEIF, and PDF document formats', () => {
  const caps = supportedMediaCapabilities();
  assert.ok(caps.media_types.includes('document'));
  for (const fmt of ['image/avif', 'image/heif', 'image/heic', 'application/pdf']) {
    assert.ok(caps.supported_formats.includes(fmt), `missing format ${fmt}`);
  }
});

test('analyzes AVIF and HEIC/HEIF images without routing them to video/mp4', () => {
  const xmp =
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmp:CreatorTool="Adobe Firefly" iptcExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta>';

  const avif = new Uint8Array(
    Buffer.concat([buildFtypBox('avif', ['avif', 'mif1']), buildMp4Box('free', Buffer.from(xmp))]),
  );
  const avifReport = analyzeMedia(avif, 'sample.avif');
  assert.equal(avifReport.media_type, 'image');
  assert.equal(avifReport.mime_type, 'image/avif');
  assert.equal(avifReport.ai_generated, true);
  assert.ok(avifReport.signals.some((s) => s.source === 'XMP'));
  assert.equal(verifyC2pa(avif, 'image/avif').state, 'unsigned');

  const heic = new Uint8Array(
    Buffer.concat([buildFtypBox('heic', ['mif1', 'heic']), buildMp4Box('free', Buffer.from(xmp))]),
  );
  const heicReport = analyzeMedia(heic, 'IMG_0001.heic');
  assert.equal(heicReport.media_type, 'image');
  assert.equal(heicReport.mime_type, 'image/heif');
  assert.equal(heicReport.ai_generated, true);
  assert.ok(heicReport.signals.some((s) => s.source === 'XMP'));
  assert.equal(verifyC2pa(heic, 'image/heic').state, 'unsigned');

  // Inspect EXIF/XMP works on AVIF and HEIC too.
  const exifReport = inspectExifXmp(heic);
  assert.equal(exifReport.mime_type, 'image/heif');
  assert.ok(exifReport.fields.some((f) => f.source === 'XMP' && f.value.includes('Adobe Firefly')));
});

test('analyzes PDF documents for XMP, filename heuristics, and C2PA provenance in WASM', () => {
  const xmp =
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmp:CreatorTool="Adobe Firefly" iptcExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta>';
  const pdf = buildMinimalPdfWithXmp(xmp);

  const report = analyzeMedia(pdf, 'midjourney_deck.pdf');
  assert.equal(report.media_type, 'document');
  assert.equal(report.mime_type, 'application/pdf');
  assert.equal(report.ai_generated, true);
  assert.equal(report.provenance.state, 'unsigned');
  assert.ok(report.signals.some((s) => s.source === 'XMP'));
  assert.ok(report.signals.some((s) => s.source === 'FILE' && s.tool === 'midjourney'));
  assert.equal(verifyC2pa(pdf, 'application/pdf').state, 'unsigned');
});
