import { deriveEvidenceState } from './state.js';

// Revoke object URLs a while after the download click so slow disks/browsers
// have time to start the download before the blob is freed.
const OBJECT_URL_TTL_MS = 30_000;

function ga(name, params) {
  if (typeof window.gtag === 'function') window.gtag('event', name, params);
}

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
const HEURISTIC_CONCLUSION =
  'Only heuristic clues were found (file name, missing camera fields or image statistics). The file itself does not declare an AI origin.';
const EXPIRED_CONCLUSION =
  'The signature matches the file, but the signing certificate has expired. The provenance claim does not count as verified.';
const DISCLAIMER = 'This is a provenance reading, not a legal authenticity verdict.';

export function buildReceiptModel(report) {
  const d = deriveEvidenceState(report);
  const prov = report.provenance || {};
  const m = prov.manifest || {};
  const checked = new Date().toISOString().slice(0, 10);
  let conclusion = CONCLUSION[d.state];
  if (d.state === 'B' && d.heuristicOnly) conclusion = HEURISTIC_CONCLUSION;
  if (d.certificateExpired) conclusion = EXPIRED_CONCLUSION;
  const lines = [
    { label: 'File', value: report.file_name || '—' },
    // Spec §7 field order: File / Checked / Processing / signal statuses.
    // Kept in `lines` so it also appears in the text, PNG, and print receipts,
    // not only JSON/citation.
    { label: 'Checked', value: checked },
    { label: 'Processing', value: 'Local browser only' },
    { label: 'Evidence State', value: d.state },
    {
      label: 'Signature',
      value: d.certificateExpired ? 'certificate expired' : prov.state || 'unsigned',
    },
    { label: 'Claim Generator', value: m.claim_generator || '—' },
    { label: 'AI Source Type', value: m.digital_source_type || '—' },
    { label: 'Declared Origin', value: d.origin || '—' },
    { label: 'Signals', value: String((report.signals || []).length) },
  ];
  return {
    file: report.file_name || '—',
    checked,
    processing: 'Local browser only',
    state: d.state,
    lines,
    conclusion,
    disclaimer: DISCLAIMER,
  };
}

export function receiptToText(model) {
  const body = model.lines.map((l) => `${l.label}: ${l.value}`).join('\n');
  return `AICheck365 — SIGNAL RECEIPT\n\n${body}\n\nConclusion:\n${model.conclusion}\n\nDisclaimer:\n${model.disclaimer}\n\naicheck365.com`;
}

export function receiptToJSON(model) {
  return JSON.stringify({ tool: 'AICheck365', ...model }, null, 2);
}

export function receiptToCitation(model) {
  return `AICheck365 provenance reading of "${model.file}" (${model.checked}): state ${model.state}. ${model.disclaimer} — aicheck365.com`;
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

export async function receiptToPngBlob(model) {
  const W = 720,
    pad = 32,
    lh = 30,
    maxWidth = W - pad * 2,
    sectionGap = Math.round(lh * 0.5),
    headerY = pad + 20;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  const ctx = canvas.getContext('2d');
  ctx.font = '15px monospace';

  const fieldLines = (model.lines || []).flatMap((l) =>
    wrapCanvasText(ctx, `${l.label}: ${l.value}`, maxWidth),
  );
  const conclusionLines = wrapCanvasText(ctx, model.conclusion, maxWidth);
  const disclaimerLines = wrapCanvasText(ctx, model.disclaimer, maxWidth);

  let layoutY = headerY + lh;
  let lastBaseline = headerY;
  if (fieldLines.length > 0) {
    lastBaseline = layoutY + (fieldLines.length - 1) * lh;
    layoutY += fieldLines.length * lh;
  }
  if (conclusionLines.length > 0) {
    layoutY += sectionGap;
    lastBaseline = layoutY + conclusionLines.length * lh;
    layoutY += (1 + conclusionLines.length) * lh;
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
  ctx.font = '700 22px monospace';
  ctx.fillText('AICheck365 — SIGNAL RECEIPT', pad, headerY);

  ctx.fillStyle = '#ECE7DC';
  ctx.font = '15px monospace';
  let y = headerY + lh;
  for (const line of fieldLines) {
    ctx.fillText(line, pad, y);
    y += lh;
  }

  if (conclusionLines.length > 0) {
    y += sectionGap;
    ctx.fillStyle = '#C8FF3D';
    ctx.fillText('Conclusion:', pad, y);
    y += lh;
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

function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_TTL_MS);
}

export function mountReceipt(container, report, translate) {
  if (!container) return;
  // translate(key, fallback) is injected by render.js (the client i18n translator).
  // Falls back to the Chinese default copy when not provided.
  const tr = typeof translate === 'function' ? translate : (_k, fb) => fb;
  const model = buildReceiptModel(report);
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
      const ok = await copyToClipboard(receiptToText(model));
      showCopyFeedback(btn, ok);
      if (ok) ga('report_exported', { format: 'text' });
    } else if (act === 'cite') {
      const ok = await copyToClipboard(receiptToCitation(model));
      showCopyFeedback(btn, ok);
      if (ok) ga('report_exported', { format: 'citation' });
    } else if (act === 'json') {
      download(
        'aicheck365-receipt.json',
        new Blob([receiptToJSON(model)], { type: 'application/json' }),
      );
      ga('report_exported', { format: 'json' });
    } else if (act === 'png') {
      download('aicheck365-receipt.png', await receiptToPngBlob(model));
      ga('report_exported', { format: 'png' });
    } else if (act === 'print') {
      window.print();
      ga('report_exported', { format: 'print' });
    }
  });
  container.innerHTML = '';
  container.appendChild(wrap);
}
