import { deriveEvidenceState } from './state.js';
import { announceStatus } from './status-announcer.js';
import { downloadBlob, ga } from '/scripts/client-helpers.js';

async function copyToClipboard(text) {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const CONCLUSION = {
  A: 'The file contains verifiable AI-origin provenance signals.',
  B: 'The file contains AI-related metadata that is not cryptographically signed.',
  C: 'No recognizable origin signals were found. This is not proof of human creation.',
  D: 'A provenance claim exists but could not be verified, or fields conflict.',
};
const CONCLUSION_KEY = {
  A: 'receipt.conclusion.a',
  B: 'receipt.conclusion.b',
  C: 'receipt.conclusion.c',
  D: 'receipt.conclusion.d',
};
const UNTRUSTED_CONCLUSION =
  'The C2PA signature matches the file, but the signer is not in the bundled C2PA Trust List. Signer identity cannot be confirmed.';
const HEURISTIC_CONCLUSION =
  'Only heuristic clues were found (file name, missing camera fields or image statistics). The file itself does not declare an AI origin.';
const EXPIRED_CONCLUSION =
  'The signature matches the file, but the signing certificate has expired. The provenance claim does not count as verified.';
const DISCLAIMER = 'This is a provenance reading, not a legal authenticity verdict.';
const DEFAULT_HEADER = 'AICheck365 — SIGNAL RECEIPT';
const DEFAULT_CITATION =
  'AICheck365 provenance reading of "{file}" ({checked}): state {state}. {disclaimer} — aicheck365.com';

const RECEIPT_FONT_STACK =
  '"JetBrains Mono", "SFMono-Regular", Consolas, Menlo, "Noto Sans CJK SC", "Noto Sans CJK TC", "Noto Sans CJK JP", "Noto Sans CJK KR", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Malgun Gothic", sans-serif, monospace';

// A summary opened from a share link is only as reliable as whoever wrote the
// link, so every export of it (PNG, JSON, text) has to say so by itself.
const SHARED_SOURCE = 'Share link, not verified by AICheck365';
const SHARED_NOTICE =
  'This summary was read from an editable share link. The file was not checked when this copy was exported. Check the original file to confirm it.';

function makeTranslator(translate) {
  if (typeof translate !== 'function') return (_key, fallback) => fallback;
  return (key, fallback) => {
    try {
      const value = translate(key, fallback);
      return value && value !== key ? value : fallback;
    } catch {
      return fallback;
    }
  };
}

// The only values a receipt is built from. A share link carries exactly these.
// `checkedAt` is the time of the detection in ms, not the time of the export.
function receiptFields(report, checkedAt) {
  const d = deriveEvidenceState(report);
  const prov = report.provenance || {};
  const m = prov.manifest || {};
  return {
    file: report.file_name || '',
    checked: new Date(Number.isFinite(checkedAt) ? checkedAt : Date.now())
      .toISOString()
      .slice(0, 10),
    state: d.state,
    sig: prov.state || 'unsigned',
    gen: m.claim_generator || '',
    dst: m.digital_source_type || '',
    origin: d.origin || '',
    signals: (report.signals || []).length,
    heuristic: d.state === 'B' && Boolean(d.heuristicOnly),
    expired: Boolean(d.certificateExpired),
  };
}

function modelFromFields(f, shared = false, translate) {
  const tr = shared ? (_key, fallback) => fallback : makeTranslator(translate);
  const untrusted = f.state === 'B' && f.sig === 'valid';
  let conclusion = tr(CONCLUSION_KEY[f.state], CONCLUSION[f.state]);
  if (untrusted) conclusion = tr('receipt.conclusion.untrusted', UNTRUSTED_CONCLUSION);
  if (f.heuristic) conclusion = tr('receipt.conclusion.heuristic', HEURISTIC_CONCLUSION);
  if (f.expired) conclusion = tr('receipt.conclusion.expired', EXPIRED_CONCLUSION);
  if (shared) conclusion = `According to the link: ${conclusion}`;
  const processing = shared
    ? 'Not checked here'
    : tr('receipt.processing.local', 'Local browser only');
  const signatureValue = f.expired
    ? tr('receipt.sig.expired', 'certificate expired')
    : f.sig === 'valid'
      ? tr('receipt.sig.valid', 'valid (untrusted)')
      : tr(`receipt.sig.${f.sig}`, f.sig);
  const disclaimer = shared
    ? `${SHARED_NOTICE} ${DISCLAIMER}`
    : tr('receipt.disclaimer', DISCLAIMER);
  const lines = [
    ...(shared ? [{ label: 'Source', value: SHARED_SOURCE }] : []),
    { label: tr('receipt.field.file', 'File'), value: f.file || '—' },
    // Spec §7 field order: File / Checked / Processing / signal statuses.
    // Kept in `lines` so it also appears in the text, PNG, and print receipts,
    // not only JSON/citation.
    { label: tr('receipt.field.checked', 'Checked'), value: f.checked },
    { label: tr('receipt.field.processing', 'Processing'), value: processing },
    { label: tr('receipt.field.state', 'Evidence State'), value: f.state },
    { label: tr('receipt.field.signature', 'Signature'), value: signatureValue },
    { label: tr('receipt.field.claim_generator', 'Claim Generator'), value: f.gen || '—' },
    { label: tr('receipt.field.source_type', 'AI Source Type'), value: f.dst || '—' },
    { label: tr('receipt.field.declared_origin', 'Declared Origin'), value: f.origin || '—' },
    { label: tr('receipt.field.signals', 'Signals'), value: String(f.signals) },
  ];
  const model = {
    file: f.file || '—',
    checked: f.checked,
    processing,
    ...(shared ? { source: 'share_link', verified: false } : {}),
    state: f.state,
    heuristicOnly: f.heuristic,
    certificateExpired: f.expired,
    lines,
    conclusion,
    disclaimer,
  };
  Object.defineProperty(model, 'untrustedSignature', { value: untrusted, enumerable: false });
  return model;
}

export function buildReceiptModel(report, second, third) {
  const translate =
    typeof second === 'function' ? second : typeof third === 'function' ? third : undefined;
  const checkedAt =
    typeof second === 'number' ? second : typeof third === 'number' ? third : undefined;
  return modelFromFields(receiptFields(report, checkedAt), false, translate);
}

const isSharedModel = (model) => model.source === 'share_link';

function receiptTitle(model, tr) {
  if (isSharedModel(model)) return 'AICheck365 — SHARED SUMMARY (NOT VERIFIED)';
  return tr('receipt.header', DEFAULT_HEADER);
}

// ─── Share link ───────────────────────────────────────────────────
// The summary travels in the URL fragment, which browsers never send to a
// server. Base.astro takes it out of the address bar before analytics loads.
// Never add metadata values, prompts or signal details here.
const SHARE_PREFIX = '#receipt=';
const SHARE_MAX_TOKEN = 2048;
const SHARE_MAX_SIGNALS = 999;
const SHARE_TEXT_LIMITS = { file: 80, gen: 100, origin: 60 };
const SHARE_SIGNATURES = ['trusted', 'valid', 'invalid', 'unsigned'];
const SHARE_SOURCE_TYPE = /^[\x21-\x7e]{1,160}$/;
// Ends a shortened text and replaces a source type that cannot be carried, so
// that lost evidence is not mistaken for missing evidence.
const SHARE_CUT = '…';

function shareText(value, limit) {
  // \p{C} drops control, zero-width, bidi-override and lone surrogate characters,
  // \p{DI} the remaining characters that are not displayed, such as U+034F.
  const chars = Array.from(
    String(value)
      .replace(/[\p{C}\p{Default_Ignorable_Code_Point}]/gu, '')
      .trim(),
  );
  return chars.length > limit
    ? `${chars.slice(0, limit - 1).join('')}${SHARE_CUT}`
    : chars.join('');
}

// Rejects impossible dates such as 2027-02-30, which Date would roll over.
function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

// Whether every field has a form that encodeShareReceipt() can write.
function hasShareForm(p) {
  if (p?.v !== 1 || !SHARE_SIGNATURES.includes(p.sig)) return false;
  // hasOwn alone would accept ["A"], because property keys become strings.
  if (typeof p.state !== 'string' || !Object.hasOwn(CONCLUSION, p.state)) return false;
  for (const [key, limit] of Object.entries(SHARE_TEXT_LIMITS)) {
    if (typeof p[key] !== 'string' || Array.from(p[key]).length > limit) return false;
  }
  if (typeof p.dst !== 'string') return false;
  if (p.dst && p.dst !== SHARE_CUT && !SHARE_SOURCE_TYPE.test(p.dst)) return false;
  if (typeof p.heuristic !== 'boolean' || typeof p.expired !== 'boolean') return false;
  if (!Number.isInteger(p.signals) || p.signals < 0 || p.signals > SHARE_MAX_SIGNALS) return false;
  return isCalendarDate(p.checked);
}

// Whether the engine and deriveEvidenceState() can produce these values together.
// State C may carry signals (confidence "none"), and state D from a bad signature
// may have none.
function isShareConsistent(p) {
  const { state, sig } = p;
  const trusted = sig === 'trusted';
  // A file without C2PA data has no manifest to read these from.
  if (sig === 'unsigned' && (p.gen || p.dst)) return false;
  if (sig === 'invalid' && state !== 'D') return false;
  if (p.expired && sig !== 'invalid') return false;

  // Same rule as for a real file: does the manifest name an AI source?
  const pointsToAi = deriveEvidenceState({
    provenance: { state: sig, manifest: { claim_generator: p.gen, digital_source_type: p.dst } },
  }).hasProvenanceAi;
  const manifestCut =
    p.dst === SHARE_CUT ||
    (p.gen.endsWith(SHARE_CUT) && Array.from(p.gen).length === SHARE_TEXT_LIMITS.gen);
  if (trusted && pointsToAi && state !== 'A' && state !== 'D') return false;
  if (state === 'A' && !(trusted && (pointsToAi || manifestCut))) return false;
  if (sig === 'valid' && pointsToAi && state !== 'B' && state !== 'D') return false;

  if (state === 'B' && p.signals < 1 && !(sig === 'valid' && (pointsToAi || manifestCut)))
    return false;
  // Without a bad signature, D needs a camera signal and an AI tool signal.
  if (state === 'D' && sig !== 'invalid' && p.signals < 2) return false;
  if (p.heuristic && state !== 'B') return false;
  // A declared origin always comes from a signal that is more than a heuristic.
  return !(p.origin && (state === 'C' || p.heuristic || p.signals < 1));
}

// Returns the fields as they will be displayed, or null. Consistency is checked on
// the cleaned texts: "Open<zero-width space>AI" must count as the "OpenAI" it shows.
function toShareable(payload) {
  if (!hasShareForm(payload)) return null;
  const fields = { ...payload };
  for (const [key, limit] of Object.entries(SHARE_TEXT_LIMITS)) {
    fields[key] = shareText(payload[key], limit);
  }
  return isShareConsistent(fields) ? fields : null;
}

// Returns '' if the summary cannot be shared, so nobody copies a link that
// decodeShareReceipt() would reject.
export function encodeShareReceipt(report, checkedAt) {
  const f = receiptFields(report, checkedAt);
  const payload = { v: 1, ...f };
  if (f.dst && !SHARE_SOURCE_TYPE.test(f.dst)) payload.dst = SHARE_CUT;
  for (const [key, limit] of Object.entries(SHARE_TEXT_LIMITS)) {
    payload[key] = shareText(f[key], limit);
  }
  if (!toShareable(payload)) return '';
  let binary = '';
  for (const byte of new TextEncoder().encode(JSON.stringify(payload))) {
    binary += String.fromCharCode(byte);
  }
  const token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  if (token.length > SHARE_MAX_TOKEN) return '';
  return `${window.location.origin}${window.location.pathname}${SHARE_PREFIX}${token}`;
}

// Anyone can write such a link, so only known fields in the expected form get
// through and the conclusion is always our own text. Returns null otherwise.
export function decodeShareReceipt(hash) {
  try {
    if (typeof hash !== 'string' || !hash.startsWith(SHARE_PREFIX)) return null;
    const token = hash.slice(SHARE_PREFIX.length);
    if (token.length > SHARE_MAX_TOKEN || !/^[\w-]+$/.test(token)) return null;
    const binary = atob(token.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const p = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    const fields = toShareable(p);
    return fields && modelFromFields(fields, true);
  } catch {
    return null;
  }
}

export function receiptToText(model, translate) {
  const shared = isSharedModel(model);
  const tr = shared ? (_key, fallback) => fallback : makeTranslator(translate);
  const header = receiptTitle(model, tr);
  const conclusionLabel = tr('receipt.section.conclusion', 'Conclusion');
  const disclaimerLabel = tr('receipt.section.disclaimer', 'Disclaimer');
  const body = model.lines.map((l) => `${l.label}: ${l.value}`).join('\n');
  return `${header}\n\n${body}\n\n${conclusionLabel}:\n${model.conclusion}\n\n${disclaimerLabel}:\n${model.disclaimer}\n\naicheck365.com`;
}

export function receiptToJSON(model) {
  return JSON.stringify({ tool: 'AICheck365', ...model }, null, 2);
}

export function receiptToCitation(model, translate) {
  const tr = makeTranslator(translate);
  const tpl = tr('receipt.citation', DEFAULT_CITATION);
  return tpl
    .replaceAll('{file}', String(model.file ?? '—'))
    .replaceAll('{checked}', String(model.checked ?? ''))
    .replaceAll('{state}', String(model.state ?? ''))
    .replaceAll('{disclaimer}', String(model.disclaimer ?? ''));
}

export function wrapCanvasText(ctx, text, maxWidth) {
  if (text == null) return [];
  const raw = String(text);
  if (!raw.trim()) return [];
  const lines = [];
  for (const paragraph of raw.split('\n')) {
    const trimmed = paragraph.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (current && ctx.measureText(`${current} ${word}`).width <= maxWidth) {
        current = `${current} ${word}`;
        continue;
      }
      if (current) {
        lines.push(current);
        current = '';
      }
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        for (const ch of word) {
          if (current && ctx.measureText(current + ch).width > maxWidth) {
            lines.push(current);
            current = ch;
          } else {
            current += ch;
          }
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export async function receiptToPngBlob(model, translate) {
  const shared = isSharedModel(model);
  const tr = shared ? (_key, fallback) => fallback : makeTranslator(translate);
  const headerText = receiptTitle(model, tr);
  const conclusionHeading = `${tr('receipt.section.conclusion', 'Conclusion')}:`;
  const headerFont = `700 22px ${RECEIPT_FONT_STACK}`;
  const bodyFont = `15px ${RECEIPT_FONT_STACK}`;
  const W = 720,
    pad = 32,
    lh = 30,
    maxWidth = W - pad * 2,
    sectionGap = Math.round(lh * 0.5),
    headerY = pad + 20;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  const ctx = canvas.getContext('2d');

  ctx.font = headerFont;
  const headerLines = wrapCanvasText(ctx, headerText, maxWidth);

  ctx.font = bodyFont;
  const fieldLines = (model.lines || []).flatMap((l) =>
    wrapCanvasText(ctx, `${l.label}: ${l.value}`, maxWidth),
  );
  const conclusionHeadingLines = wrapCanvasText(ctx, conclusionHeading, maxWidth);
  const conclusionLines = wrapCanvasText(ctx, model.conclusion, maxWidth);
  const disclaimerLines = wrapCanvasText(ctx, model.disclaimer, maxWidth);

  let layoutY = headerY + Math.max(headerLines.length, 1) * lh;
  let lastBaseline = headerY + Math.max(headerLines.length - 1, 0) * lh;
  if (fieldLines.length > 0) {
    lastBaseline = layoutY + (fieldLines.length - 1) * lh;
    layoutY += fieldLines.length * lh;
  }
  if (conclusionLines.length > 0) {
    layoutY += sectionGap;
    const headingCount = Math.max(conclusionHeadingLines.length, 1);
    lastBaseline = layoutY + (headingCount + conclusionLines.length - 1) * lh;
    layoutY += (headingCount + conclusionLines.length) * lh;
  }
  if (disclaimerLines.length > 0) {
    layoutY += sectionGap;
    lastBaseline = layoutY + (disclaimerLines.length - 1) * lh;
  }

  // Setting canvas.height resets the 2D context state, so all fill styles and
  // fonts are applied after resizing.
  canvas.height = Math.ceil(lastBaseline + pad + 4);

  ctx.fillStyle = '#151515';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = shared ? '#FFB020' : '#C8FF3D';
  ctx.font = headerFont;
  let y = headerY;
  for (const line of headerLines) {
    ctx.fillText(line, pad, y);
    y += lh;
  }

  ctx.fillStyle = '#ECE7DC';
  ctx.font = bodyFont;
  y = headerY + Math.max(headerLines.length, 1) * lh;
  for (const line of fieldLines) {
    ctx.fillText(line, pad, y);
    y += lh;
  }

  if (conclusionLines.length > 0) {
    y += sectionGap;
    ctx.fillStyle = '#C8FF3D';
    for (const line of conclusionHeadingLines) {
      ctx.fillText(line, pad, y);
      y += lh;
    }
    ctx.fillStyle = '#ECE7DC';
    for (const line of conclusionLines) {
      ctx.fillText(line, pad, y);
      y += lh;
    }
  }

  if (disclaimerLines.length > 0) {
    y += sectionGap;
    ctx.fillStyle = '#8B86A8';
    for (const line of disclaimerLines) {
      ctx.fillText(line, pad, y);
      y += lh;
    }
  }

  return await new Promise((res) => canvas.toBlob(res, 'image/png'));
}

export function mountReceipt(container, report, translate, checkedAt = Date.now()) {
  if (!container) return;
  // translate(key, fallback) is injected by render.js (the client i18n translator).
  // Falls back to the Chinese default copy when not provided.
  const tr = makeTranslator(translate);
  // An older cached i18n.js has no label for this button, so leave it out then.
  const shareLabel =
    typeof translate === 'function' ? tr('receipt.btn.share_link', '') : '复制分享链接';
  mountActions(container, buildReceiptModel(report, translate, checkedAt), tr, {
    translate,
    shareLabel,
    shareNote: tr('receipt.share_name_note', ''),
    shareUrl: () => encodeShareReceipt(report, checkedAt),
  });
}

// Export buttons for a summary opened from a share link.
export function mountSharedReceipt(container, model, translate) {
  if (!container) return;
  mountActions(container, model, makeTranslator(translate), {
    only: ['json', 'png', 'print'],
  });
}

let shareNoteCount = 0;

function mountActions(
  container,
  model,
  tr,
  { translate = undefined, shareLabel = '', shareNote = '', shareUrl = null, only = null } = {},
) {
  const wrap = document.createElement('div');
  wrap.className = 'receipt-actions';
  const buttons = [
    ['text', 'receipt.btn.text', '复制文字摘要'],
    ['cite', 'receipt.btn.cite', '复制引用格式'],
    ['json', 'receipt.btn.json', '下载 JSON'],
    ['png', 'receipt.btn.png', '下载 PNG'],
    ['print', 'receipt.btn.print', '打印 / PDF'],
  ].filter(([act]) => !only || only.includes(act));
  if (shareLabel && shareUrl) buttons.push(['share-link', 'receipt.btn.share_link', shareLabel]);
  wrap.innerHTML =
    buttons
      .map(([act, key, fb]) => {
        const label = tr(key, fb);
        return `<button type="button" data-act="${act}">${label}</button>`;
      })
      .join('') +
    `<span class="receipt-copy-status sr-only" role="status" aria-live="polite"></span>`;
  wrap.querySelectorAll('button[data-act]').forEach((btn) => {
    btn.dataset.label = btn.textContent || '';
  });
  const shareBtn = wrap.querySelector('[data-act="share-link"]');
  if (shareBtn && shareNote) {
    const note = document.createElement('p');
    note.className = 'receipt-share-note';
    // Batch results mount several receipts on one page.
    note.id = `receipt-share-note-${(shareNoteCount += 1)}`;
    note.textContent = shareNote;
    shareBtn.setAttribute('aria-describedby', note.id);
    shareBtn.after(note);
  }
  const liveStatus = wrap.querySelector('.receipt-copy-status');
  const timers = new WeakMap();
  const downloadName = isSharedModel(model) ? 'aicheck365-shared-summary' : 'aicheck365-receipt';

  function showCopyFeedback(btn, ok) {
    if (!btn) return;
    const prevTimer = timers.get(btn);
    if (prevTimer) window.clearTimeout(prevTimer);
    const original = btn.dataset.label || btn.textContent || '';
    const feedbackText = ok
      ? tr('receipt.copied', '已复制 ✓')
      : tr('receipt.copy_failed', '复制失败');
    btn.textContent = feedbackText;
    btn.classList.toggle('copied', ok);
    btn.classList.toggle('copy-failed', !ok);
    if (liveStatus) {
      liveStatus.textContent = '';
      liveStatus.textContent = feedbackText;
    }
    announceStatus('#status', feedbackText, { isError: !ok });
    const timer = window.setTimeout(() => {
      btn.textContent = original;
      btn.classList.remove('copied', 'copy-failed');
      timers.delete(btn);
    }, 2000);
    timers.set(btn, timer);
  }

  wrap.addEventListener('click', async (e) => {
    const btn = e.target?.closest?.('button[data-act]');
    const act = btn?.dataset?.act;
    if (!act) return;
    if (act === 'text') {
      const ok = await copyToClipboard(receiptToText(model, translate));
      showCopyFeedback(btn, ok);
      if (ok) ga('report_exported', { format: 'text' });
    } else if (act === 'cite') {
      const ok = await copyToClipboard(receiptToCitation(model, translate));
      showCopyFeedback(btn, ok);
      if (ok) ga('report_exported', { format: 'citation' });
    } else if (act === 'share-link') {
      const url = shareUrl();
      const ok = Boolean(url) && (await copyToClipboard(url));
      showCopyFeedback(btn, ok);
      if (ok) ga('report_exported', { format: 'share_link' });
    } else if (act === 'json') {
      downloadBlob(
        `${downloadName}.json`,
        new Blob([receiptToJSON(model)], { type: 'application/json' }),
      );
      ga('report_exported', { format: 'json' });
    } else if (act === 'png') {
      downloadBlob(`${downloadName}.png`, await receiptToPngBlob(model, translate));
      ga('report_exported', { format: 'png' });
    } else if (act === 'print') {
      window.print();
      ga('report_exported', { format: 'print' });
    }
  });
  container.innerHTML = '';
  container.appendChild(wrap);
}
