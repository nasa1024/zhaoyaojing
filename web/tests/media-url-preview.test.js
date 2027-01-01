import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_FETCH_TIMEOUT_MS,
  MediaUrlError,
  extractClipboardUrl,
  fetchRemoteMedia,
  parseAcceptAttribute,
  parseRemoteMediaUrl,
} from '../src/scripts/media-url.js';
import { createPreviewManager, renderMediaThumbHtml } from '../src/scripts/preview-manager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('parseRemoteMediaUrl accepts only https:// URLs and rejects unsafe schemes', () => {
  assert.equal(
    parseRemoteMediaUrl('  https://cdn.example.com/media/photo.png?w=100  '),
    'https://cdn.example.com/media/photo.png?w=100',
  );

  for (const insecure of [
    'http://example.com/photo.png',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'file:///etc/passwd',
    'blob:https://example.com/1234',
    'ftp://example.com/photo.png',
  ]) {
    assert.throws(
      () => parseRemoteMediaUrl(insecure),
      (err) => err instanceof MediaUrlError && err.code === 'insecure_scheme',
      `Expected insecure_scheme for ${insecure}`,
    );
  }

  for (const invalid of ['', '   ', 'not a url', '/relative/image.png', null]) {
    assert.throws(
      () => parseRemoteMediaUrl(invalid),
      (err) => err instanceof MediaUrlError && err.code === 'invalid_url',
      `Expected invalid_url for ${String(invalid)}`,
    );
  }
});

test('extractClipboardUrl extracts single https:// URLs and ignores other clipboard text', () => {
  const makeClip = (text) => ({ getData: (type) => (type === 'text/plain' ? text : '') });
  assert.equal(
    extractClipboardUrl(makeClip('  https://example.com/a.jpg  ')),
    'https://example.com/a.jpg',
  );
  assert.equal(extractClipboardUrl(makeClip('http://example.com/a.jpg')), null);
  assert.equal(extractClipboardUrl(makeClip('https://example.com/a.jpg extra text')), null);
  assert.equal(extractClipboardUrl(makeClip('hello world')), null);
  assert.equal(extractClipboardUrl(null), null);
});

test('fetchRemoteMedia enforces CORS mode, omits credentials, and returns a File', async () => {
  const calls = [];
  const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return new Response(bytes, {
      status: 200,
      headers: {
        'content-type': 'image/png',
        'content-length': String(bytes.byteLength),
      },
    });
  };

  const result = await fetchRemoteMedia('https://cdn.example.com/uploads/test-img.png', {
    fetchImpl,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.mode, 'cors');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(result.file.name, 'test-img.png');
  assert.equal(result.file.type, 'image/png');
  assert.equal(result.file.size, bytes.byteLength);
});

test('fetchRemoteMedia detects CORS TypeError and opaque responses', async () => {
  await assert.rejects(
    () =>
      fetchRemoteMedia('https://blocked.example.com/a.jpg', {
        fetchImpl: async () => {
          throw new TypeError('Failed to fetch');
        },
      }),
    (err) =>
      err instanceof MediaUrlError &&
      err.code === 'cors_blocked' &&
      err.url === 'https://blocked.example.com/a.jpg',
  );

  await assert.rejects(
    () =>
      fetchRemoteMedia('https://opaque.example.com/a.jpg', {
        fetchImpl: async () => ({ type: 'opaque', ok: false, status: 0 }),
      }),
    (err) => err instanceof MediaUrlError && err.code === 'cors_blocked',
  );
});

test('fetchRemoteMedia rejects unsupported MIME types and oversized payloads before allocating full buffers', async () => {
  let bodyRead = false;
  await assert.rejects(
    () =>
      fetchRemoteMedia('https://example.com/page', {
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          type: 'cors',
          url: 'https://example.com/page',
          headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
          body: {
            cancel: async () => {},
            getReader: () => {
              bodyRead = true;
              throw new Error('Should not read unsupported body');
            },
          },
        }),
      }),
    (err) => err instanceof MediaUrlError && err.code === 'unsupported_type',
  );
  assert.equal(bodyRead, false);

  // Content-Length over limit
  let oversizedRead = false;
  await assert.rejects(
    () =>
      fetchRemoteMedia('https://example.com/huge.png', {
        maxImageBytes: 100,
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          type: 'cors',
          url: 'https://example.com/huge.png',
          headers: new Headers({ 'content-type': 'image/png', 'content-length': '500' }),
          body: {
            cancel: async () => {},
            getReader: () => {
              oversizedRead = true;
              throw new Error('Should not read oversized body');
            },
          },
        }),
      }),
    (err) => err instanceof MediaUrlError && err.code === 'too_large',
  );
  assert.equal(oversizedRead, false);

  // Streaming body over limit without Content-Length
  let canceled = false;
  let pulls = 0;
  const stream = new ReadableStream({
    pull(controller) {
      pulls += 1;
      if (pulls <= 3) {
        controller.enqueue(new Uint8Array(60));
      } else {
        controller.close();
      }
    },
    cancel() {
      canceled = true;
    },
  });
  await assert.rejects(
    () =>
      fetchRemoteMedia('https://example.com/stream.png', {
        maxImageBytes: 100,
        fetchImpl: async () =>
          new Response(stream, {
            status: 200,
            headers: { 'content-type': 'image/png' },
          }),
      }),
    (err) => err instanceof MediaUrlError && err.code === 'too_large',
  );
  assert.equal(canceled, true);

  // Tool-specific accept enforcement (PNG-only rejects JPEG)
  const pngRules = parseAcceptAttribute('image/png,.png');
  await assert.rejects(
    () =>
      fetchRemoteMedia('https://example.com/photo.jpg', {
        ...pngRules,
        fetchImpl: async () =>
          new Response(new Uint8Array([1, 2, 3]), {
            status: 200,
            headers: { 'content-type': 'image/jpeg' },
          }),
      }),
    (err) => err instanceof MediaUrlError && err.code === 'unsupported_type',
  );
});

test('createPreviewManager tracks and revokes object URLs 1:1 across lifecycle transitions', () => {
  let seq = 0;
  const created = [];
  const revoked = [];
  const manager = createPreviewManager({
    createObjectURL: () => {
      const url = `blob:https://aicheck365.test/${++seq}`;
      created.push(url);
      return url;
    },
    revokeObjectURL: (url) => {
      revoked.push(url);
    },
  });

  const fileA = new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' });
  const fileB = new File([new Uint8Array([4, 5, 6])], 'b.mp4', { type: 'video/mp4' });
  const fileC = new File([new Uint8Array([7, 8, 9])], 'c.jpg', { type: 'image/jpeg' });

  const hA1 = manager.getOrCreate('a', fileA);
  const hA2 = manager.getOrCreate('a', fileA);
  assert.equal(hA1.url, hA2.url);
  assert.equal(hA1.kind, 'image');
  assert.equal(created.length, 1);

  manager.sync([
    { key: 'a', file: fileA },
    { key: 'b', file: fileB },
  ]);
  assert.equal(manager.size, 2);
  assert.equal(manager.get('b').kind, 'video');
  assert.equal(created.length, 2);
  assert.equal(revoked.length, 0);

  // Removing 'a' via sync revokes only 'a'
  manager.sync([{ key: 'b', file: fileB }]);
  assert.equal(manager.size, 1);
  assert.deepEqual(revoked, [hA1.url]);

  // Replacing 'b' with 'c' revokes 'b'
  const bUrl = manager.get('b').url;
  manager.getOrCreate('b', fileC);
  assert.deepEqual(revoked, [hA1.url, bUrl]);

  // Clearing revokes all remaining handles
  const cUrl = manager.get('b').url;
  manager.clear();
  assert.equal(manager.size, 0);
  assert.deepEqual(revoked, [hA1.url, bUrl, cUrl]);

  // renderMediaThumbHtml rejects non-blob URLs and renders safe video/image/audio markup
  assert.equal(renderMediaThumbHtml({ url: 'https://evil.example/x.png', kind: 'image' }), '');
  assert.match(
    renderMediaThumbHtml({ url: 'blob:https://aicheck365.test/99', kind: 'video' }),
    /<video[^>]+preload="metadata"[^>]+muted[^>]+playsinline/,
  );
  assert.match(
    renderMediaThumbHtml(
      { url: 'blob:https://aicheck365.test/100', kind: 'audio' },
      { controls: true, alt: 'clip.mp3' },
    ),
    /<audio[^>]+preload="metadata"[^>]+controls[^>]+aria-label="clip\.mp3"/,
  );
  assert.match(
    renderMediaThumbHtml({ url: 'blob:https://aicheck365.test/100', kind: 'audio' }),
    /<span[^>]+media-thumb--audio-badge/,
  );
});

test('fetchRemoteMedia supports MP3, WAV, and M4A URLs and enforces maxAudioBytes', async () => {
  const bytes = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00]);
  const res = await fetchRemoteMedia('https://cdn.example.com/audio/clip.mp3', {
    fetchImpl: async () =>
      new Response(bytes, {
        status: 200,
        headers: {
          'content-type': 'audio/mpeg',
          'content-length': String(bytes.byteLength),
        },
      }),
  });
  assert.equal(res.file.name, 'clip.mp3');
  assert.equal(res.file.type, 'audio/mpeg');

  await assert.rejects(
    () =>
      fetchRemoteMedia('https://cdn.example.com/audio/huge.wav', {
        maxAudioBytes: 4,
        fetchImpl: async () =>
          new Response(bytes, {
            status: 200,
            headers: {
              'content-type': 'audio/wav',
              'content-length': '1024',
            },
          }),
      }),
    (err) => err instanceof MediaUrlError && err.code === 'too_large',
  );

  const accept = parseAcceptAttribute('audio/mpeg,audio/wav,audio/mp4,.mp3,.wav,.m4a');
  assert.ok(accept.allowedMimes.has('audio/mpeg'));
  assert.ok(accept.allowedMimes.has('audio/wav'));
  assert.ok(accept.allowedMimes.has('audio/mp4'));
  assert.ok(accept.allowedExtensions.has('m4a'));
});

test('createPreviewManager detects audio kind and revokes audio blob URLs on clear', () => {
  const revoked = [];
  let seq = 0;
  const manager = createPreviewManager({
    createObjectURL: () => `blob:https://aicheck365.test/audio-${++seq}`,
    revokeObjectURL: (url) => revoked.push(url),
  });
  const mp3 = new File([new Uint8Array([1, 2, 3])], 'song.mp3', { type: 'audio/mpeg' });
  const m4a = new File([new Uint8Array([4, 5, 6])], 'voice.m4a', { type: '' });
  const h1 = manager.getOrCreate('k1', mp3);
  const h2 = manager.getOrCreate('k2', m4a);
  assert.equal(h1.kind, 'audio');
  assert.equal(h2.kind, 'audio');
  manager.clear();
  assert.deepEqual(revoked, [h1.url, h2.url]);
});

test('fetchRemoteMedia rejects with timeout on stalled response headers', async () => {
  assert.equal(DEFAULT_FETCH_TIMEOUT_MS, 25_000);
  let sawAbort = false;
  await assert.rejects(
    () =>
      fetchRemoteMedia('https://slow.example.com/header-stall.png', {
        timeoutMs: 30,
        fetchImpl: (_url, init) =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () => {
              sawAbort = true;
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            });
          }),
      }),
    (err) =>
      err instanceof MediaUrlError &&
      err.code === 'timeout' &&
      err.url === 'https://slow.example.com/header-stall.png' &&
      err.timeoutMs === 30,
  );
  assert.equal(sawAbort, true);
});

test('fetchRemoteMedia rejects with timeout on stalled stream chunk and cancels reader', async () => {
  let canceled = false;
  let pulls = 0;
  const stream = new ReadableStream({
    pull(controller) {
      pulls += 1;
      if (pulls === 1) {
        controller.enqueue(new Uint8Array([137, 80, 78, 71]));
        return;
      }
      // Stall indefinitely on the second chunk
      return new Promise(() => {});
    },
    cancel() {
      canceled = true;
    },
  });

  await assert.rejects(
    () =>
      fetchRemoteMedia('https://slow.example.com/stream-stall.png', {
        timeoutMs: 40,
        fetchImpl: async () =>
          new Response(stream, {
            status: 200,
            headers: { 'content-type': 'image/png' },
          }),
      }),
    (err) => err instanceof MediaUrlError && err.code === 'timeout',
  );
  assert.equal(canceled, true);
});

test('fetchRemoteMedia rejects with aborted when external AbortSignal aborts', async () => {
  // Already-aborted signal rejects before calling fetchImpl
  let fetchCalled = false;
  const preAborted = new AbortController();
  preAborted.abort();
  await assert.rejects(
    () =>
      fetchRemoteMedia('https://example.com/pre-aborted.png', {
        signal: preAborted.signal,
        timeoutMs: 5000,
        fetchImpl: async () => {
          fetchCalled = true;
          return new Response(new Uint8Array([1, 2, 3]), {
            status: 200,
            headers: { 'content-type': 'image/png' },
          });
        },
      }),
    (err) => err instanceof MediaUrlError && err.code === 'aborted',
  );
  assert.equal(fetchCalled, false);

  // External abort during pending headers rejects with 'aborted' (not 'timeout')
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 20);
  await assert.rejects(
    () =>
      fetchRemoteMedia('https://example.com/manual-cancel.png', {
        signal: controller.signal,
        timeoutMs: 5000,
        fetchImpl: () => new Promise(() => {}),
      }),
    (err) => err instanceof MediaUrlError && err.code === 'aborted',
  );

  // External abort during stalled stream cancels stream and rejects with 'aborted'
  let streamCanceled = false;
  const streamController = new AbortController();
  const stalledStream = new ReadableStream({
    pull() {
      return new Promise(() => {});
    },
    cancel() {
      streamCanceled = true;
    },
  });
  setTimeout(() => streamController.abort(), 20);
  await assert.rejects(
    () =>
      fetchRemoteMedia('https://example.com/stream-cancel.png', {
        signal: streamController.signal,
        timeoutMs: 5000,
        fetchImpl: async () =>
          new Response(stalledStream, {
            status: 200,
            headers: { 'content-type': 'image/png' },
          }),
      }),
    (err) => err instanceof MediaUrlError && err.code === 'aborted',
  );
  assert.equal(streamCanceled, true);
});

test('all supported locales provide non-empty cancel and URL timeout/cancelled labels', async () => {
  const i18nSource = await fs.readFile(path.join(__dirname, '../public/scripts/i18n.js'), 'utf8');
  const expectedI18nLocales = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR'];

  // Verify btn.cancel, status.url_timeout, and status.url_cancelled exist for all 9 locales
  const cancelMatches = i18nSource.match(/'btn\.cancel':\s*'[^']+'/g) || [];
  assert.ok(
    cancelMatches.length >= expectedI18nLocales.length,
    `Expected at least ${expectedI18nLocales.length} btn.cancel entries, found ${cancelMatches.length}`,
  );
  const timeoutMatches = i18nSource.match(/'status\.url_timeout':\s*\n?\s*'[^']+'/g) || [];
  assert.equal(timeoutMatches.length, expectedI18nLocales.length);
  const cancelledMatches = i18nSource.match(/'status\.url_cancelled':\s*\n?\s*'[^']+'/g) || [];
  assert.equal(cancelledMatches.length, expectedI18nLocales.length);

  // Verify all localized-tools/*.json files provide non-empty urlCancel, urlTimeout, urlCancelled
  const localizedDir = path.join(__dirname, '../src/data/localized-tools');
  const files = (await fs.readdir(localizedDir)).filter((name) => name.endsWith('.json'));
  assert.ok(files.length >= 6);
  for (const file of files) {
    const data = JSON.parse(await fs.readFile(path.join(localizedDir, file), 'utf8'));
    for (const key of ['urlCancel', 'urlTimeout', 'urlCancelled']) {
      assert.equal(typeof data.ui?.[key], 'string', `Missing ui.${key} in localized-tools/${file}`);
      assert.ok(data.ui[key].trim().length > 0, `Empty ui.${key} in localized-tools/${file}`);
    }
  }
});
