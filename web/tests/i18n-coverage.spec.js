/**
 * i18n-coverage.spec.js
 *
 * Asserts that every critical i18n key added in Phase-1 (result page copy,
 * hero copy, nav.methodology) exists with a non-empty value in all 9 language
 * objects defined in /scripts/i18n.js.
 */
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

test('all 9 language objects contain every critical Phase-1 i18n key with a non-empty value', async ({
  page,
}) => {
  await page.goto('/');

  // Load i18n.js content and evaluate translations directly
  const scriptContent = await page.evaluate(async () => {
    const resp = await fetch('/scripts/i18n.js');
    return resp.text();
  });

  // Parse the translations object by executing the module in an isolated context
  const missing = await page.evaluate(
    ({ script, langs, keys }) => {
      // Create a blob URL from the script and dynamically import it
      // Since we cannot use dynamic import in page.evaluate directly,
      // extract the translations map using regex on the raw source.
      // We rely on the fact that each language key appears as 'lang': { ... }
      const missing = [];
      try {
        // Use Function constructor to capture translations from the module
        // Strip the import/export statements and grab the translations object
        const stripped = script
          .replace(/(^|[;}\n])\s*import(?:\s+|\s*(?=\{))[^;]*?\bfrom\s*['"][^'"]+['"]\s*;?/g, '$1')
          .replace(/^export\s+function\s+\w+[^}]*\{[\s\S]*?\n\}/gm, '')
          .replace(/(^|[;}\n])\s*export\s+(?=function\b|async\s+function\b|\{)/g, '$1')
          .replace(/^export\s+/gm, '');

        const fn = new Function(`
          ${stripped}
          return translations;
        `);
        const translations = fn();

        for (const lang of langs) {
          const obj = translations[lang];
          if (!obj) {
            missing.push({ lang, key: '__LANGUAGE_MISSING__' });
            continue;
          }
          for (const key of keys) {
            const val = obj[key];
            if (val === undefined || val === null || String(val).trim() === '') {
              missing.push({ lang, key });
            }
          }
        }
      } catch (e) {
        missing.push({ lang: 'ERROR', key: String(e) });
      }
      return missing;
    },
    { script: scriptContent, langs: LANGS, keys: CRITICAL_KEYS },
  );

  if (missing.length > 0) {
    const report = missing.map(({ lang, key }) => `  ${lang}: '${key}'`).join('\n');
    throw new Error(`Missing i18n keys detected:\n${report}`);
  }

  expect(missing).toHaveLength(0);
});
