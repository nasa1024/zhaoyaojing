import {
  ensureWasm,
  terminateWasmWorker,
  getFfmpeg,
  terminateFfmpeg,
  EngineLoadError,
} from './engine-loader.js';
import {
  saveHistory,
  renderHistory,
  isHistoryEnabled,
  setHistoryEnabled,
  clearHistory,
  loadHistoryRaw,
  isHistoryStorageKey,
} from './history.js';
import { escapeHtml, labelForConfidence } from './format.js';
import { ga } from './analytics.js';
import {
  BATCH_FILTERS,
  matchesBatchFilter,
  filterBatchResults,
  buildBatchCsv,
  buildBatchJson,
  downloadBlob,
} from './batch-export.js';
import {
  fetchRemoteMedia,
  extractClipboardUrl,
  isEditableElement,
  MediaUrlError,
} from './media-url.js';
import {
  createPreviewManager,
  bindPageHideCleanup,
  renderMediaThumbHtml,
} from './preview-manager.js';
import { runWithFocusHandoff } from './focus-handoff.js';
import { publicScriptUrl } from '../config/public-scripts.js';

const i18nModuleUrl = publicScriptUrl('i18n.js');
const renderModuleUrl = publicScriptUrl('render.js');
const stateModuleUrl = publicScriptUrl('state.js');
const announcerModuleUrl = publicScriptUrl('status-announcer.js');
const receiptModuleUrl = publicScriptUrl('receipt.js');
const [
  { t, applyI18n, getCurrentLang },
  { renderResult, renderSharedReceipt, setTranslator },
  { deriveEvidenceState },
  { announceStatus },
] = await Promise.all([
  import(/* @vite-ignore */ i18nModuleUrl),
  import(/* @vite-ignore */ renderModuleUrl),
  import(/* @vite-ignore */ stateModuleUrl),
  import(/* @vite-ignore */ announcerModuleUrl),
]);
setTranslator(t);

// Script URLs are versioned, but while a deploy is spreading a server can still
// answer with the previous i18n.js. Without the new labels the row actions stay
// hidden instead of showing keys.
const HAS_HISTORY_EXPORT_LABELS = t('history.exported') !== 'history.exported';
const HISTORY_ROW_ACTIONS = [
  { act: 'export-png', content: 'PNG', labelKey: 'history.row.png' },
  { act: 'export-json', content: 'JSON', labelKey: 'history.row.json' },
  {
    act: 'share-link',
    content:
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
    labelKey: 'history.row.share',
    noteKey: 'receipt.share_name_note',
  },
];

const ACCEPTED_MEDIA_FORMATS =
  'JPEG, PNG, WebP, GIF, BMP, TIFF, MP4, MOV, M4V, WebM, AVI, MP3, WAV, M4A';

function extractErrorMessage(error) {
  if (typeof error === 'string') return error.trim();
  if (typeof error?.message === 'string') return error.message.trim();
  return '';
}

async function localizeEngineError(error) {
  const raw = extractErrorMessage(error);
  if (!raw || raw === 'WASM worker execution failed.') {
    return t('status.analysis_failed');
  }
  const lang = getCurrentLang();
  if (lang.startsWith('zh')) return raw;
  try {
    return (await import('./engine-messages.js')).translateInspectorText(raw, lang);
  } catch (err) {
    console.warn('Error translation unavailable', err);
    return raw;
  }
}

function formatFileNameList(files, maxNames = 3) {
  const names = files.map((file) => file?.name || 'unnamed').filter(Boolean);
  if (names.length <= maxNames) return names.join(', ');
  return `${names.slice(0, maxNames).join(', ')} +${names.length - maxNames}`;
}

function fillTemplate(template, vars) {
  let out = String(template || '');
  for (const [key, value] of Object.entries(vars)) {
    out = out.replaceAll(`{${key}}`, String(value ?? ''));
  }
  return out;
}

// The translation table is only needed once a report exists, so it stays out of
// the initial bundle. A failed load falls back to the engine's own wording.
async function localizeEngineReport(report) {
  const lang = getCurrentLang();
  if (lang === 'zh-CN') return report;
  try {
    return (await import('./engine-messages.js')).localizeReport(report, lang);
  } catch (error) {
    console.warn('Report translation unavailable', error);
    return report;
  }
}

export function initDetector() {
  // ─── DOM refs ────────────────────────────────────────────────────
  const fileInput = document.querySelector('#file-input');
  const analyzeBtn = document.querySelector('#analyze-btn');
  const cancelBtn = document.querySelector('#cancel-btn');
  const statusEl = document.querySelector('#status');
  const reportEl = document.querySelector('#report');
  const emptyStateEl = document.querySelector('#empty-state');
  const fileMetaEl = document.querySelector('#file-meta');
  const uploadZoneEl = document.querySelector('#upload-zone');
  const urlFormEl = document.querySelector('#url-fetch-form');
  const urlInputEl = document.querySelector('#url-input');
  const urlLoadBtn = document.querySelector('#url-load-btn');
  const historyListEl = document.querySelector('#history-list');
  const historyToggleEl = document.querySelector('#history-toggle');
  const historyClearEl = document.querySelector('#history-clear');
  const historyCsvEl = document.querySelector('#history-export-csv');
  const historyJsonEl = document.querySelector('#history-export-json');
  const expertModeEl = document.getElementById('expert-mode');

  let wasmApi = null;
  let selectedFiles = [];
  let isAnalyzing = false;
  let isFetchingUrl = false;
  let activeAbortController = null;
  let activeUrlAbortController = null;
  let activeViewState = { mode: 'empty' };
  let lastStatusSpec = null;
  let langChangeSeq = 0;
  let sharedSyncPending = false;

  const queuePreviews = createPreviewManager();
  const reportPreviews = createPreviewManager();
  bindPageHideCleanup(queuePreviews, reportPreviews);

  async function buildLocalizedReport(
    rawReport,
    { frameAnalysisFailed = false, imageWatermarkFailed = false } = {},
  ) {
    if (!rawReport) return rawReport;
    let localized = await localizeEngineReport(rawReport);
    if (frameAnalysisFailed) {
      localized = withLimitation(localized, t('video.frame_failed_detail'));
    }
    if (imageWatermarkFailed) {
      const rawNote = t('image.watermark_failed_detail');
      const note =
        rawNote && rawNote !== 'image.watermark_failed_detail'
          ? rawNote
          : 'Image pixel watermark analysis could not be completed. Metadata results above remain available.';
      localized = withLimitation(localized, note);
    }
    return localized;
  }

  async function relocalizeActiveView(seq) {
    if (activeViewState.mode === 'single' || activeViewState.mode === 'history') {
      if (!activeViewState.rawReport) return;
      const nextReport = await buildLocalizedReport(activeViewState.rawReport, {
        frameAnalysisFailed: activeViewState.frameAnalysisFailed,
        imageWatermarkFailed: activeViewState.imageWatermarkFailed,
      });
      if (seq !== langChangeSeq) return;
      activeViewState.report = nextReport;
      return;
    }
    if (activeViewState.mode === 'batch' && Array.isArray(activeViewState.results)) {
      const updated = await Promise.all(
        activeViewState.results.map(async (entry) => {
          if (!entry.rawReport) return entry.report;
          return await buildLocalizedReport(entry.rawReport, {
            frameAnalysisFailed: entry.frameAnalysisFailed,
            imageWatermarkFailed: entry.imageWatermarkFailed,
          });
        }),
      );
      if (seq !== langChangeSeq) return;
      activeViewState.results.forEach((entry, idx) => {
        entry.report = updated[idx];
      });
    }
  }

  function syncHistoryToggle() {
    if (!historyToggleEl) return;
    historyToggleEl.setAttribute('aria-checked', isHistoryEnabled() ? 'true' : 'false');
  }

  // receipt.js is loaded ahead of the first click: Safari only allows clipboard
  // writes directly inside the click handler.
  let receiptApi = null;
  async function loadReceiptApi() {
    receiptApi ??= await import(/* @vite-ignore */ receiptModuleUrl);
    return receiptApi;
  }

  async function runHistoryRowAction(act, item) {
    try {
      const api = receiptApi || (await loadReceiptApi());
      if (act === 'share-link') {
        const url = api.encodeShareReceipt(item.report, item.ts);
        if (!url) throw new Error('Share link too long');
        await navigator.clipboard.writeText(url);
        setStatus(t('receipt.copied'));
        ga('report_exported', { format: 'history_share_link' });
        return;
      }
      const model = api.buildReceiptModel(item.report, t, item.ts);
      const blob =
        act === 'export-png'
          ? await api.receiptToPngBlob(model, t)
          : new Blob([api.receiptToJSON(model)], { type: 'application/json' });
      const filename = `aicheck365-receipt.${act === 'export-png' ? 'png' : 'json'}`;
      downloadBlob(filename, blob);
      setStatus(t('history.exported').replace('{name}', filename));
      ga('report_exported', { format: act === 'export-png' ? 'history_png' : 'history_receipt' });
    } catch {
      setStatus(t(act === 'share-link' ? 'receipt.copy_failed' : 'history.export_failed'), {
        isError: true,
      });
    }
  }

  function exportHistory(format) {
    const entries = loadHistoryRaw()
      .filter((item) => item?.report)
      .map((item) => ({
        file: { name: item.name, size: item.size, type: item.report.mime_type || '' },
        report: item.report,
      }));
    if (!entries.length) return;
    const csv = format === 'csv';
    const text = csv
      ? buildBatchCsv(entries, deriveEvidenceState)
      : buildBatchJson(entries, entries, 'all', deriveEvidenceState);
    const filename = `aicheck365-history-${new Date().toISOString().slice(0, 10)}.${format}`;
    downloadBlob(
      filename,
      new Blob([text], { type: `${csv ? 'text/csv' : 'application/json'};charset=utf-8` }),
    );
    if (HAS_HISTORY_EXPORT_LABELS) setStatus(t('history.exported').replace('{name}', filename));
    ga('report_exported', { format: `history_${format}` });
  }

  function refreshHistory() {
    if (loadHistoryRaw().length) loadReceiptApi().catch(() => {});
    renderHistory({
      historyListEl,
      emptyStateEl,
      reportEl,
      t,
      locale: getCurrentLang(),
      renderSingleReport,
      localizeReport: buildLocalizedReport,
      clearBtnEl: historyClearEl,
      exportBtnEls: [historyCsvEl, historyJsonEl],
      rowActions: HAS_HISTORY_EXPORT_LABELS
        ? HISTORY_ROW_ACTIONS.map((action) => ({
            ...action,
            note: action.noteKey ? t(action.noteKey) : '',
          }))
        : [],
      onRowAction: runHistoryRowAction,
      announce: (msg, opts) => setStatus(msg, opts),
    });
  }

  // ─── Init ────────────────────────────────────────────────────────
  // Theme, language switch, and hamburger menu are owned by /scripts/lang-init.js
  // (loaded on every page by Base.astro). Do not re-bind them here.
  applyI18n();
  syncHistoryToggle();
  refreshHistory();

  historyToggleEl?.addEventListener('click', () => {
    const nextEnabled = !isHistoryEnabled();
    setHistoryEnabled(nextEnabled);
    syncHistoryToggle();
    refreshHistory();
    setStatus(
      nextEnabled
        ? t('history.enabled_status') || 'Local history recording enabled.'
        : t('history.paused_status') || 'Local history recording paused.',
    );
  });

  historyClearEl?.addEventListener('click', () => {
    const wasFocused = document.activeElement === historyClearEl;
    clearHistory();
    refreshHistory();
    setStatus(t('history.cleared') || 'Cleared all detection history.');
    if (wasFocused) {
      historyToggleEl?.focus();
    }
  });
  historyCsvEl?.addEventListener('click', () => exportHistory('csv'));
  historyJsonEl?.addEventListener('click', () => exportHistory('json'));
  // Another tab added, deleted or cleared entries, or paused the history.
  window.addEventListener('storage', (event) => {
    if (!isHistoryStorageKey(event.key)) return;
    syncHistoryToggle();
    refreshHistory();
  });
  setStatus(t('status.ready'));
  syncSharedReceipt();
  window.addEventListener('aicheck:receipt', syncSharedReceipt);
  if (fileInput?.files?.length) {
    selectedFiles = Array.from(fileInput.files).filter(isSupportedMedia);
    if (selectedFiles.length) renderSelectedFiles(selectedFiles);
  }
  syncAnalyzeButton();

  expertModeEl?.addEventListener('change', () => {
    if (!reportEl.classList.contains('hidden')) {
      renderActiveView({ flash: false });
    }
  });

  document.addEventListener('langchange', async () => {
    const seq = ++langChangeSeq;
    syncAnalyzeButton();
    refreshHistory();
    if (selectedFiles.length) renderSelectedFiles(selectedFiles, { updateStatus: false });
    if (lastStatusSpec) {
      const retryLabel = lastStatusSpec.retryKey
        ? t(lastStatusSpec.retryKey)
        : lastStatusSpec.retryLabel;
      const link = lastStatusSpec.link
        ? {
            ...lastStatusSpec.link,
            label: lastStatusSpec.link.labelKey
              ? t(lastStatusSpec.link.labelKey)
              : lastStatusSpec.link.label,
          }
        : undefined;
      const rawMessage = lastStatusSpec.messageKey
        ? t(lastStatusSpec.messageKey)
        : lastStatusSpec.message;
      const nextMessage = lastStatusSpec.messageVars
        ? fillTemplate(rawMessage, lastStatusSpec.messageVars)
        : rawMessage;
      setStatus(nextMessage, { ...lastStatusSpec, retryLabel, link });
    }
    if (!reportEl.classList.contains('hidden')) {
      await relocalizeActiveView(seq);
      if (seq !== langChangeSeq) return;
      renderActiveView({ flash: false });
    }
  });

  // Shows the summary that belongs to the current browser history entry, or removes
  // the one on screen if the entry has none. Base.astro keeps the token of that
  // entry in window.__AICHECK_RECEIPT__. A summary never enters the local history.
  async function syncSharedReceipt() {
    if (typeof renderSharedReceipt !== 'function') return;
    if (isAnalyzing) {
      sharedSyncPending = true;
      return;
    }
    const token = window.__AICHECK_RECEIPT__;
    let model = null;
    if (token) {
      try {
        const api = await loadReceiptApi();
        model = api.decodeShareReceipt?.(`#receipt=${token}`);
      } catch {}
      // The user went on to another entry, or started a check, in the meantime.
      if (token !== window.__AICHECK_RECEIPT__) return;
      if (isAnalyzing) {
        sharedSyncPending = true;
        return;
      }
    }
    if (model) {
      reportPreviews.clear();
      activeViewState = { mode: 'shared', model };
      renderActiveView();
      reportEl.scrollIntoView({ block: 'start' });
    } else if (activeViewState.mode === 'shared') {
      closeSharedReceipt();
      emptyStateEl.classList.remove('hidden');
    }
  }

  function closeSharedReceipt() {
    if (activeViewState.mode !== 'shared') return;
    activeViewState = { mode: 'empty' };
    reportEl.classList.add('hidden');
    reportEl.innerHTML = '';
  }

  // The user's own result replaces a shared summary, also after a reload.
  function forgetSharedReceipt() {
    sharedSyncPending = false;
    window.__AICHECK_RECEIPT__ = null;
    if (window.history.state?.aicheckReceipt) {
      window.history.replaceState({ ...window.history.state, aicheckReceipt: null }, '');
    }
  }

  // Back or forward was used while a check was running.
  function runPendingSharedSync() {
    if (!sharedSyncPending) return;
    sharedSyncPending = false;
    syncSharedReceipt();
  }

  // ─── File selection & additive queue ─────────────────────────────
  function fileQueueKey(file) {
    return `${file.name}::${file.size}::${file.lastModified}`;
  }

  function syncQueuePreviews(files) {
    return queuePreviews.sync(files.map((file) => ({ key: fileQueueKey(file), file })));
  }

  function syncUrlControls() {
    const busy = isAnalyzing || isFetchingUrl;
    if (urlInputEl) urlInputEl.disabled = busy;
    if (urlLoadBtn) {
      urlLoadBtn.disabled = busy;
      urlLoadBtn.textContent = isFetchingUrl
        ? t('upload.url.loading') || 'Loading…'
        : t('upload.url.button') || 'Load URL';
    }
  }

  function statusForUrlError(error) {
    if (error instanceof MediaUrlError) {
      switch (error.code) {
        case 'insecure_scheme':
          return { messageKey: 'status.url_https_only', isError: true };
        case 'invalid_url':
          return { messageKey: 'status.url_invalid', isError: true };
        case 'cors_blocked':
          return {
            messageKey: 'status.url_cors_blocked',
            isError: true,
            link: error.url
              ? {
                  href: error.url,
                  labelKey: 'status.url_open_link',
                  label: t('status.url_open_link'),
                }
              : undefined,
          };
        case 'http_error':
          return { messageKey: 'status.url_http_error', isError: true };
        case 'unsupported_type':
          return { messageKey: 'status.url_unsupported', isError: true };
        case 'too_large':
          return { messageKey: 'status.url_too_large', isError: true };
        case 'timeout':
          return { messageKey: 'status.url_timeout', isError: true };
        case 'aborted':
          return { messageKey: 'status.url_cancelled', isError: false };
        default:
          break;
      }
    }
    return { messageKey: 'status.url_http_error', isError: true };
  }

  function abortActiveUrlFetch(reason = 'superseded') {
    const controller = activeUrlAbortController;
    if (!controller) return false;
    activeUrlAbortController = null;
    isFetchingUrl = false;
    controller.abort(reason);
    syncAnalyzeButton({
      focusFallbacks: [urlInputEl, urlLoadBtn, analyzeBtn, fileInput],
    });
    if (reason === 'user') {
      const spec = statusForUrlError(new MediaUrlError('aborted', 'Fetch aborted.'));
      setStatus(t(spec.messageKey), spec);
      ga('url_fetch_cancelled');
    }
    return true;
  }

  async function loadMediaFromUrl(rawUrl, { inputSource = 'url' } = {}) {
    if (isAnalyzing || isFetchingUrl) return;
    const controller = new AbortController();
    activeUrlAbortController = controller;
    isFetchingUrl = true;
    syncAnalyzeButton();
    setStatus(t('status.url_fetching'), { messageKey: 'status.url_fetching' });
    let fetchedFile;
    try {
      const { file } = await fetchRemoteMedia(rawUrl, { signal: controller.signal });
      if (controller.signal.aborted || activeUrlAbortController !== controller) return;
      fetchedFile = file;
      if (urlInputEl) urlInputEl.value = '';
    } catch (error) {
      if (error?.code === 'aborted' || controller.signal.aborted) {
        if (controller.signal.reason !== 'superseded' && controller.signal.reason !== 'user') {
          const spec = statusForUrlError(error);
          setStatus(t(spec.messageKey), spec);
        }
        return;
      }
      const spec = statusForUrlError(error);
      setStatus(t(spec.messageKey), spec);
      ga('url_fetch_failed', { error_code: error?.code || 'unknown' });
      return;
    } finally {
      if (activeUrlAbortController === controller) {
        activeUrlAbortController = null;
        isFetchingUrl = false;
        if (!fetchedFile) {
          syncAnalyzeButton({
            focusFallbacks: [urlInputEl, urlLoadBtn, analyzeBtn, fileInput],
          });
        }
      }
    }

    if (fetchedFile) {
      appendFilesToQueue([fetchedFile], { inputSource, autoRunSingle: true });
      if (!isAnalyzing && cancelBtn && !cancelBtn.classList.contains('hidden')) {
        syncAnalyzeButton({
          focusFallbacks: [urlInputEl, urlLoadBtn, analyzeBtn, fileInput],
        });
      }
    }
  }

  urlFormEl?.addEventListener('submit', (event) => {
    event.preventDefault();
    loadMediaFromUrl(urlInputEl?.value || '', { inputSource: 'url' });
  });

  function fallbackExtensionForMime(mime) {
    const map = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/bmp': 'bmp',
      'image/tiff': 'tiff',
      'video/mp4': 'mp4',
      'video/quicktime': 'mov',
      'video/x-m4v': 'm4v',
      'video/webm': 'webm',
      'video/x-msvideo': 'avi',
      'video/avi': 'avi',
      'audio/mpeg': 'mp3',
      'audio/mp3': 'mp3',
      'audio/wav': 'wav',
      'audio/x-wav': 'wav',
      'audio/wave': 'wav',
      'audio/mp4': 'm4a',
      'audio/m4a': 'm4a',
      'audio/x-m4a': 'm4a',
    };
    return map[(mime || '').toLowerCase()] || '';
  }

  function normalizePastedFile(file) {
    if (file.name && file.name.trim()) return file;
    const isVideo = isSupportedVideo(file);
    const isAudio = isSupportedAudio(file);
    const ext = fallbackExtensionForMime(file.type) || (isAudio ? 'mp3' : isVideo ? 'mp4' : 'png');
    const prefix = isAudio ? 'pasted-audio' : isVideo ? 'pasted-video' : 'pasted-image';
    return new File([file], `${prefix}.${ext}`, {
      type: file.type || (isAudio ? 'audio/mpeg' : isVideo ? 'video/mp4' : 'image/png'),
      lastModified: file.lastModified || Date.now(),
    });
  }

  function extractClipboardFiles(clipboardData) {
    if (!clipboardData) return [];
    const fromItems = [];
    if (clipboardData.items?.length) {
      for (const item of Array.from(clipboardData.items)) {
        if (item?.kind === 'file') {
          const file = item.getAsFile?.();
          if (file) fromItems.push(file);
        }
      }
    }
    if (fromItems.length) return fromItems;
    return Array.from(clipboardData.files || []).filter(Boolean);
  }

  function buildSkipDetails(unsupported, duplicates) {
    const parts = [];
    if (unsupported.length) {
      const tpl =
        t('status.unsupported_files') ||
        'Skipped {count} unsupported file(s) ({names}). Accepted formats: {formats}.';
      parts.push(
        fillTemplate(tpl, {
          count: unsupported.length,
          names: formatFileNameList(unsupported),
          formats: ACCEPTED_MEDIA_FORMATS,
        }),
      );
    }
    if (duplicates.length) {
      const tpl =
        t('status.duplicate_files') ||
        'Skipped {count} duplicate file(s) already in queue ({names}).';
      parts.push(
        fillTemplate(tpl, {
          count: duplicates.length,
          names: formatFileNameList(duplicates),
        }),
      );
    }
    return parts.join(' ');
  }

  function appendFilesToQueue(
    rawFiles,
    { inputSource, autoRunSingle = false, normalizeClipboard = false },
  ) {
    if (!rawFiles.length) return;
    if (isAnalyzing) {
      fileInput.value = '';
      setStatus(
        t('status.busy_drop') ||
          'Analysis is in progress. Wait for it to finish or cancel before adding more files.',
        { isError: true, messageKey: 'status.busy_drop' },
      );
      return;
    }
    if (isFetchingUrl) abortActiveUrlFetch('superseded');

    const unsupported = [];
    const valid = [];
    for (const file of rawFiles) {
      if (isSupportedMedia(file)) {
        valid.push(normalizeClipboard ? normalizePastedFile(file) : file);
      } else {
        unsupported.push(file);
      }
    }

    if (!valid.length) {
      fileInput.value = '';
      const notice = buildSkipDetails(unsupported, []);
      setStatus(notice || t('status.unsupported'), { isError: true });
      return;
    }

    const wasEmpty = selectedFiles.length === 0;
    const seen = new Set(selectedFiles.map(fileQueueKey));
    const added = [];
    const duplicates = [];
    for (const file of valid) {
      const key = fileQueueKey(file);
      if (seen.has(key)) {
        duplicates.push(file);
        continue;
      }
      seen.add(key);
      added.push(file);
    }

    if (added.length) {
      selectedFiles = [...selectedFiles, ...added];
      ga('upload_started', {
        input_source: inputSource,
        file_count: added.length,
        file_type: added[0].type || mediaTypeFromName(added[0].name),
      });
    }

    fileInput.value = '';
    const hasSkips = unsupported.length > 0 || duplicates.length > 0;
    const willAutoRun =
      !hasSkips && autoRunSingle && wasEmpty && added.length === 1 && !isAnalyzing;
    renderSelectedFiles(selectedFiles, { updateStatus: !hasSkips });
    if (!willAutoRun) {
      syncAnalyzeButton();
    }

    if (hasSkips) {
      const details = buildSkipDetails(unsupported, duplicates);
      if (added.length > 0) {
        const addedTpl = t('status.added_with_skips') || 'Added {added} file(s). {details}';
        setStatus(fillTemplate(addedTpl, { added: added.length, details }), {
          isError: unsupported.length > 0,
        });
      } else {
        setStatus(details, { isError: unsupported.length > 0 });
      }
      return;
    }

    if (autoRunSingle && wasEmpty && added.length === 1 && !isAnalyzing) {
      runAnalysis();
    }
  }

  fileInput.addEventListener('change', (event) => {
    const files = Array.from(event.target.files || []);
    appendFilesToQueue(files, { inputSource: 'picker', autoRunSingle: false });
  });

  ['dragenter', 'dragover'].forEach((name) => {
    uploadZoneEl.addEventListener(name, (e) => {
      e.preventDefault();
      if (!isAnalyzing) uploadZoneEl.classList.add('drag-over');
    });
  });
  ['dragleave', 'drop'].forEach((name) => {
    uploadZoneEl.addEventListener(name, (e) => {
      e.preventDefault();
      uploadZoneEl.classList.remove('drag-over');
    });
  });

  uploadZoneEl.addEventListener('drop', (event) => {
    const files = Array.from(event.dataTransfer?.files || []);
    appendFilesToQueue(files, { inputSource: 'drop', autoRunSingle: true });
  });

  document.addEventListener('paste', (event) => {
    if (isEditableElement(event.target) || isEditableElement(document.activeElement)) return;
    const files = extractClipboardFiles(event.clipboardData);
    if (files.length) {
      event.preventDefault();
      appendFilesToQueue(files, {
        inputSource: 'paste',
        autoRunSingle: true,
        normalizeClipboard: true,
      });
      return;
    }
    if (isAnalyzing || isFetchingUrl) return;
    const pastedUrl = extractClipboardUrl(event.clipboardData);
    if (pastedUrl) {
      event.preventDefault();
      if (urlInputEl) urlInputEl.value = pastedUrl;
      loadMediaFromUrl(pastedUrl, { inputSource: 'paste_url' });
    }
  });

  fileMetaEl.addEventListener('click', (event) => {
    if (isAnalyzing) return;
    const removeBtn = event.target?.closest?.('.file-chip-remove');
    if (removeBtn) {
      const idx = Number.parseInt(removeBtn.dataset.removeIndex || '-1', 10);
      if (idx >= 0 && idx < selectedFiles.length) {
        selectedFiles = selectedFiles.filter((_, i) => i !== idx);
        fileInput.value = '';
        renderSelectedFiles(selectedFiles);
        syncAnalyzeButton();
      }
      return;
    }
    const clearBtn = event.target?.closest?.('.queue-clear-btn');
    if (clearBtn) {
      selectedFiles = [];
      fileInput.value = '';
      renderSelectedFiles(selectedFiles);
      syncAnalyzeButton();
    }
  });

  // ─── Abort helpers ───────────────────────────────────────────────
  function createAbortError() {
    const err = new Error('Analysis cancelled');
    err.name = 'AbortError';
    return err;
  }

  function isAbortError(error) {
    return error?.name === 'AbortError';
  }

  function throwIfAborted(signal) {
    if (signal?.aborted) throw createAbortError();
  }

  function raceWithAbort(promise, signal) {
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(createAbortError());
    let onAbort;
    const abortPromise = new Promise((_, reject) => {
      onAbort = () => reject(createAbortError());
      signal.addEventListener('abort', onAbort, { once: true });
    });
    return Promise.race([promise, abortPromise]).finally(() => {
      if (onAbort) signal.removeEventListener('abort', onAbort);
    });
  }

  async function runWasmCall(promiseFactory, signal) {
    throwIfAborted(signal);
    const onAbort = () => {
      wasmApi = null;
      terminateWasmWorker();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      return await raceWithAbort(promiseFactory(), signal);
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
  }

  // ─── Analyze ─────────────────────────────────────────────────────
  async function runAnalysis() {
    if (isAnalyzing) return;
    if (!selectedFiles.length) {
      setStatus(t('status.no_file'), true);
      return;
    }

    const controller = new AbortController();
    activeAbortController = controller;
    const { signal } = controller;
    const results = [];

    try {
      isAnalyzing = true;
      closeSharedReceipt();
      forgetSharedReceipt();
      syncAnalyzeButton();
      emptyStateEl.classList.add('hidden');
      reportEl.classList.add('hidden');
      document.getElementById('report-skeleton')?.classList.remove('hidden');
      // Bring the result card into view if it is off-screen (mobile especially)
      const resultCard = document.getElementById('result-card');
      if (resultCard) {
        const r = resultCard.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) {
          resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
      setStatus(t('status.loading_engine') || '正在加载检测引擎…');
      wasmApi = await runWasmCall(() => ensureWasm(), signal);
      throwIfAborted(signal);
      setStatus(t('status.analyzing'));
      ga('analysis_started', { file_count: selectedFiles.length });

      for (let i = 0; i < selectedFiles.length; i++) {
        throwIfAborted(signal);
        const file = selectedFiles[i];
        setStatus(`${t('status.analyzing')} (${i + 1}/${selectedFiles.length})`);
        try {
          const bytes = new Uint8Array(await raceWithAbort(file.arrayBuffer(), signal));
          throwIfAborted(signal);
          const outcome = await analyzeFile(file, bytes, signal);
          throwIfAborted(signal);
          results.push({
            file,
            report: outcome.report,
            rawReport: outcome.rawReport,
            rawBaseReport: outcome.rawBaseReport,
            rawFrameReports: outcome.rawFrameReports,
            frameAnalysisFailed: outcome.frameAnalysisFailed,
            imageWatermarkFailed: Boolean(outcome.imageWatermarkFailed),
            checkedAt: Date.now(),
          });
        } catch (error) {
          if (isAbortError(error) || signal.aborted) throw error;
          if (error instanceof EngineLoadError || error?.name === 'EngineLoadError') throw error;
          console.warn(`Analysis failed for ${file.name}`, error);
          const errorMessage = await localizeEngineError(error);
          results.push({
            file,
            report: null,
            rawReport: null,
            rawBaseReport: null,
            rawFrameReports: [],
            frameAnalysisFailed: false,
            imageWatermarkFailed: false,
            error: errorMessage,
          });
        }
      }

      const succeededResults = results.filter((entry) => !entry.error && entry.report);

      // Derive evidence state from the first succeeded result for the completion event
      const firstReport = succeededResults[0]?.report;
      const evidenceState = firstReport ? deriveEvidenceState(firstReport).state : 'C';
      const signalCount = (firstReport?.signals || []).length;
      const mediaType =
        firstReport?.media_type ||
        (firstReport?.mime_type?.startsWith('video/') ? 'video' : 'image');
      ga('analysis_completed', {
        evidence_state: evidenceState,
        signal_count: signalCount,
        media_type: mediaType,
        file_count: results.length,
      });

      renderReports(results, { filter: 'all', flash: true });
      saveHistory(results);
      refreshHistory();
      announceResultsStatus(results);
    } catch (error) {
      if (isAbortError(error) || signal.aborted) {
        if (results.length > 0) {
          renderReports(results, { filter: 'all', flash: true });
        } else if (reportEl.classList.contains('hidden')) {
          emptyStateEl.classList.remove('hidden');
        }
        setStatus(t('status.cancelled'), { messageKey: 'status.cancelled' });
        ga('analysis_cancelled', {
          file_count: selectedFiles.length,
          completed_count: results.length,
        });
        return;
      }
      console.error(error);
      if (reportEl.classList.contains('hidden')) emptyStateEl.classList.remove('hidden');
      const isEngineError = error instanceof EngineLoadError || error?.name === 'EngineLoadError';
      const messageKey = isEngineError ? 'status.engine_load_failed' : 'status.analysis_failed';
      setStatus(t(messageKey), {
        isError: true,
        messageKey,
        retryKey: 'status.retry',
        retryLabel: t('status.retry'),
        onRetry: runAnalysis,
      });
      ga('analysis_failed', {
        error_type: error?.code || error?.constructor?.name || 'UnknownError',
      });
    } finally {
      if (activeAbortController === controller) activeAbortController = null;
      isAnalyzing = false;
      document.getElementById('report-skeleton')?.classList.add('hidden');
      syncAnalyzeButton();
      runPendingSharedSync();
    }
  }

  function announceResultsStatus(results) {
    const succeededResults = results.filter((entry) => !entry.error && entry.report);
    const failedCount = results.length - succeededResults.length;

    if (failedCount > 0) {
      if (results.length === 1) {
        setStatus(results[0].error || t('status.analysis_failed'), {
          isError: true,
          retryKey: 'status.retry',
          retryLabel: t('status.retry') || 'Retry',
          onRetry: () => retryFailedEntries(results, [0]),
        });
      } else if (succeededResults.length === 0) {
        const tpl =
          t('status.batch_all_failed') ||
          'All {failed} files failed to analyze. Review the error details below.';
        const messageVars = { failed: failedCount, total: results.length };
        setStatus(fillTemplate(tpl, messageVars), {
          isError: true,
          messageKey: 'status.batch_all_failed',
          messageVars,
          retryKey: 'batch.retry_failed',
          retryLabel: t('batch.retry_failed') || 'Retry failed',
          onRetry: () => retryFailedEntries(results),
        });
      } else {
        const tpl =
          t('status.batch_partial_failed') ||
          'Completed {succeeded} of {total} files; {failed} failed. Review the error details below.';
        const messageVars = {
          succeeded: succeededResults.length,
          total: results.length,
          failed: failedCount,
        };
        setStatus(fillTemplate(tpl, messageVars), {
          isError: true,
          messageKey: 'status.batch_partial_failed',
          messageVars,
          retryKey: 'batch.retry_failed',
          retryLabel: t('batch.retry_failed') || 'Retry failed',
          onRetry: () => retryFailedEntries(results),
        });
      }
    } else if (results.some((entry) => entry.frameAnalysisFailed)) {
      setStatus(t('video.frame_failed_detail'), {
        isError: true,
        messageKey: 'video.frame_failed_detail',
        retryKey: 'video.retry_frames',
        retryLabel: t('video.retry_frames'),
        onRetry: () => retryVideoFrames(results),
      });
    } else {
      setStatus(t('status.done'));
    }
  }

  async function retryFailedEntries(targetResults, indices = null) {
    if (isAnalyzing) return;
    const results = Array.isArray(targetResults) ? targetResults : [];
    const targetIndices = Array.isArray(indices)
      ? indices.filter(
          (idx) =>
            Number.isInteger(idx) &&
            idx >= 0 &&
            idx < results.length &&
            (Boolean(results[idx]?.error) || !results[idx]?.report),
        )
      : results
          .map((entry, idx) => (entry?.error || !entry?.report ? idx : -1))
          .filter((idx) => idx >= 0);

    if (!targetIndices.length) return;

    const controller = new AbortController();
    activeAbortController = controller;
    const { signal } = controller;
    const newlySucceeded = [];

    const resolveNextFilter = () => {
      const preserved = activeViewState.mode === 'batch' ? activeViewState.filter : 'all';
      const remainingFailed = results.filter((entry) => entry.error || !entry.report).length;
      return preserved === 'error' && remainingFailed === 0 ? 'all' : preserved;
    };

    try {
      isAnalyzing = true;
      syncAnalyzeButton();
      setStatus(t('status.loading_engine') || '正在加载检测引擎…');
      wasmApi = await runWasmCall(() => ensureWasm(), signal);
      throwIfAborted(signal);

      for (let i = 0; i < targetIndices.length; i++) {
        throwIfAborted(signal);
        const idx = targetIndices[i];
        const entry = results[idx];
        const file = entry.file;
        setStatus(
          targetIndices.length > 1
            ? `${t('status.analyzing')} (${i + 1}/${targetIndices.length})`
            : t('status.analyzing'),
        );
        try {
          const bytes = new Uint8Array(await raceWithAbort(file.arrayBuffer(), signal));
          throwIfAborted(signal);
          const outcome = await analyzeFile(file, bytes, signal);
          throwIfAborted(signal);
          const updatedEntry = {
            file,
            report: outcome.report,
            rawReport: outcome.rawReport,
            rawBaseReport: outcome.rawBaseReport,
            rawFrameReports: outcome.rawFrameReports,
            frameAnalysisFailed: outcome.frameAnalysisFailed,
            imageWatermarkFailed: Boolean(outcome.imageWatermarkFailed),
            checkedAt: Date.now(),
          };
          results[idx] = updatedEntry;
          newlySucceeded.push(updatedEntry);
        } catch (error) {
          if (isAbortError(error) || signal.aborted) throw error;
          if (error instanceof EngineLoadError || error?.name === 'EngineLoadError') throw error;
          console.warn(`Retry analysis failed for ${file.name}`, error);
          const errorMessage = await localizeEngineError(error);
          results[idx] = {
            file,
            report: null,
            rawReport: null,
            rawBaseReport: null,
            rawFrameReports: [],
            frameAnalysisFailed: false,
            imageWatermarkFailed: false,
            error: errorMessage,
          };
        }
      }

      renderReports(results, { filter: resolveNextFilter(), flash: true });
      if (newlySucceeded.length > 0) {
        saveHistory(newlySucceeded);
        refreshHistory();
      }
      announceResultsStatus(results);
    } catch (error) {
      if (isAbortError(error) || signal.aborted) {
        if (newlySucceeded.length > 0) {
          renderReports(results, { filter: resolveNextFilter(), flash: true });
          saveHistory(newlySucceeded);
          refreshHistory();
        }
        setStatus(t('status.cancelled'), { messageKey: 'status.cancelled' });
        ga('analysis_cancelled', {
          file_count: targetIndices.length,
          completed_count: newlySucceeded.length,
        });
        return;
      }
      console.error(error);
      const isEngineError = error instanceof EngineLoadError || error?.name === 'EngineLoadError';
      const messageKey = isEngineError ? 'status.engine_load_failed' : 'status.analysis_failed';
      const retryKey = targetIndices.length > 1 ? 'batch.retry_failed' : 'status.retry';
      setStatus(t(messageKey), {
        isError: true,
        messageKey,
        retryKey,
        retryLabel: t(retryKey) || t('status.retry') || 'Retry',
        onRetry: () => retryFailedEntries(results, targetIndices),
      });
    } finally {
      if (activeAbortController === controller) activeAbortController = null;
      isAnalyzing = false;
      syncAnalyzeButton();
      runPendingSharedSync();
    }
  }

  async function retryVideoFrames(results) {
    if (isAnalyzing) return;
    const controller = new AbortController();
    activeAbortController = controller;
    const { signal } = controller;

    try {
      isAnalyzing = true;
      syncAnalyzeButton();
      setStatus(t('status.analyzing'));
      wasmApi = await runWasmCall(() => ensureWasm(), signal);
      throwIfAborted(signal);

      for (const entry of results) {
        if (!entry.frameAnalysisFailed) continue;
        throwIfAborted(signal);
        const rawBase = entry.rawBaseReport || entry.rawReport;
        try {
          const rawFrameReports = await analyzeVideoFrames(entry.file, signal);
          throwIfAborted(signal);
          entry.rawFrameReports = rawFrameReports;
          entry.rawReport = mergeFrameReports(rawBase, rawFrameReports);
          entry.frameAnalysisFailed = false;
          entry.report = await raceWithAbort(
            buildLocalizedReport(entry.rawReport, { frameAnalysisFailed: false }),
            signal,
          );
          throwIfAborted(signal);
        } catch (error) {
          if (isAbortError(error) || signal.aborted) throw error;
          console.warn('Video frame analysis retry failed', error);
          entry.rawFrameReports = [];
          entry.rawReport = rawBase;
          entry.frameAnalysisFailed = true;
          entry.report = await buildLocalizedReport(rawBase, { frameAnalysisFailed: true });
        }
      }

      const preservedFilter = activeViewState.mode === 'batch' ? activeViewState.filter : 'all';
      renderReports(results, { filter: preservedFilter, flash: true });
      saveHistory(results);
      refreshHistory();

      if (results.some((entry) => entry.frameAnalysisFailed)) {
        setStatus(t('video.frame_failed_detail'), {
          isError: true,
          messageKey: 'video.frame_failed_detail',
          retryKey: 'video.retry_frames',
          retryLabel: t('video.retry_frames'),
          onRetry: () => retryVideoFrames(results),
        });
      } else {
        setStatus(t('status.done'));
      }
    } catch (error) {
      if (isAbortError(error) || signal.aborted) {
        setStatus(t('status.cancelled'), { messageKey: 'status.cancelled' });
        ga('analysis_cancelled', {
          file_count: results.length,
          completed_count: results.filter((entry) => !entry.frameAnalysisFailed).length,
        });
        return;
      }
      console.error(error);
      setStatus(t('video.frame_failed_detail'), {
        isError: true,
        messageKey: 'video.frame_failed_detail',
        retryKey: 'video.retry_frames',
        retryLabel: t('video.retry_frames'),
        onRetry: () => retryVideoFrames(results),
      });
    } finally {
      if (activeAbortController === controller) activeAbortController = null;
      isAnalyzing = false;
      syncAnalyzeButton();
      runPendingSharedSync();
    }
  }

  async function runManualVideoFrameAnalysis(targetResults, targetIndex = 0) {
    if (isAnalyzing) return;
    const entry = targetResults?.[targetIndex];
    if (!entry?.file) return;
    const controller = new AbortController();
    activeAbortController = controller;
    const { signal } = controller;

    try {
      isAnalyzing = true;
      syncAnalyzeButton();
      setStatus(t('video.timeline.running_frames') || t('status.analyzing'));
      wasmApi = await runWasmCall(() => ensureWasm(), signal);
      throwIfAborted(signal);

      const rawBase = entry.rawBaseReport || entry.rawReport || entry.report;
      const rawFrameReports = await analyzeVideoFrames(entry.file, signal);
      throwIfAborted(signal);
      entry.rawFrameReports = rawFrameReports;
      entry.rawReport = mergeFrameReports(rawBase, rawFrameReports);
      entry.frameAnalysisFailed = false;
      entry.report = await raceWithAbort(
        buildLocalizedReport(entry.rawReport, { frameAnalysisFailed: false }),
        signal,
      );
      throwIfAborted(signal);

      const preservedFilter = activeViewState.mode === 'batch' ? activeViewState.filter : 'all';
      renderReports(targetResults, { filter: preservedFilter, flash: true });
      saveHistory([entry]);
      refreshHistory();
      setStatus(t('status.done'));
    } catch (error) {
      if (isAbortError(error) || signal.aborted) {
        setStatus(t('status.cancelled'), { messageKey: 'status.cancelled' });
        ga('analysis_cancelled', {
          file_count: 1,
          completed_count: 0,
        });
        return;
      }
      console.warn('Manual video frame analysis failed', error);
      const rawBase = entry.rawBaseReport || entry.rawReport || entry.report;
      entry.rawFrameReports = [];
      entry.rawReport = rawBase;
      entry.frameAnalysisFailed = true;
      entry.report = await buildLocalizedReport(rawBase, { frameAnalysisFailed: true });
      const preservedFilter = activeViewState.mode === 'batch' ? activeViewState.filter : 'all';
      renderReports(targetResults, { filter: preservedFilter, flash: false });
      setStatus(t('video.frame_failed_detail'), {
        isError: true,
        messageKey: 'video.frame_failed_detail',
        retryKey: 'video.retry_frames',
        retryLabel: t('video.retry_frames'),
        onRetry: () => retryVideoFrames(targetResults),
      });
    } finally {
      if (activeAbortController === controller) activeAbortController = null;
      isAnalyzing = false;
      syncAnalyzeButton();
      runPendingSharedSync();
    }
  }

  analyzeBtn.addEventListener('click', runAnalysis);
  cancelBtn?.addEventListener('click', () => {
    if (isFetchingUrl && activeUrlAbortController) {
      abortActiveUrlFetch('user');
      return;
    }
    if (!isAnalyzing || !activeAbortController) return;
    activeAbortController.abort();
  });

  async function analyzeFile(file, bytes, signal) {
    throwIfAborted(signal);
    const rawBaseReport = await runWasmCall(
      () =>
        wasmApi.analyzeMedia
          ? wasmApi.analyzeMedia(bytes, file.name)
          : wasmApi.analyzeImage(bytes, file.name),
      signal,
    );
    throwIfAborted(signal);

    if (shouldAnalyzeImageWatermark(file, rawBaseReport)) {
      try {
        const rawWatermarkReport = await analyzeImageWatermark(file, signal);
        throwIfAborted(signal);
        const rawReport = mergeImageWatermarkReport(rawBaseReport, rawWatermarkReport);
        const report = await raceWithAbort(
          buildLocalizedReport(rawReport, {
            frameAnalysisFailed: false,
            imageWatermarkFailed: false,
          }),
          signal,
        );
        throwIfAborted(signal);
        return {
          report,
          rawReport,
          rawBaseReport,
          rawFrameReports: [],
          frameAnalysisFailed: false,
          imageWatermarkFailed: false,
        };
      } catch (error) {
        if (isAbortError(error) || signal?.aborted) throw error;
        if (error instanceof EngineLoadError || error?.name === 'EngineLoadError') throw error;
        console.warn('Image watermark analysis failed', error);
        const report = await buildLocalizedReport(rawBaseReport, {
          frameAnalysisFailed: false,
          imageWatermarkFailed: true,
        });
        return {
          report,
          rawReport: rawBaseReport,
          rawBaseReport,
          rawFrameReports: [],
          frameAnalysisFailed: false,
          imageWatermarkFailed: true,
        };
      }
    }

    if (!shouldAnalyzeVideoFrames(file, rawBaseReport)) {
      const skippedDueToContainerSignals =
        isVideoEligibleForFrameAnalysis(file, rawBaseReport) &&
        (rawBaseReport.signals || []).length > 0;
      const rawFinalReport = skippedDueToContainerSignals
        ? { ...rawBaseReport, frame_sampling_skipped: true }
        : rawBaseReport;
      const report = await raceWithAbort(
        buildLocalizedReport(rawFinalReport, { frameAnalysisFailed: false }),
        signal,
      );
      throwIfAborted(signal);
      return {
        report,
        rawReport: rawFinalReport,
        rawBaseReport,
        rawFrameReports: [],
        frameAnalysisFailed: false,
        imageWatermarkFailed: false,
      };
    }

    try {
      const rawFrameReports = await analyzeVideoFrames(file, signal);
      throwIfAborted(signal);
      const rawReport = mergeFrameReports(rawBaseReport, rawFrameReports);
      const report = await raceWithAbort(
        buildLocalizedReport(rawReport, { frameAnalysisFailed: false }),
        signal,
      );
      throwIfAborted(signal);
      return {
        report,
        rawReport,
        rawBaseReport,
        rawFrameReports,
        frameAnalysisFailed: false,
      };
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) throw error;
      console.warn('Video frame analysis failed', error);
      const report = await buildLocalizedReport(rawBaseReport, { frameAnalysisFailed: true });
      return {
        report,
        rawReport: rawBaseReport,
        rawBaseReport,
        rawFrameReports: [],
        frameAnalysisFailed: true,
      };
    }
  }

  const IMAGE_WATERMARK_MAX_DIM = 1024;

  function shouldAnalyzeImageWatermark(file, report) {
    return (
      report?.media_type === 'image' &&
      isSupportedImage(file) &&
      typeof wasmApi?.analyzeImageRgba === 'function' &&
      !(report.signals || []).length
    );
  }

  async function decodeImageWithElement(file, signal) {
    throwIfAborted(signal);
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    try {
      await new Promise((resolve, reject) => {
        let settled = false;
        const cleanup = () => {
          signal?.removeEventListener('abort', onAbort);
          img.removeEventListener('load', onLoad);
          img.removeEventListener('error', onError);
        };
        const finish = (fn, value) => {
          if (settled) return;
          settled = true;
          cleanup();
          fn(value);
        };
        const onLoad = () => finish(resolve);
        const onError = () => finish(reject, new Error('Failed to decode image'));
        const onAbort = () => {
          img.src = '';
          finish(reject, createAbortError());
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        img.addEventListener('load', onLoad, { once: true });
        img.addEventListener('error', onError, { once: true });
        img.src = objectUrl;
      });
      throwIfAborted(signal);
      return {
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup() {
          img.src = '';
          URL.revokeObjectURL(objectUrl);
        },
      };
    } catch (error) {
      img.src = '';
      URL.revokeObjectURL(objectUrl);
      throw error;
    }
  }

  async function decodeImageToRgba(file, signal) {
    throwIfAborted(signal);
    if (typeof window.__AICHECK_TEST_IMAGE_DECODER__ === 'function') {
      return await raceWithAbort(window.__AICHECK_TEST_IMAGE_DECODER__(file, signal), signal);
    }

    let decoded = null;
    const canvas = document.createElement('canvas');
    try {
      if (typeof createImageBitmap === 'function') {
        try {
          const bitmapPromise = createImageBitmap(file).then((bmp) => {
            if (signal?.aborted) {
              try {
                bmp.close();
              } catch {}
            }
            return bmp;
          });
          const bitmap = await raceWithAbort(bitmapPromise, signal);
          throwIfAborted(signal);
          decoded = {
            source: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            cleanup() {
              try {
                bitmap.close();
              } catch {}
            },
          };
        } catch (error) {
          if (isAbortError(error) || signal?.aborted) throw createAbortError();
          decoded = await decodeImageWithElement(file, signal);
        }
      } else {
        decoded = await decodeImageWithElement(file, signal);
      }

      throwIfAborted(signal);
      const srcWidth = Number(decoded?.width || 0);
      const srcHeight = Number(decoded?.height || 0);
      if (srcWidth <= 0 || srcHeight <= 0) {
        throw new Error('Image has no decodable dimensions');
      }

      const scale = Math.min(1, IMAGE_WATERMARK_MAX_DIM / Math.max(srcWidth, srcHeight));
      const width = Math.max(1, Math.round(srcWidth * scale));
      const height = Math.max(1, Math.round(srcHeight * scale));
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        throw new Error('2D canvas context unavailable');
      }

      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(decoded.source, 0, 0, width, height);
      throwIfAborted(signal);
      const imageData = ctx.getImageData(0, 0, width, height);
      const rgba = new Uint8Array(
        imageData.data.buffer,
        imageData.data.byteOffset,
        imageData.data.byteLength,
      );
      if (rgba.length !== width * height * 4) {
        throw new Error('Decoded RGBA buffer size mismatch');
      }
      return { rgba, width, height };
    } finally {
      try {
        decoded?.cleanup?.();
      } catch {}
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  async function analyzeImageWatermark(file, signal) {
    throwIfAborted(signal);
    const decoded = await decodeImageToRgba(file, signal);
    throwIfAborted(signal);
    if (!decoded?.rgba || !decoded.width || !decoded.height) {
      throw new Error('Image decoding returned empty RGBA data');
    }
    const rawReport = await runWasmCall(
      () => wasmApi.analyzeImageRgba(decoded.rgba, Number(decoded.width), Number(decoded.height)),
      signal,
    );
    throwIfAborted(signal);
    return rawReport;
  }

  function isVideoEligibleForFrameAnalysis(file, report) {
    return (
      report?.media_type !== 'audio' &&
      isSupportedVideo(file) &&
      Boolean(wasmApi?.analyzeVideoFrameRgba)
    );
  }

  function shouldAnalyzeVideoFrames(file, report) {
    return isVideoEligibleForFrameAnalysis(file, report) && !(report.signals || []).length;
  }

  async function analyzeVideoFrames(file, signal) {
    throwIfAborted(signal);
    const frames = await extractVideoFrames(file, signal);
    throwIfAborted(signal);
    const rawReports = [];
    for (const frame of frames) {
      throwIfAborted(signal);
      const rawTs = Number(frame?.timestamp ?? frame?.timestamp_seconds);
      const timestampSeconds = Number.isFinite(rawTs)
        ? Math.max(0, Math.round(rawTs * 10) / 10)
        : 0;
      if (frame?.skipped || !frame?.rgba || !frame.width || !frame.height) {
        if (Number.isFinite(rawTs)) {
          rawReports.push({ timestamp_seconds: timestampSeconds, skipped: true, report: null });
        }
        continue;
      }
      const rawFrameReport = await runWasmCall(
        () =>
          wasmApi.analyzeVideoFrameRgba(
            frame.rgba,
            Number(frame.width),
            Number(frame.height),
            timestampSeconds,
          ),
        signal,
      );
      throwIfAborted(signal);
      rawReports.push({
        timestamp_seconds: timestampSeconds,
        skipped: false,
        report: rawFrameReport,
      });
    }
    return rawReports;
  }

  const VIDEO_FRAME_WIDTH = 320;
  const VIDEO_FRAME_HEIGHT = 180;
  const NATIVE_VIDEO_METADATA_TIMEOUT_MS = 3000;
  const NATIVE_VIDEO_SEEK_TIMEOUT_MS = 3000;

  function computeSampleTimestamps(duration) {
    if (!Number.isFinite(duration) || duration <= 0) {
      return [1, 2, 3, 4, 5];
    }
    const count = duration < 10 ? 5 : duration < 30 ? 6 : duration < 90 ? 7 : 8;
    return Array.from({ length: count }, (_, idx) => (duration * (idx + 1)) / (count + 1));
  }

  function clampSeekTarget(targetSeconds, duration, seekableEnd = Number.NaN) {
    const safeTarget = Number.isFinite(targetSeconds) ? Math.max(0, targetSeconds) : 0;
    let upperBound = Number.POSITIVE_INFINITY;
    if (Number.isFinite(duration) && duration > 0) {
      upperBound = Math.min(upperBound, Math.max(0, duration - 0.001));
    }
    if (Number.isFinite(seekableEnd) && seekableEnd > 0) {
      upperBound = Math.min(upperBound, Math.max(0, seekableEnd - 0.001));
    }
    return Number.isFinite(upperBound) ? Math.min(safeTarget, upperBound) : safeTarget;
  }

  function waitForVideoEvent(video, eventNames, timeoutMs, signal) {
    if (signal?.aborted) return Promise.reject(createAbortError());
    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        if (timer !== null) window.clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        for (const name of eventNames) {
          video.removeEventListener(name, onSuccess);
        }
        video.removeEventListener('error', onError);
      };
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        cleanup();
        fn(value);
      };
      const onSuccess = () => finish(resolve);
      const onError = () => finish(reject, new Error('Native video decode error'));
      const onAbort = () => finish(reject, createAbortError());
      const timer = window.setTimeout(
        () => finish(reject, new Error(`Timed out waiting for video ${eventNames[0]}`)),
        timeoutMs,
      );

      signal?.addEventListener('abort', onAbort, { once: true });
      for (const name of eventNames) {
        video.addEventListener(name, onSuccess, { once: true });
      }
      video.addEventListener('error', onError, { once: true });
    });
  }

  async function extractVideoFramesNative(file, signal) {
    throwIfAborted(signal);
    const video = document.createElement('video');
    const canvas = document.createElement('canvas');
    canvas.width = VIDEO_FRAME_WIDTH;
    canvas.height = VIDEO_FRAME_HEIGHT;
    const url = URL.createObjectURL(file);
    let detectedDuration = Number.NaN;

    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        throw new Error('2D canvas context unavailable');
      }

      video.preload = 'auto';
      video.muted = true;
      video.playsInline = true;

      const metadataPromise = waitForVideoEvent(
        video,
        ['loadedmetadata'],
        NATIVE_VIDEO_METADATA_TIMEOUT_MS,
        signal,
      );
      video.src = url;
      video.load();
      await metadataPromise;
      throwIfAborted(signal);

      detectedDuration = video.duration;
      if (!video.videoWidth || !video.videoHeight) {
        throw new Error('Video stream has no decodable dimensions');
      }

      const seekableEnd =
        video.seekable && video.seekable.length > 0
          ? video.seekable.end(video.seekable.length - 1)
          : Number.NaN;
      const timestamps = computeSampleTimestamps(detectedDuration);
      const frames = [];

      for (const timestampSeconds of timestamps) {
        throwIfAborted(signal);
        const seekTarget = clampSeekTarget(timestampSeconds, detectedDuration, seekableEnd);
        const timestamp = Math.max(0, Math.round(seekTarget * 10) / 10);

        try {
          if (Math.abs(video.currentTime - seekTarget) < 0.001) {
            if (video.readyState < 2) {
              await waitForVideoEvent(
                video,
                ['loadeddata', 'canplay', 'seeked'],
                NATIVE_VIDEO_SEEK_TIMEOUT_MS,
                signal,
              );
            }
          } else {
            const seekPromise = waitForVideoEvent(
              video,
              ['seeked'],
              NATIVE_VIDEO_SEEK_TIMEOUT_MS,
              signal,
            );
            video.currentTime = seekTarget;
            await seekPromise;
          }
          throwIfAborted(signal);

          ctx.clearRect(0, 0, VIDEO_FRAME_WIDTH, VIDEO_FRAME_HEIGHT);
          ctx.drawImage(video, 0, 0, VIDEO_FRAME_WIDTH, VIDEO_FRAME_HEIGHT);
          const imageData = ctx.getImageData(0, 0, VIDEO_FRAME_WIDTH, VIDEO_FRAME_HEIGHT);
          const rgba = new Uint8Array(
            imageData.data.buffer,
            imageData.data.byteOffset,
            imageData.data.byteLength,
          );
          if (rgba.length === VIDEO_FRAME_WIDTH * VIDEO_FRAME_HEIGHT * 4) {
            frames.push({
              rgba,
              width: VIDEO_FRAME_WIDTH,
              height: VIDEO_FRAME_HEIGHT,
              timestamp,
            });
          } else {
            frames.push({ timestamp, skipped: true });
          }
        } catch (error) {
          if (isAbortError(error) || signal?.aborted) throw createAbortError();
          if (video.error) throw error;
          // Record unseekable timestamp as skipped and continue to remaining samples.
          frames.push({ timestamp, skipped: true });
        }
      }

      return { frames, duration: detectedDuration };
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) {
        throw createAbortError();
      }
      error.detectedDuration = detectedDuration;
      throw error;
    } finally {
      try {
        video.pause();
      } catch {}
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  async function extractVideoFramesWithFfmpeg(file, signal, duration = Number.NaN) {
    throwIfAborted(signal);
    let activeFfmpeg = null;
    const onAbort = () => {
      terminateFfmpeg(activeFfmpeg);
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      throwIfAborted(signal);
      const ffmpegPromise = getFfmpeg().then((instance) => {
        activeFfmpeg = instance;
        if (signal?.aborted) {
          terminateFfmpeg(instance);
        }
        return instance;
      });
      const ffmpeg = await raceWithAbort(ffmpegPromise, signal);
      throwIfAborted(signal);
      const inputName = `input-${Date.now()}-${safeFfmpegName(file.name)}`;
      const timestamps = computeSampleTimestamps(duration);
      const frames = [];

      const bytes = new Uint8Array(await raceWithAbort(file.arrayBuffer(), signal));
      throwIfAborted(signal);
      await raceWithAbort(ffmpeg.writeFile(inputName, bytes), signal);
      try {
        for (const timestampSeconds of timestamps) {
          throwIfAborted(signal);
          const timestamp = Math.max(0, Math.round(timestampSeconds * 10) / 10);
          const outputName = `frame-${String(timestamp).replace('.', '-')}-${Date.now()}.rgba`;
          const args = [
            '-ss',
            String(timestamp),
            '-i',
            inputName,
            '-frames:v',
            '1',
            '-vf',
            `scale=${VIDEO_FRAME_WIDTH}:${VIDEO_FRAME_HEIGHT},format=rgba`,
            '-f',
            'rawvideo',
            outputName,
          ];
          const code = await raceWithAbort(ffmpeg.exec(args), signal);
          throwIfAborted(signal);
          if (code !== 0) {
            frames.push({ timestamp, skipped: true });
            continue;
          }
          const data = await raceWithAbort(ffmpeg.readFile(outputName), signal);
          throwIfAborted(signal);
          if (data?.length === VIDEO_FRAME_WIDTH * VIDEO_FRAME_HEIGHT * 4) {
            frames.push({
              rgba: data,
              width: VIDEO_FRAME_WIDTH,
              height: VIDEO_FRAME_HEIGHT,
              timestamp,
            });
          } else {
            frames.push({ timestamp, skipped: true });
          }
          try {
            await ffmpeg.deleteFile(outputName);
          } catch {}
        }
      } finally {
        if (!signal?.aborted) {
          try {
            await ffmpeg.deleteFile(inputName);
          } catch {}
        }
      }

      throwIfAborted(signal);
      if (!frames.some((frame) => !frame?.skipped && frame?.rgba)) {
        throw new Error(t('video.no_frames') || 'No decodable video frames were extracted');
      }
      return frames;
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) {
        terminateFfmpeg(activeFfmpeg);
        throw createAbortError();
      }
      throw error;
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
  }

  async function extractVideoFrames(file, signal) {
    throwIfAborted(signal);
    if (typeof window.__AICHECK_TEST_FRAME_EXTRACTOR__ === 'function') {
      return await raceWithAbort(
        window.__AICHECK_TEST_FRAME_EXTRACTOR__(file, null, signal),
        signal,
      );
    }

    let detectedDuration = Number.NaN;
    try {
      const nativeResult = await extractVideoFramesNative(file, signal);
      detectedDuration = nativeResult.duration;
      if (nativeResult.frames.some((frame) => !frame?.skipped && frame?.rgba)) {
        return nativeResult.frames;
      }
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) {
        throw createAbortError();
      }
      if (Number.isFinite(error?.detectedDuration)) {
        detectedDuration = error.detectedDuration;
      }
      console.warn('Native video frame extraction failed; falling back to FFmpeg', error);
    }

    return await extractVideoFramesWithFfmpeg(file, signal, detectedDuration);
  }

  function mergeImageWatermarkReport(baseReport, watermarkReport) {
    const watermarkSignals = watermarkReport?.signals || [];
    const limitations = dedupe([
      ...(baseReport.limitations || []),
      ...(watermarkReport?.limitations || []),
    ]);
    if (!watermarkSignals.length) {
      return {
        ...baseReport,
        limitations,
      };
    }

    const signals = [...(baseReport.signals || []), ...watermarkSignals];
    return {
      ...baseReport,
      signals,
      limitations,
      ai_generated: true,
      overall_confidence: strongestConfidence(signals),
      // Pixel watermarks are heuristics, so they never raise this to "declared".
      evidence_level:
        baseReport.evidence_level === 'none' ? 'heuristic' : baseReport.evidence_level,
    };
  }

  function mergeFrameReports(baseReport, frameReports) {
    const normalizedSamples = (frameReports || []).map((entry) => {
      if (entry && ('skipped' in entry || 'report' in entry)) {
        const ts = Number(entry.timestamp_seconds ?? entry.timestamp ?? 0);
        const report = entry.report || null;
        return {
          timestamp_seconds: Number.isFinite(ts) ? Math.max(0, Math.round(ts * 10) / 10) : 0,
          skipped: Boolean(entry.skipped || !report),
          signals: report?.signals || [],
          limitations: report?.limitations || [],
        };
      }
      const signals = entry?.signals || [];
      return {
        timestamp_seconds: 0,
        skipped: false,
        signals,
        limitations: entry?.limitations || [],
      };
    });

    const frameTimeline = normalizedSamples
      .map((sample) => {
        const status = sample.skipped ? 'skipped' : sample.signals.length > 0 ? 'flagged' : 'clean';
        return {
          timestamp_seconds: sample.timestamp_seconds,
          status,
          signal_count: sample.signals.length,
          strongest_confidence:
            sample.signals.length > 0 ? strongestConfidence(sample.signals) : 'none',
        };
      })
      .sort((a, b) => a.timestamp_seconds - b.timestamp_seconds);

    const frameSignals = normalizedSamples.flatMap((sample) => sample.signals);
    const limitations = dedupe([
      ...(baseReport.limitations || []),
      ...normalizedSamples.flatMap((sample) => sample.limitations),
    ]);
    const cleanBaseReport = { ...baseReport };
    delete cleanBaseReport.frame_sampling_skipped;

    if (!frameSignals.length) {
      return {
        ...cleanBaseReport,
        frame_timeline: frameTimeline,
        limitations,
      };
    }

    const signals = [...(baseReport.signals || []), ...frameSignals];
    return {
      ...cleanBaseReport,
      signals,
      frame_timeline: frameTimeline,
      limitations,
      ai_generated: true,
      overall_confidence: strongestConfidence(signals),
      // Frame watermarks are heuristics, so they never raise this to "declared".
      evidence_level:
        baseReport.evidence_level === 'none' ? 'heuristic' : baseReport.evidence_level,
    };
  }

  function withLimitation(report, limitation) {
    return {
      ...report,
      limitations: dedupe([...(report.limitations || []), limitation]),
    };
  }

  // ─── Render: selected files ──────────────────────────────────────
  function renderSelectedFiles(files, { updateStatus = true } = {}) {
    const previewMap = syncQueuePreviews(files);
    if (!files.length) {
      fileMetaEl.classList.add('hidden');
      fileMetaEl.innerHTML = '';
      if (updateStatus) setStatus(t('status.no_file'));
      return;
    }
    fileMetaEl.classList.remove('hidden');
    const total = files.reduce((s, f) => s + f.size, 0);
    const removePrefix = t('queue.remove_aria') || 'Remove';
    const disabledAttr = isAnalyzing || isFetchingUrl ? 'disabled' : '';
    const headerHtml =
      files.length >= 2
        ? `
        <div class="file-queue-header">
          <span class="file-queue-summary">
            <strong>${files.length} ${escapeHtml(t('upload.files.selected') || 'files selected')}</strong>
            <span>${escapeHtml(formatBytes(total))}</span>
          </span>
          <button type="button" class="queue-clear-btn" ${disabledAttr}>${escapeHtml(t('queue.clear_all') || 'Clear all')}</button>
        </div>
      `
        : '';
    const chipsHtml = files
      .map((file, idx) => {
        const preview = previewMap.get(fileQueueKey(file));
        const thumbHtml = renderMediaThumbHtml(preview, { variant: 'chip', alt: '' });
        return `
      <li class="file-chip">
        ${thumbHtml}
        <span class="file-chip-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>
        <span class="file-chip-size">${escapeHtml(formatBytes(file.size))}</span>
        <button type="button" class="file-chip-remove" data-remove-index="${idx}" aria-label="${escapeHtml(`${removePrefix} ${file.name}`)}" ${disabledAttr}>&times;</button>
      </li>
    `;
      })
      .join('');
    fileMetaEl.innerHTML = `${headerHtml}<ul class="file-queue-list" role="list">${chipsHtml}</ul>`;
    if (updateStatus) {
      setStatus((t('status.selected') || 'Selected: ') + files.map((f) => f.name).join(', '));
    }
  }

  // ─── Render: active report view ──────────────────────────────────
  function renderActiveView({ flash = false } = {}) {
    if (activeViewState.mode === 'empty') return;

    emptyStateEl.classList.add('hidden');
    reportEl.classList.remove('hidden');

    if (flash) {
      // Draw the eye to the fresh report
      const resultCard = document.getElementById('result-card');
      if (resultCard) {
        resultCard.classList.remove('flash');
        void resultCard.offsetWidth; // restart the animation
        resultCard.classList.add('flash');
      }
    }

    const expertOn = expertModeEl?.checked ?? false;

    if (activeViewState.mode === 'shared') {
      renderSharedReceipt(reportEl, activeViewState.model);
      return;
    }

    if (activeViewState.mode === 'single' || activeViewState.mode === 'history') {
      const canRunManualFrames =
        activeViewState.mode === 'single' &&
        Boolean(activeViewState.entry?.file) &&
        Boolean(activeViewState.report?.frame_sampling_skipped);
      renderResult(reportEl, activeViewState.report, {
        expert: expertOn,
        preview: activeViewState.preview || null,
        checkedAt: activeViewState.checkedAt,
        onRunFrameSampling: canRunManualFrames
          ? () => runManualVideoFrameAnalysis([activeViewState.entry], 0)
          : null,
      });
      return;
    }

    if (activeViewState.mode === 'single_error') {
      const { entry, preview } = activeViewState;
      const thumbHtml = renderMediaThumbHtml(preview, { variant: 'batch', alt: '' });
      const disabledAttr = isAnalyzing ? ' disabled' : '';
      reportEl.innerHTML = `
        <div class="single-error-card" role="alert">
          <div class="single-error-header">
            ${thumbHtml}
            <span class="badge error">${escapeHtml(t('batch.status_error') || 'Error')}</span>
            <strong class="batch-item-name">${escapeHtml(entry.file?.name || '—')}</strong>
          </div>
          <p class="batch-item-error-msg" data-single-error-msg></p>
          <div class="single-error-actions">
            <button type="button" class="share-btn single-retry-btn" data-single-retry${disabledAttr}>${escapeHtml(t('status.retry') || 'Retry')}</button>
            <button type="button" class="share-btn single-choose-btn" data-single-choose${disabledAttr}>${escapeHtml(t('status.choose_another_file') || 'Choose another file')}</button>
          </div>
        </div>
      `;
      const msgEl = reportEl.querySelector('[data-single-error-msg]');
      if (msgEl) msgEl.textContent = entry.error || t('status.analysis_failed');
      reportEl.querySelector('[data-single-retry]')?.addEventListener('click', () => {
        retryFailedEntries([entry], [0]);
      });
      reportEl.querySelector('[data-single-choose]')?.addEventListener('click', () => {
        if (isAnalyzing) return;
        fileInput.value = '';
        fileInput.click();
      });
      return;
    }

    if (activeViewState.mode !== 'batch') return;

    const { results, previewMap } = activeViewState;
    const getActiveFilter = () =>
      activeViewState.mode === 'batch' && BATCH_FILTERS.includes(activeViewState.filter)
        ? activeViewState.filter
        : 'all';

    // Summary bar for batch
    const aiCount = results.filter((r) => !r.error && r.report?.ai_generated).length;
    const errorCount = results.filter((r) => Boolean(r.error) || !r.report).length;
    const filterFallbacks = {
      all: 'All',
      ai: 'AI detected',
      none: 'No signals',
      high: 'High',
      medium: 'Medium',
      low: 'Low',
      error: 'Failed',
    };
    const initialFilter = getActiveFilter();
    const filterPillsHtml = BATCH_FILTERS.map((key) => {
      const count = filterBatchResults(results, key).length;
      const isActive = key === initialFilter;
      const label = t(`batch.filter.${key}`) || filterFallbacks[key];
      return `<button type="button" class="batch-filter-pill${isActive ? ' is-active' : ''}" data-batch-filter="${key}" aria-pressed="${isActive ? 'true' : 'false'}">${escapeHtml(label)} <span class="batch-filter-count">${count}</span></button>`;
    }).join('');

    const errorBadgeHtml =
      errorCount > 0
        ? `<span class="badge error" data-batch-error-count>${errorCount} ${escapeHtml(t('batch.failed') || 'failed')}</span>`
        : '';

    const retryFailedBtnHtml =
      errorCount > 0
        ? `<button type="button" class="share-btn batch-retry-failed-btn" id="retry-failed-btn"${isAnalyzing ? ' disabled' : ''}>${escapeHtml(t('batch.retry_failed') || 'Retry failed')}</button>`
        : '';

    const summaryHtml = `
      <div class="batch-summary">
        <div class="batch-summary-top">
          <div class="batch-summary-meta">
            <strong>${results.length} ${escapeHtml(t('batch.files') || 'files')}</strong> —
            <span class="badge ${aiCount > 0 ? 'high' : 'none'}">${aiCount} ${escapeHtml(t('batch.ai_detected') || 'AI signals detected')}</span>
            ${errorBadgeHtml}
            <span class="batch-visible-count" data-batch-visible-count></span>
          </div>
          <div class="batch-actions">
            ${retryFailedBtnHtml}
            <button type="button" class="share-btn" id="share-btn">${escapeHtml(t('share.button') || '📋 Copy Report')}</button>
            <button type="button" class="share-btn batch-export-btn" id="export-csv-btn">${escapeHtml(t('batch.export_csv') || 'Export CSV')}</button>
            <button type="button" class="share-btn batch-export-btn" id="export-json-btn">${escapeHtml(t('batch.export_json') || 'Export JSON')}</button>
            <span class="batch-copy-status sr-only" role="status" aria-live="polite"></span>
          </div>
        </div>
        <div class="batch-filters" role="group" aria-label="${escapeHtml(t('batch.filter.label') || 'Filter results')}">
          ${filterPillsHtml}
        </div>
      </div>
      <div class="batch-results">
        ${results
          .map((r, i) => {
            const preview = previewMap.get(`${i}::${fileQueueKey(r.file)}`) || null;
            const thumbHtml = renderMediaThumbHtml(preview, { variant: 'batch', alt: '' });
            if (r.error || !r.report) {
              return `
          <details class="batch-item batch-item--error" data-batch-idx="${i}" open>
            <summary class="batch-item-header">
              ${thumbHtml}
              <span class="badge error">${escapeHtml(t('batch.status_error') || 'Error')}</span>
              <span class="batch-item-name">${escapeHtml(r.file.name)}</span>
            </summary>
            <div class="batch-item-body batch-item-body--error" data-batch-idx="${i}"></div>
          </details>
        `;
            }
            return `
          <details class="batch-item" data-batch-idx="${i}" ${i === 0 ? 'open' : ''}>
            <summary class="batch-item-header">
              ${thumbHtml}
              <span class="badge ${r.report.overall_confidence || 'none'}">${escapeHtml(labelForConfidence(r.report.overall_confidence, t))}</span>
              <span class="batch-item-name">${escapeHtml(r.file.name)}</span>
            </summary>
            <div class="batch-item-body" data-batch-idx="${i}"></div>
          </details>
        `;
          })
          .join('')}
        <div class="batch-empty-filter hidden" role="status">${escapeHtml(t('batch.filter.empty') || 'No files match this filter.')}</div>
      </div>
    `;
    reportEl.innerHTML = summaryHtml;
    // Render each batch item via renderResult or safe textContent for errors
    results.forEach((r, i) => {
      const bodyEl = reportEl.querySelector(`.batch-item-body[data-batch-idx="${i}"]`);
      if (!bodyEl) return;
      if (r.error || !r.report) {
        const msgEl = document.createElement('p');
        msgEl.className = 'batch-item-error-msg';
        msgEl.setAttribute('role', 'alert');
        msgEl.textContent = r.error || t('status.analysis_failed');

        const actionsEl = document.createElement('div');
        actionsEl.className = 'batch-item-error-actions';
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'share-btn batch-retry-item-btn';
        retryBtn.dataset.retryIndex = String(i);
        retryBtn.disabled = isAnalyzing;
        retryBtn.textContent = t('batch.retry_item') || t('status.retry') || 'Retry';
        retryBtn.addEventListener('click', () => {
          retryFailedEntries(results, [i]);
        });
        actionsEl.appendChild(retryBtn);

        bodyEl.replaceChildren(msgEl, actionsEl);
        return;
      }
      const preview = previewMap.get(`${i}::${fileQueueKey(r.file)}`) || null;
      const canRunManualFrames = Boolean(r.file) && Boolean(r.report?.frame_sampling_skipped);
      renderResult(bodyEl, r.report, {
        expert: expertOn,
        preview,
        checkedAt: r.checkedAt,
        onRunFrameSampling: canRunManualFrames
          ? () => runManualVideoFrameAnalysis(results, i)
          : null,
      });
    });

    const applyBatchFilter = (filter, { announce = false } = {}) => {
      const nextFilter = BATCH_FILTERS.includes(filter) ? filter : 'all';
      if (activeViewState.mode === 'batch') {
        activeViewState.filter = nextFilter;
      }
      let visibleCount = 0;
      reportEl.querySelectorAll('.batch-item').forEach((itemEl) => {
        const idx = Number(itemEl.dataset.batchIdx);
        const visible = matchesBatchFilter(results[idx], nextFilter);
        itemEl.classList.toggle('hidden', !visible);
        if (visible) visibleCount += 1;
      });
      reportEl.querySelectorAll('.batch-filter-pill').forEach((pillEl) => {
        const active = pillEl.dataset.batchFilter === nextFilter;
        pillEl.classList.toggle('is-active', active);
        pillEl.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      const countEl = reportEl.querySelector('[data-batch-visible-count]');
      const tpl = t('batch.visible_count') || 'Showing {visible} of {total} files';
      const visibleText = tpl
        .replace('{visible}', String(visibleCount))
        .replace('{total}', String(results.length));
      if (countEl) {
        countEl.textContent = visibleText;
      }
      if (announce) {
        const filterMessage =
          visibleCount === 0
            ? t('batch.filter.empty') || 'No files match this filter.'
            : visibleText;
        if (statusEl.classList.contains('has-action')) {
          const batchStatusEl = reportEl.querySelector('.batch-copy-status');
          if (batchStatusEl) announceStatus(batchStatusEl, filterMessage);
        } else {
          setStatus(filterMessage);
        }
      }
      const emptyEl = reportEl.querySelector('.batch-empty-filter');
      if (emptyEl) emptyEl.classList.toggle('hidden', visibleCount > 0);
      const isEmpty = visibleCount === 0;
      ['share-btn', 'export-csv-btn', 'export-json-btn'].forEach((id) => {
        const btn = document.getElementById(id);
        if (btn) btn.disabled = isEmpty;
      });
    };

    applyBatchFilter(initialFilter);

    reportEl.querySelector('.batch-filters')?.addEventListener('click', (event) => {
      const pill = event.target?.closest?.('.batch-filter-pill[data-batch-filter]');
      if (!pill) return;
      applyBatchFilter(pill.dataset.batchFilter, { announce: true });
    });

    document.getElementById('retry-failed-btn')?.addEventListener('click', () => {
      retryFailedEntries(results);
    });
    document.getElementById('share-btn')?.addEventListener('click', () => {
      copyReport(filterBatchResults(results, getActiveFilter()));
    });
    document.getElementById('export-csv-btn')?.addEventListener('click', () => {
      const currentFilter = getActiveFilter();
      const subset = filterBatchResults(results, currentFilter);
      if (!subset.length) return;
      const csv = buildBatchCsv(subset, deriveEvidenceState);
      const suffix = currentFilter === 'all' ? '' : `-${currentFilter}`;
      downloadBlob(
        `aicheck365-batch-report${suffix}.csv`,
        new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      );
      ga('report_exported', { format: 'batch_csv' });
    });
    document.getElementById('export-json-btn')?.addEventListener('click', () => {
      const currentFilter = getActiveFilter();
      const subset = filterBatchResults(results, currentFilter);
      if (!subset.length) return;
      const json = buildBatchJson(results, subset, currentFilter, deriveEvidenceState);
      const suffix = currentFilter === 'all' ? '' : `-${currentFilter}`;
      downloadBlob(
        `aicheck365-batch-report${suffix}.json`,
        new Blob([json], { type: 'application/json;charset=utf-8' }),
      );
      ga('report_exported', { format: 'batch_json' });
    });
  }

  // ─── Render: multi-file reports ──────────────────────────────────
  function renderReports(results, { filter = 'all', flash = true } = {}) {
    if (!results?.length) {
      reportPreviews.clear();
      activeViewState = { mode: 'empty' };
      return;
    }
    forgetSharedReceipt();

    const previewMap = reportPreviews.sync(
      results.map((r, idx) => ({
        key: `${idx}::${fileQueueKey(r.file)}`,
        file: r.file,
      })),
    );

    if (results.length === 1) {
      const single = results[0];
      const singlePreview = previewMap.get(`0::${fileQueueKey(single.file)}`) || null;
      if (single.error || !single.report) {
        activeViewState = {
          mode: 'single_error',
          entry: single,
          preview: singlePreview,
        };
        renderActiveView({ flash });
        return;
      }
      renderSingleReport(single.report, {
        mode: 'single',
        flash,
        preview: singlePreview,
        rawReport: single.rawReport || null,
        frameAnalysisFailed: Boolean(single.frameAnalysisFailed),
        imageWatermarkFailed: Boolean(single.imageWatermarkFailed),
        checkedAt: single.checkedAt,
        entry: single,
      });
      return;
    }

    activeViewState = {
      mode: 'batch',
      results,
      previewMap,
      filter: BATCH_FILTERS.includes(filter) ? filter : 'all',
    };
    renderActiveView({ flash });
  }

  function renderSingleReport(
    report,
    {
      mode = 'single',
      flash = false,
      preview = null,
      rawReport = null,
      frameAnalysisFailed = false,
      imageWatermarkFailed = false,
      checkedAt = Date.now(),
      entry = null,
    } = {},
  ) {
    forgetSharedReceipt();
    if (!preview) reportPreviews.clear();
    activeViewState = {
      mode: mode === 'history' ? 'history' : 'single',
      report,
      rawReport: rawReport || null,
      frameAnalysisFailed: Boolean(frameAnalysisFailed),
      imageWatermarkFailed: Boolean(imageWatermarkFailed),
      preview,
      checkedAt,
      entry: mode === 'history' ? null : entry,
    };
    renderActiveView({ flash });
  }

  // ─── Share / copy ────────────────────────────────────────────────
  async function copyReport(results) {
    if (!results?.length) return;
    const btn = document.getElementById('share-btn');
    const liveStatus = reportEl.querySelector('.batch-copy-status');
    const tr = (key, fallback) => {
      const value = t(key);
      return value && value !== key ? value : fallback;
    };
    const fileLabel = tr('share.field.file', 'File');
    const resultLabel = tr('share.field.result', 'Result');
    const confidenceLabel = tr('share.field.confidence', 'Confidence');
    const originLabel = tr('share.field.declared_origin', 'Declared origin');
    const evidenceLabel = tr('share.field.evidence', 'Evidence');
    const signalsLabel = tr('share.field.signals', 'Signals');
    const aiDetectedText = tr('share.result.ai', 'AI signals detected');
    const noSignalsText = tr('share.result.none', 'No AI signals found');
    const heuristicNote = tr(
      'share.evidence.heuristic',
      'heuristic clues only, not declared by the file',
    );
    const footer = tr('share.footer', 'Analyzed by AICheck365 (aicheck365.com)');
    const lines = results
      .map(({ file, report, error }) => {
        if (error || !report) {
          return [
            `File: ${file?.name || '—'}`,
            'Result: Analysis error',
            `Error: ${error || t('status.analysis_failed')}`,
            `\nAnalyzed by AICheck365 (aicheck365.com)`,
          ].join('\n');
        }
        const signals = (report.signals || [])
          .map((s) => `  • [${labelForConfidence(s.confidence, t)}] ${s.description}`)
          .join('\n');
        const { origin } = deriveEvidenceState(report);
        return [
          `${fileLabel}: ${report.file_name || file?.name || '—'}`,
          `${resultLabel}: ${report.ai_generated ? aiDetectedText : noSignalsText}`,
          `${confidenceLabel}: ${labelForConfidence(report.overall_confidence, t)}`,
          origin ? `${originLabel}: ${origin}` : '',
          report.evidence_level === 'heuristic' ? `${evidenceLabel}: ${heuristicNote}` : '',
          `${signalsLabel}: ${(report.signals || []).length}`,
          signals ? `\n${signalsLabel}:\n${signals}` : '',
          `\n${footer}`,
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n---\n\n');

    let ok;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable');
      await navigator.clipboard.writeText(lines);
      ok = true;
    } catch {
      ok = false;
    }

    const feedbackText = ok
      ? t('share.copied') || '✓ Copied!'
      : t('share.copy_failed') || 'Copy failed';
    setStatus(feedbackText, { isError: !ok });

    if (btn) {
      if (btn._copyResetTimer) window.clearTimeout(btn._copyResetTimer);
      btn.textContent = feedbackText;
      btn.classList.toggle('copied', ok);
      btn.classList.toggle('copy-failed', !ok);
      if (liveStatus) {
        liveStatus.textContent = '';
        liveStatus.textContent = feedbackText;
      }
      btn._copyResetTimer = window.setTimeout(() => {
        btn.textContent = t('share.button') || '📋 Copy Report';
        btn.classList.remove('copied', 'copy-failed');
        btn._copyResetTimer = null;
      }, 2000);
    }
  }

  // ─── Utils ───────────────────────────────────────────────────────
  function syncQueueControls() {
    const busy = isAnalyzing || isFetchingUrl;
    fileMetaEl.querySelectorAll('.file-chip-remove, .queue-clear-btn').forEach((btn) => {
      btn.disabled = busy;
    });
  }

  function syncRetryControls() {
    reportEl
      .querySelectorAll(
        '.batch-retry-item-btn, .batch-retry-failed-btn, [data-single-retry], [data-single-choose]',
      )
      .forEach((btn) => {
        btn.disabled = isAnalyzing;
      });
    statusEl?.querySelectorAll('.status-retry-btn').forEach((btn) => {
      btn.disabled = isAnalyzing;
    });
  }

  function syncAnalyzeButton({ focusFallbacks } = {}) {
    const busy = isAnalyzing || isFetchingUrl;
    const fallbacks = focusFallbacks || [analyzeBtn, urlInputEl, urlLoadBtn, fileInput];
    runWithFocusHandoff({
      control: cancelBtn,
      fallbacks,
      update: () => {
        analyzeBtn.disabled = !selectedFiles.length || busy;
        analyzeBtn.textContent = isAnalyzing ? t('btn.running') : t('btn.idle');
        if (cancelBtn) {
          cancelBtn.classList.toggle('hidden', !busy);
          cancelBtn.disabled = !busy;
          cancelBtn.textContent = t('btn.cancel');
        }
        syncQueueControls();
        syncUrlControls();
        syncRetryControls();
      },
    });
  }

  function isSupportedMedia(file) {
    return isSupportedImage(file) || isSupportedVideo(file) || isSupportedAudio(file);
  }

  function isSupportedImage(file) {
    return (
      /^image\/(jpeg|png|webp|gif|bmp|tiff)$/.test(file.type) ||
      /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(file.name)
    );
  }

  function isSupportedVideo(file) {
    return (
      /^video\/(mp4|quicktime|x-m4v|webm|x-msvideo|avi)$/.test(file.type) ||
      /\.(mp4|mov|m4v|webm|avi)$/i.test(file.name)
    );
  }

  function isSupportedAudio(file) {
    return (
      /^audio\/(mpeg|mp3|wav|x-wav|wave|mp4|m4a|x-m4a)$/.test(file.type) ||
      /\.(mp3|wav|m4a)$/i.test(file.name)
    );
  }

  function mediaTypeFromName(name) {
    if (/\.(mp3|wav|m4a)$/i.test(name)) return 'audio';
    if (/\.(mp4|mov|m4v|webm|avi)$/i.test(name)) return 'video';
    if (/\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(name)) return 'image';
    return 'unknown';
  }

  function safeFfmpegName(name) {
    return (name || 'video').replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '') || 'video';
  }

  function strongestConfidence(signals) {
    const rank = { high: 3, medium: 2, low: 1 };
    return signals.reduce((best, signal) => {
      const current = (signal.confidence || '').toLowerCase();
      return (rank[current] || 0) > (rank[best] || 0) ? current : best;
    }, 'none');
  }

  function dedupe(items) {
    return Array.from(new Set(items.filter(Boolean)));
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB'];
    let value = bytes / 1024,
      i = 0;
    while (value >= 1024 && i < units.length - 1) {
      value /= 1024;
      i++;
    }
    return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[i]}`;
  }

  function setStatus(message, options = false) {
    const opts = typeof options === 'boolean' ? { isError: options } : options || {};
    lastStatusSpec = opts.messageKey || opts.retryKey ? { ...opts, message } : null;
    const link = opts.link
      ? {
          ...opts.link,
          label: opts.link.label || t('status.url_open_link') || 'Open media URL ↗',
        }
      : undefined;
    announceStatus(statusEl, message, {
      ...opts,
      link,
      retryLabel: opts.retryLabel || t('status.retry') || '重试',
      canRetry: () => !isAnalyzing,
    });
  }

  // ─── Open-sample button ──────────────────────────────────────────
  const openSampleBtn = document.querySelector('#open-sample');
  // Load a specific sample file (by its public fileRef) into the detector and analyze it.
  async function loadSampleIntoDetector(fileRef, id) {
    if (isFetchingUrl) abortActiveUrlFetch('superseded');
    if (!fileRef) {
      setStatus(t('sample.soon') || '样本即将上线');
      return;
    }
    try {
      setStatus(t('status.loading_engine') || '正在加载样本…');
      // Start WASM engine download concurrently with the sample media fetch;
      // attach a no-op catch so a rejected preload does not emit an unhandled
      // rejection if fetching the sample fails first (analyzeBtn awaits ensureWasm).
      ensureWasm().catch(() => {});
      const res = await fetch(fileRef);
      if (!res.ok) throw new Error(`Failed to fetch sample: ${res.status}`);
      const blob = await res.blob();
      // Keep the neutral served name: ids such as "google-veo-…" would trigger the
      // file-name rule and add a signal the sample does not really have.
      const file = new File([blob], fileRef.split('/').pop().split(/[?#]/)[0], { type: blob.type });
      selectedFiles = [file];
      renderSelectedFiles(selectedFiles);
      syncAnalyzeButton();
      await runAnalysis();
    } catch (err) {
      console.error(err);
      setStatus(t('status.sample_load_failed'), {
        isError: true,
        messageKey: 'status.sample_load_failed',
        retryKey: 'status.retry',
        retryLabel: t('status.retry'),
        onRetry: () => loadSampleIntoDetector(fileRef, id),
      });
    }
  }

  openSampleBtn?.addEventListener('click', async () => {
    if (isFetchingUrl) abortActiveUrlFetch('superseded');
    ga('sample_opened', { input_source: 'cta' });
    ensureWasm().catch(() => {});
    let samplesData = [];
    try {
      // Fetch the samples data (served from web/public/data, available in dev + prod)
      const res = await fetch('/data/samples.json').catch(() => null);
      if (res?.ok) samplesData = await res.json();
    } catch {
      samplesData = [];
    }
    if (!Array.isArray(samplesData) || samplesData.length === 0) {
      setStatus(t('sample.soon') || '样本即将上线');
      return;
    }
    await loadSampleIntoDetector(samplesData[0]?.fileRef, samplesData[0]?.id);
  });

  // Activate any sample trigger button (inside sample cards or tool pages) to analyze that sample.
  function handleSampleCard(trigger) {
    const fileRef = trigger?.dataset?.fileRef;
    if (!fileRef) return;
    ga('sample_opened', {
      input_source: trigger.closest('.sample-card') ? 'card' : 'tool_page',
      sample: trigger.dataset.sampleId || '',
    });
    document.querySelector('#upload-zone')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    loadSampleIntoDetector(fileRef, trigger.dataset.sampleId);
  }
  document.addEventListener('click', (e) => {
    const trigger = e.target?.closest?.('button[data-file-ref]');
    if (!trigger) return;
    if (window.getSelection?.()?.toString().trim()) return;
    handleSampleCard(trigger);
  });
}
