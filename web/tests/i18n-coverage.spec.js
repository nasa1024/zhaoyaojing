/**
 * i18n-coverage.spec.js
 *
 * Asserts that every critical i18n key added in Phase-1 (result page copy,
 * hero copy, nav.methodology) exists with a non-empty value in all 9 language
 * objects defined in /scripts/i18n.js.
 */
import { gzipSync } from 'node:zlib';
import { test, expect } from '@playwright/test';

const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR'];

const CRITICAL_KEYS = [
  // Share link and history export
  'receipt.btn.share_link',
  'receipt.share_name_note',
  'receipt.share_banner',
  'receipt.share_verify_cta',
  'history.export_csv',
  'history.export_json',
  'history.row.png',
  'history.row.json',
  'history.row.share',
  'history.exported',
  'history.export_failed',
  // Hero
  'hero.h1',
  'hero.lead',
  'hero.privacy',
  'hero.cta.primary',
  'hero.cta.secondary',
  // Nav
  'nav.methodology',
  // Result states
  'result.state.a',
  'result.state.b',
  'result.state.c',
  'result.state.d',
  'result.state.c.note',
  'result.state.d.note',
  // Evidence level
  'result.level',
  'result.level.a',
  'result.level.b',
  'result.level.c',
  'result.level.d',
  // Result sections
  'result.found',
  'result.notfound',
  'result.none',
  'result.allfound',
  'result.limits',
  'result.next',
  'result.clues',
  'result.clues.none',
  'result.expert',
  // Declared origin and heuristic-only results
  'result.origin',
  'result.origin.model',
  'result.origin.tool',
  'result.origin.scope',
  'result.origin.signature',
  'result.origin.field',
  'result.origin.scope.model_id',
  'result.origin.scope.backend',
  'result.origin.scope.series',
  'result.origin.scope.provider',
  'result.origin.scope.ai_only',
  'result.origin.signature.trusted',
  'result.origin.signature.valid',
  'result.origin.signature.valid_untrusted',
  'result.origin.signature.expired',
  'result.origin.signature.invalid',
  'result.heuristic',
  'result.heuristic.state',
  'result.heuristic.level',
  'result.heuristic.note',
  'result.expired.state',
  'result.expired.level',
  'result.expired.note',
  // SynthID Detector handoff
  'result.synthid.title',
  'result.synthid.partner',
  'result.synthid.hint',
  'result.synthid.none',
  'result.synthid.note',
  'result.synthid.cta',
  'result.synthid.guide',
  // Layers
  'layer.c2pa',
  'layer.png',
  'layer.mp4',
  // Next steps C/D (7 items)
  'next.c.0',
  'next.c.1',
  'next.c.2',
  'next.c.3',
  'next.c.4',
  'next.c.5',
  'next.c.6',
  // Next steps A/B (5 items)
  'next.ab.0',
  'next.ab.1',
  'next.ab.2',
  'next.ab.3',
  'next.ab.4',
  // Receipt export buttons (merged via RECEIPT_LABELS)
  'receipt.btn.text',
  'receipt.btn.cite',
  'receipt.btn.json',
  'receipt.btn.png',
  'receipt.btn.print',
  // Result related-reading + state-D conflict labels (merged via RESULT_LABELS)
  'result.related',
  'result.related.platform',
  'result.related.platforms',
  'result.related.guide',
  'result.related.methodology',
  'result.conflict',
  'result.conflict.signature',
  'result.conflict.fields',
  // Engine loader & inline retry controls
  'status.engine_load_failed',
  'status.analysis_failed',
  'status.sample_load_failed',
  'status.retry',
  'video.frame_failed_detail',
  'video.retry_frames',
  'image.watermark_failed_detail',
  // Paste, additive queue chips, and cancel controls
  'upload.zone.title',
  'upload.zone.paste_hint',
  'queue.remove_aria',
  'queue.clear_all',
  'btn.cancel',
  'status.cancelled',
  // Batch export, filter pills, and inline copy feedback
  'share.copy_failed',
  'batch.export_csv',
  'batch.export_json',
  'batch.visible_count',
  'batch.filter.label',
  'batch.filter.all',
  'batch.filter.ai',
  'batch.filter.none',
  'batch.filter.high',
  'batch.filter.medium',
  'batch.filter.low',
  'batch.filter.empty',
  'receipt.copied',
  'receipt.copy_failed',
  // Confidence badges & history controls
  'confidence.high',
  'confidence.medium',
  'confidence.low',
  'confidence.none',
  'history.save',
  'history.clear',
  'history.paused',
  'history.delete',
  'history.delete_item',
  'history.just_now',
  // Client-side URL fetch & live media previews
  'upload.url.label',
  'upload.url.placeholder',
  'upload.url.aria',
  'upload.url.button',
  'upload.url.loading',
  'status.url_fetching',
  'status.url_invalid',
  'status.url_https_only',
  'status.url_cors_blocked',
  'status.url_open_link',
  'status.url_http_error',
  'status.url_unsupported',
  'status.url_too_large',
  'preview.label',
  // C2PA provenance tree & action timeline
  'c2pa.prov.title',
  'c2pa.prov.signer',
  'c2pa.prov.tree',
  'c2pa.prov.timeline',
  'c2pa.prov.issuer',
  'c2pa.prov.signed_at',
  'c2pa.prov.generator',
  'c2pa.prov.source_type',
  'c2pa.prov.software_agent',
  'c2pa.prov.trust.trusted',
  'c2pa.prov.trust.valid',
  'c2pa.prov.trust.expired',
  'c2pa.prov.trust.invalid',
  'c2pa.prov.rel.parentOf',
  'c2pa.prov.rel.componentOf',
  'c2pa.prov.rel.inputTo',
  'c2pa.action.c2pa.created',
  'c2pa.action.c2pa.edited',
  'c2pa.action.c2pa.opened',
  'c2pa.source.trainedAlgorithmicMedia',
  // Localized receipt & batch copy export labels
  'receipt.header',
  'receipt.section.conclusion',
  'receipt.section.disclaimer',
  'receipt.field.file',
  'receipt.field.checked',
  'receipt.field.processing',
  'receipt.field.state',
  'receipt.field.signature',
  'receipt.field.claim_generator',
  'receipt.field.source_type',
  'receipt.field.declared_origin',
  'receipt.field.signals',
  'receipt.processing.local',
  'receipt.sig.trusted',
  'receipt.sig.valid',
  'receipt.sig.invalid',
  'receipt.sig.unsigned',
  'receipt.sig.expired',
  'receipt.conclusion.a',
  'receipt.conclusion.b',
  'receipt.conclusion.c',
  'receipt.conclusion.d',
  'receipt.conclusion.heuristic',
  'receipt.conclusion.expired',
  'receipt.disclaimer',
  'receipt.citation',
  'share.field.file',
  'share.field.result',
  'share.field.confidence',
  'share.field.declared_origin',
  'share.field.evidence',
  'share.field.signals',
  'share.result.ai',
  'share.result.none',
  'share.evidence.heuristic',
  'share.footer',
  // Upload rejection notices & batch error isolation
  'status.unsupported_files',
  'status.duplicate_files',
  'status.added_with_skips',
  'status.busy_drop',
  'status.batch_partial_failed',
  'status.batch_all_failed',
  'batch.failed',
  'batch.status_error',
  'batch.error_heading',
  // Video frame timeline & click-to-seek
  'video.timeline.title',
  'video.timeline.summary',
  'video.timeline.summary_clean',
  'video.timeline.status.clean',
  'video.timeline.status.flagged',
  'video.timeline.status.skipped',
  'video.timeline.seek_aria',
  'video.timeline.history_note',
  'video.timeline.skipped_notice',
  'video.timeline.run_frames',
  'video.timeline.running_frames',
];

test('all 9 locale JSON files contain every critical Phase-1 i18n key and maintain full key parity', async ({
  request,
}) => {
  const missing = [];
  const dicts = {};

  for (const lang of LANGS) {
    const resp = await request.get(`/scripts/i18n/${lang}.json`);
    expect(resp.status(), `Failed to fetch /scripts/i18n/${lang}.json`).toBe(200);
    const obj = await resp.json();
    dicts[lang] = obj;

    for (const key of CRITICAL_KEYS) {
      const val = obj[key];
      if (val === undefined || val === null || String(val).trim() === '') {
        missing.push({ lang, key });
      }
    }
  }

  const enKeys = Object.keys(dicts.en).sort();
  for (const lang of LANGS) {
    expect(Object.keys(dicts[lang]).sort(), `Key parity mismatch for ${lang}`).toEqual(enKeys);
  }

  if (missing.length > 0) {
    const report = missing.map(({ lang, key }) => `  ${lang}: '${key}'`).join('\n');
    throw new Error(`Missing i18n keys detected:\n${report}`);
  }

  expect(missing).toHaveLength(0);
});

test('i18n loader and per-locale JSON files stay within the initial transfer size budget', async ({
  request,
}) => {
  const loaderResp = await request.get('/scripts/i18n.js');
  expect(loaderResp.status()).toBe(200);
  const loaderBuf = await loaderResp.body();
  const loaderGzipBytes = gzipSync(loaderBuf, { level: 9 }).length;

  // Guard against bundling all 9 locales back into /scripts/i18n.js.
  expect(loaderBuf.length).toBeLessThan(10_000);
  expect(loaderGzipBytes).toBeLessThan(4_000);

  for (const lang of LANGS) {
    const localeResp = await request.get(`/scripts/i18n/${lang}.json`);
    expect(localeResp.status()).toBe(200);
    const localeBuf = await localeResp.body();
    const localeGzipBytes = gzipSync(localeBuf, { level: 9 }).length;
    const initialGzipTotal = loaderGzipBytes + localeGzipBytes;

    expect(
      initialGzipTotal,
      `Initial gzipped i18n transfer for ${lang} (${initialGzipTotal} bytes) exceeds 10,000-byte budget`,
    ).toBeLessThan(10_000);
  }
});

test('initial page loads fetch only the loader and active locale dictionary', async ({ page }) => {
  const cases = [
    { path: '/', expectedLocale: 'zh-CN' },
    { path: '/en/', expectedLocale: 'en' },
    { path: '/ja/', expectedLocale: 'ja' },
  ];

  for (const { path: routePath, expectedLocale } of cases) {
    const i18nRequests = [];
    const onRequest = (req) => {
      const pathname = new URL(req.url()).pathname;
      if (pathname === '/scripts/i18n.js' || pathname.startsWith('/scripts/i18n/')) {
        i18nRequests.push(pathname);
      }
    };
    page.on('request', onRequest);
    try {
      await page.goto(routePath, { waitUntil: 'networkidle' });
    } finally {
      page.off('request', onRequest);
    }

    expect(i18nRequests, routePath).toContain('/scripts/i18n.js');
    const localeRequests = i18nRequests.filter((p) => p.startsWith('/scripts/i18n/'));
    expect(localeRequests, routePath).toEqual([`/scripts/i18n/${expectedLocale}.json`]);

    // Verify dynamic year interpolation in footer.note without literal {year}
    const footerText = await page.locator('.footer-note').textContent();
    expect(footerText).toContain(String(new Date().getFullYear()));
    expect(footerText).not.toContain('{year}');
  }
});

test('setLang loads target locale on demand, updates DOM, and dispatches langchange', async ({
  page,
}) => {
  const localeRequests = [];
  page.on('request', (req) => {
    const pathname = new URL(req.url()).pathname;
    if (pathname.startsWith('/scripts/i18n/')) {
      localeRequests.push(pathname);
    }
  });

  await page.goto('/', { waitUntil: 'networkidle' });
  expect(localeRequests).toEqual(['/scripts/i18n/zh-CN.json']);

  const eventLang = await page.evaluate(async () => {
    const { name } = performance
      .getEntriesByType('resource')
      .find((entry) => new URL(entry.name).pathname === '/scripts/i18n.js');
    const i18n = await import(name);
    let dispatched = null;
    document.addEventListener('langchange', (event) => {
      dispatched = event.detail?.lang ?? null;
    });
    await i18n.setLang('ja');
    return dispatched;
  });

  expect(eventLang).toBe('ja');
  expect(localeRequests).toEqual(['/scripts/i18n/zh-CN.json', '/scripts/i18n/ja.json']);
  await expect(page.locator('[data-i18n="upload.button"]')).toHaveText('検出開始');
  const footerText = await page.locator('.footer-note').textContent();
  expect(footerText).toContain(String(new Date().getFullYear()));
  expect(footerText).not.toContain('{year}');
});
