// ─── History module ───────────────────────────────────────────────
import { escapeHtml, labelForConfidence, timeAgo } from './format.js';

// ─── History storage ──────────────────────────────────────────────
const HISTORY_KEY = 'aicheck_history';
const HISTORY_ENABLED_KEY = 'aicheck_history_enabled';
const HISTORY_MAX = 10;

export function isHistoryEnabled() {
  try {
    const raw = localStorage.getItem(HISTORY_ENABLED_KEY);
    return raw !== 'false' && raw !== '0';
  } catch {
    return true;
  }
}

export function setHistoryEnabled(enabled) {
  try {
    localStorage.setItem(HISTORY_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {}
}

// Another tab can change the stored list at any time, so entries are looked up by
// id and never by their position on screen.
function findHistoryItem(id) {
  return loadHistoryRaw().find((item) => item.id === id) || null;
}

// Entries saved before ids existed get one the first time they are read. Time,
// size and name cannot tell them apart: files checked together may share all
// three. The ids are not random, so a second read finds the same ones even if
// the browser refused to store them. Returns whether anything changed.
function assignMissingIds(items) {
  const used = new Set();
  const pending = [];
  for (const item of items) {
    if (typeof item.id === 'string' && item.id && !used.has(item.id)) used.add(item.id);
    else pending.push(item);
  }
  for (const item of pending) {
    let n = 0;
    while (used.has(`legacy-${item.ts}-${n}`)) n += 1;
    item.id = `legacy-${item.ts}-${n}`;
    used.add(item.id);
  }
  return pending.length > 0;
}

export function isHistoryStorageKey(key) {
  // localStorage.clear() reports a null key.
  return key === null || key === HISTORY_KEY || key === HISTORY_ENABLED_KEY;
}

export function saveHistory(results) {
  if (!isHistoryEnabled()) return;
  const validResults = (results || []).filter((entry) => entry && !entry.error && entry.report);
  if (!validResults.length) return;
  const existing = loadHistoryRaw();
  const newItems = validResults.map(
    ({ file, report, rawReport, frameAnalysisFailed, checkedAt }) => ({
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`,
      name: file.name,
      size: file.size,
      confidence: report.overall_confidence || 'none',
      ai: report.ai_generated,
      signals: (report.signals || []).length,
      ts: checkedAt ?? Date.now(),
      report,
      ...(rawReport ? { rawReport } : {}),
      ...(frameAnalysisFailed ? { frameAnalysisFailed: true } : {}),
    }),
  );
  const merged = [...newItems, ...existing].slice(0, HISTORY_MAX);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(merged));
  } catch {}
}

export function loadHistoryRaw() {
  let items;
  try {
    items = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {}
  if (!Array.isArray(items)) return [];
  items = items.filter((item) => item && typeof item === 'object');
  if (assignMissingIds(items)) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
    } catch {}
  }
  return items;
}

function deleteHistoryItem(id) {
  const items = loadHistoryRaw();
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return;
  items.splice(index, 1);
  try {
    if (items.length) {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
    } else {
      localStorage.removeItem(HISTORY_KEY);
    }
  } catch {}
}

export function clearHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {}
}

// renderHistory needs t, emptyStateEl, reportEl, renderSingleReport from the
// caller context — accept them as parameters so history.js stays side-effect free.
// `rowActions` is a list of { act, content, labelKey, note }; `onRowAction` runs
// them. `note` is optional text shown above the list and tied to those buttons.
export function renderHistory(options) {
  const {
    historyListEl,
    emptyStateEl,
    reportEl,
    t,
    locale = 'en',
    renderSingleReport,
    localizeReport = null,
    clearBtnEl = null,
    exportBtnEls = [],
    announce = null,
    rowActions = [],
    onRowAction = null,
  } = options;
  if (!historyListEl) return;
  const items = loadHistoryRaw();
  const enabled = isHistoryEnabled();

  if (clearBtnEl) {
    clearBtnEl.disabled = items.length === 0;
  }
  exportBtnEls.forEach((btn) => {
    if (btn) btn.disabled = !items.some((item) => item?.report);
  });

  if (!items.length) {
    if (!enabled) {
      const pausedText =
        t?.('history.paused') ||
        'Local history recording is paused. New detections will not be saved in this browser.';
      historyListEl.innerHTML = `<p class="history-empty history-paused">${escapeHtml(pausedText)}</p>`;
    } else {
      const emptyText = t?.('history.empty') || 'No recent detections.';
      historyListEl.innerHTML = `<p class="history-empty">${escapeHtml(emptyText)}</p>`;
    }
    return;
  }

  const deleteTitle = t?.('history.delete') || 'Delete';
  const deleteTemplate = t?.('history.delete_item') || 'Delete {name}';
  const noteId = (act) => `history-note-${act}`;
  const notesHtml = items.some((item) => item?.report)
    ? rowActions
        .filter(({ note }) => note)
        .map(
          ({ act, note }) =>
            `<p class="history-note muted compact" id="${noteId(act)}">${escapeHtml(note)}</p>`,
        )
        .join('')
    : '';

  const rowsHtml = items
    .map((item) => {
      const key = escapeHtml(item.id);
      const deleteLabel = deleteTemplate.includes('{name}')
        ? deleteTemplate.replace('{name}', item.name || '')
        : `${deleteTitle} ${item.name || ''}`.trim();
      const actionsHtml = rowActions
        .map(({ act, content, labelKey, note }) => {
          const label = escapeHtml(t(labelKey).replace('{name}', () => item.name || ''));
          return `<button type="button" class="history-action history-${act}" data-history-key="${key}" data-history-act="${act}" aria-label="${label}" title="${label}"${note ? ` aria-describedby="${noteId(act)}"` : ''}>${content}</button>`;
        })
        .join('');
      return `
      <div class="history-row">
        <button type="button" class="history-item" data-history-key="${key}">
          <span class="badge ${escapeHtml(item.confidence)}">${escapeHtml(labelForConfidence(item.confidence, t))}</span>
          <span class="history-name">${escapeHtml(item.name)}</span>
          <span class="history-time">${escapeHtml(timeAgo(item.ts, locale, t))}</span>
        </button>
        ${actionsHtml && item.report ? `<div class="history-row-actions">${actionsHtml}</div>` : ''}
        <button
          type="button"
          class="history-delete"
          data-history-key="${key}"
          aria-label="${escapeHtml(deleteLabel)}"
          title="${escapeHtml(deleteTitle)}"
        >×</button>
      </div>
    `;
    })
    .join('');
  historyListEl.innerHTML = notesHtml + rowsHtml;

  historyListEl.querySelectorAll('.history-item').forEach((el) => {
    const openHistoryItem = async () => {
      const item = findHistoryItem(el.dataset.historyKey);
      if (!item?.report && !item?.rawReport) return;
      emptyStateEl.classList.add('hidden');
      reportEl.classList.remove('hidden');
      const frameAnalysisFailed = Boolean(item.frameAnalysisFailed);
      const resolvedReport =
        item.rawReport && typeof localizeReport === 'function'
          ? await localizeReport(item.rawReport, { frameAnalysisFailed })
          : item.report;
      renderSingleReport(resolvedReport, {
        mode: 'history',
        checkedAt: item.ts,
        rawReport: item.rawReport || null,
        frameAnalysisFailed,
      });
      reportEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (typeof announce === 'function') {
        const recalledTpl = t?.('history.recalled') || 'Loaded report for {name}.';
        const msg = recalledTpl.includes('{name}')
          ? recalledTpl.replace('{name}', item.name || '')
          : `${recalledTpl} ${item.name || ''}`.trim();
        announce(msg);
      }
    };
    el.addEventListener('click', openHistoryItem);
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        openHistoryItem();
      }
    });
  });

  historyListEl.querySelectorAll('[data-history-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = findHistoryItem(btn.dataset.historyKey);
      if (item?.report) onRowAction?.(btn.dataset.historyAct, item);
    });
  });

  historyListEl.querySelectorAll('.history-delete').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.historyKey;
      const targetItem = findHistoryItem(key);
      const position = [...historyListEl.querySelectorAll('.history-delete')].indexOf(btn);
      const wasFocused = document.activeElement === btn;
      deleteHistoryItem(key);
      renderHistory(options);
      if (typeof announce === 'function' && targetItem) {
        const deletedTpl = t?.('history.deleted') || 'Deleted {name} from history.';
        const msg = deletedTpl.includes('{name}')
          ? deletedTpl.replace('{name}', targetItem.name || '')
          : `${deletedTpl} ${targetItem.name || ''}`.trim();
        announce(msg);
      }
      if (wasFocused) {
        const remainingDeletes = historyListEl.querySelectorAll('.history-delete');
        if (remainingDeletes.length) {
          const nextIdx = Math.min(position, remainingDeletes.length - 1);
          remainingDeletes[nextIdx]?.focus();
        } else {
          document.getElementById('history-toggle')?.focus();
        }
      }
    });
  });
}
