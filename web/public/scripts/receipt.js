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

export function buildReceiptModel(report, translate) {
  const tr = makeTranslator(translate);
  const d = deriveEvidenceState(report);
  const prov = report.provenance || {};
  const m = prov.manifest || {};
  const checked = new Date().toISOString().slice(0, 10);
  const processing = tr('receipt.processing.local', 'Local browser only');
  let conclusion = tr(CONCLUSION_KEY[d.state], CONCLUSION[d.state]);
  if (d.state === 'B' && d.heuristicOnly) {
    conclusion = tr('receipt.conclusion.heuristic', HEURISTIC_CONCLUSION);
  }
  if (d.certificateExpired) {
    conclusion = tr('receipt.conclusion.expired', EXPIRED_CONCLUSION);
  }
  const rawSignature = prov.state || 'unsigned';
  const signatureValue = d.certificateExpired
    ? tr('receipt.sig.expired', 'certificate expired')
    : tr(`receipt.sig.${rawSignature}`, rawSignature);
  const disclaimer = tr('receipt.disclaimer', DISCLAIMER);
  const lines = [
    { label: tr('receipt.field.file', 'File'), value: report.file_name || '—' },
    // Spec §7 field order: File / Checked / Processing / signal statuses.
    // Kept in `lines` so it also appears in the text, PNG, and print receipts,
    // not only JSON/citation.
    { label: tr('receipt.field.checked', 'Checked'), value: checked },
    { label: tr('receipt.field.processing', 'Processing'), value: processing },
    { label: tr('receipt.field.state', 'Evidence State'), value: d.state },
    { label: tr('receipt.field.signature', 'Signature'), value: signatureValue },
    {
      label: tr('receipt.field.claim_generator', 'Claim Generator'),
      value: m.claim_generator || '—',
    },
    {
      label: tr('receipt.field.source_type', 'AI Source Type'),
      value: m.digital_source_type || '—',
    },
    { label: tr('receipt.field.declared_origin', 'Declared Origin'), value: d.origin || '—' },
    { label: tr('receipt.field.signals', 'Signals'), value: String((report.signals || []).length) },
  ];
  return {
    file: report.file_name || '—',
    checked,
    processing,
    state: d.state,
    lines,
    conclusion,
    disclaimer,
  };
}

export function receiptToText(model, translate) {
  const tr = makeTranslator(translate);
  const header = tr('receipt.header', DEFAULT_HEADER);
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
  const tr = makeTranslator(translate);
  const headerText = tr('receipt.header', DEFAULT_HEADER);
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

  ctx.fillStyle = '#C8FF3D';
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

export function mountReceipt(container, report, translate) {
  if (!container) return;
  // translate(key, fallback) is injected by render.js (the client i18n translator).
  // Falls back to the Chinese default copy when not provided.
  const tr = makeTranslator(translate);
  const model = buildReceiptModel(report, translate);
  const wrap = document.createElement('div');
  wrap.className = 'receipt-actions';
  const buttons = [
    ['text', 'receipt.btn.text', '复制文字摘要'],
    ['cite', 'receipt.btn.cite', '复制引用格式'],
    ['json', 'receipt.btn.json', '下载 JSON'],
    ['png', 'receipt.btn.png', '下载 PNG'],
    ['print', 'receipt.btn.print', '打印 / PDF'],
  ];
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
  const liveStatus = wrap.querySelector('.receipt-copy-status');
  const timers = new WeakMap();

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
    } else if (act === 'json') {
      downloadBlob(
        'aicheck365-receipt.json',
        new Blob([receiptToJSON(model)], { type: 'application/json' }),
      );
      ga('report_exported', { format: 'json' });
    } else if (act === 'png') {
      downloadBlob('aicheck365-receipt.png', await receiptToPngBlob(model, translate));
      ga('report_exported', { format: 'png' });
    } else if (act === 'print') {
      window.print();
      ga('report_exported', { format: 'print' });
    }
  });
  container.innerHTML = '';
  container.appendChild(wrap);
}
