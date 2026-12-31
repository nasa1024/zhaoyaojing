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

export function saveHistory(results) {
  if (!isHistoryEnabled()) return;
  const validResults = (results || []).filter((entry) => entry && !entry.error && entry.report);
  if (!validResults.length) return;
  const existing = loadHistoryRaw();
  const newItems = validResults.map(({ file, report, rawReport, frameAnalysisFailed }) => ({
    name: file.name,
    size: file.size,
    confidence: report.overall_confidence || 'none',
    ai: report.ai_generated,
    signals: (report.signals || []).length,
    ts: Date.now(),
    report,
    ...(rawReport ? { rawReport } : {}),
    ...(frameAnalysisFailed ? { frameAnalysisFailed: true } : {}),
  }));
  const merged = [...newItems, ...existing].slice(0, HISTORY_MAX);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(merged));
  } catch {}
}

export function loadHistoryRaw() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

export function deleteHistoryItem(index) {
  const items = loadHistoryRaw();
  if (!Number.isInteger(index) || index < 0 || index >= items.length) return;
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
export function renderHistory({
  historyListEl,
  emptyStateEl,
  reportEl,
  t,
  locale = 'en',
  renderSingleReport,
  localizeReport = null,
  clearBtnEl = null,
  announce = null,
}) {
  if (!historyListEl) return;
  const items = loadHistoryRaw();
  const enabled = isHistoryEnabled();

  if (clearBtnEl) {
    clearBtnEl.disabled = items.length === 0;
  }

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

  historyListEl.innerHTML = items
    .map((item, idx) => {
      const deleteLabel = deleteTemplate.includes('{name}')
        ? deleteTemplate.replace('{name}', item.name || '')
        : `${deleteTitle} ${item.name || ''}`.trim();
      return `
      <div class="history-row">
        <button type="button" class="history-item" data-idx="${idx}">
          <span class="badge ${escapeHtml(item.confidence)}">${escapeHtml(labelForConfidence(item.confidence, t))}</span>
          <span class="history-name">${escapeHtml(item.name)}</span>
          <span class="history-time">${escapeHtml(timeAgo(item.ts, locale, t))}</span>
        </button>
        <button
          type="button"
          class="history-delete"
          data-idx="${idx}"
          aria-label="${escapeHtml(deleteLabel)}"
          title="${escapeHtml(deleteTitle)}"
        >×</button>
      </div>
    `;
    })
    .join('');

  historyListEl.querySelectorAll('.history-item').forEach((el) => {
    const openHistoryItem = async () => {
      const idx = Number(el.dataset.idx);
      const item = loadHistoryRaw()[idx];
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

  historyListEl.querySelectorAll('.history-delete').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const targetItem = loadHistoryRaw()[idx];
      const wasFocused = document.activeElement === btn;
      deleteHistoryItem(idx);
      renderHistory({
        historyListEl,
        emptyStateEl,
        reportEl,
        t,
        locale,
        renderSingleReport,
        localizeReport,
        clearBtnEl,
        announce,
      });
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
          const nextIdx = Math.min(idx, remainingDeletes.length - 1);
          remainingDeletes[nextIdx]?.focus();
        } else {
          document.getElementById('history-toggle')?.focus();
        }
      }
    });
  });
}
