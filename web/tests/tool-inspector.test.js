import assert from 'node:assert/strict';
import test from 'node:test';

import { renderProvenanceRaw, safeHttpUrl } from '../src/scripts/tool-inspector.js';

test('safeHttpUrl allows only normalized http and https URLs', () => {
  assert.equal(safeHttpUrl('https://c2pa.org/specifications/'), 'https://c2pa.org/specifications/');
  assert.equal(safeHttpUrl('http://example.com/spec?a=1&b=2'), 'http://example.com/spec?a=1&b=2');
  assert.equal(safeHttpUrl('  HTTPS://EXAMPLE.COM/path  '), 'https://example.com/path');
});

test('safeHttpUrl rejects unsafe schemes, JUMBF URIs, and relative or malformed strings', () => {
  const rejected = [
    'javascript:void(0)',
    '   JaVaScRiPt:void(0) ',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://example.com/1234',
    'custom-scheme://evil.example/payload',
    'self#jumbf=/c2pa/urn:uuid:1234/c2pa.assertions/c2pa.hash.data',
    '/relative/path',
    '//evil.example/path',
    '',
    '   ',
    null,
    undefined,
    42,
  ];

  for (const input of rejected) {
    assert.equal(safeHttpUrl(input), null, `Expected null for ${JSON.stringify(input)}`);
  }
});

test('renderProvenanceRaw never emits anchor href for non-HTTP(S) validation URLs', () => {
  const report = {
    state: 'invalid',
    validation_status: [
      {
        code: 'ingredient.manifest.missing',
        url: 'javascript:void(0)',
        explanation: 'Ingredient manifest could not be resolved',
      },
      {
        code: 'ingredient.manifest.mixedCase',
        url: '   JaVaScRiPt:alert(1) ',
        explanation: 'Mixed-case javascript scheme',
      },
      {
        code: 'ingredient.manifest.data',
        url: 'data:text/html,<script>alert(1)</script>',
        explanation: 'Data URI payload',
      },
      {
        code: 'assertion.hashedURI.match',
        url: 'self#jumbf=/c2pa/urn:uuid:1234/c2pa.assertions/c2pa.hash.data',
        explanation: 'Internal JUMBF reference',
      },
      {
        code: 'spec.reference',
        url: 'https://c2pa.org/specifications/',
        explanation: 'External HTTPS reference',
      },
      {
        code: 'no.url',
        url: '   ',
        explanation: 'Blank URL should emit neither link nor code',
      },
    ],
  };

  const html = renderProvenanceRaw(report, {});

  // Must not contain any javascript:, data:, or self#jumbf anchor hrefs.
  assert.equal(html.match(/<a\s+[^>]*href="javascript:[^"]*"[^>]*>/i), null);
  assert.equal(html.match(/<a\s+[^>]*href="data:[^"]*"[^>]*>/i), null);
  assert.equal(html.match(/<a\s+[^>]*href="self#[^"]*"[^>]*>/i), null);

  // Every anchor href in the output must use http:// or https://.
  const hrefs = [...html.matchAll(/<a\s+[^>]*href="([^"]*)"/gi)].map((m) => m[1]);
  assert.deepEqual(hrefs, ['https://c2pa.org/specifications/']);

  // Validation codes and escaped non-HTTP(S) URLs are still rendered safely.
  assert.match(html, /ingredient\.manifest\.missing/);
  assert.match(html, /<code class="tool-raw-ref">javascript:void\(0\)<\/code>/);
  assert.match(html, /<code class="tool-raw-ref">JaVaScRiPt:alert\(1\)<\/code>/);
  assert.match(
    html,
    /<code class="tool-raw-ref">data:text\/html,&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/code>/,
  );
  assert.match(
    html,
    /<code class="tool-raw-ref">self#jumbf=\/c2pa\/urn:uuid:1234\/c2pa\.assertions\/c2pa\.hash\.data<\/code>/,
  );
  assert.equal(html.includes('<script>'), false);
});
