import { ensureWasm, getFfmpeg, EngineLoadError } from './engine-loader.js';
import {
  saveHistory,
  renderHistory,
  isHistoryEnabled,
  setHistoryEnabled,
  clearHistory,
} from './history.js';
import { escapeHtml, labelForConfidence } from './format.js';

const i18nModuleUrl = '/scripts/i18n.js';
const renderModuleUrl = '/scripts/render.js';
const stateModuleUrl = '/scripts/state.js';
const [{ t, applyI18n, getCurrentLang }, { renderResult, setTranslator }, { deriveEvidenceState }] = await Promise.all([
  import(/* @vite-ignore */ i18nModuleUrl),
  import(/* @vite-ignore */ renderModuleUrl),
  import(/* @vite-ignore */ stateModuleUrl),
]);
setTranslator(t);

export function initDetector() {
  // ─── DOM refs ────────────────────────────────────────────────────
  const fileInput      = document.querySelector('#file-input');
  const analyzeBtn     = document.querySelector('#analyze-btn');
  const statusEl       = document.querySelector('#status');
  const reportEl       = document.querySelector('#report');
  const emptyStateEl   = document.querySelector('#empty-state');
  const fileMetaEl     = document.querySelector('#file-meta');
  const uploadZoneEl   = document.querySelector('#upload-zone');
  const historyListEl   = document.querySelector('#history-list');
  const historyToggleEl = document.querySelector('#history-toggle');
  const historyClearEl  = document.querySelector('#history-clear');
  const expertModeEl    = document.getElementById('expert-mode');

  let wasmApi          = null;
  let selectedFiles    = [];
  let isAnalyzing      = false;
  let lastSingleReport = null;
  let lastStatusSpec   = null;

  function syncHistoryToggle() {
    if (!historyToggleEl) return;
    historyToggleEl.setAttribute('aria-checked', isHistoryEnabled() ? 'true' : 'false');
  }

  function refreshHistory() {
    renderHistory({
      historyListEl,
      emptyStateEl,
      reportEl,
      t,
      locale: getCurrentLang(),
      renderSingleReport,
      clearBtnEl: historyClearEl,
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
  });

  historyClearEl?.addEventListener('click', () => {
    clearHistory();
    refreshHistory();
  });
  setStatus(t('status.ready'));
  if (fileInput?.files?.length) {
    selectedFiles = Array.from(fileInput.files).filter(isSupportedMedia);
    if (selectedFiles.length) renderSelectedFiles(selectedFiles);
  }
  syncAnalyzeButton();

  expertModeEl?.addEventListener('change', () => {
    if (lastSingleReport && !reportEl.classList.contains('hidden')) {
      renderResult(reportEl, lastSingleReport, { expert: expertModeEl.checked });
    }
  });

  document.addEventListener('langchange', () => {
    syncAnalyzeButton();
    refreshHistory();
    if (selectedFiles.length) renderSelectedFiles(selectedFiles);
    if (lastStatusSpec?.messageKey) {
      const retryLabel = lastStatusSpec.retryKey ? t(lastStatusSpec.retryKey) : lastStatusSpec.retryLabel;
      setStatus(t(lastStatusSpec.messageKey), { ...lastStatusSpec, retryLabel });
    }
    if (!reportEl.classList.contains('hidden') && reportEl._lastReports) {
      renderReports(reportEl._lastReports);
    } else if (lastSingleReport && !reportEl.classList.contains('hidden')) {
      renderResult(reportEl, lastSingleReport, { expert: expertModeEl?.checked ?? false });
    }
  });

  // ─── GA4 helper ──────────────────────────────────────────────────
  function ga(name, params = {}) {
    if (typeof window.gtag === 'function') window.gtag('event', name, params);
  }

  // ─── File selection ──────────────────────────────────────────────
  fileInput.addEventListener('change', (event) => {
    const files = Array.from(event.target.files || []);
    selectedFiles = files.filter(isSupportedMedia);
    if (selectedFiles.length) {
      ga('upload_started', { input_source: 'picker', file_count: selectedFiles.length, file_type: selectedFiles[0].type || mediaTypeFromName(selectedFiles[0].name) });
    }
    renderSelectedFiles(selectedFiles);
    syncAnalyzeButton();
  });

  ['dragenter', 'dragover'].forEach((name) => {
    uploadZoneEl.addEventListener(name, (e) => {
      e.preventDefault();
      uploadZoneEl.classList.add('drag-over');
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
    const valid = files.filter(isSupportedMedia);
    if (!valid.length) { setStatus(t('status.unsupported'), true); return; }
    selectedFiles = valid;
    ga('upload_started', { input_source: 'drop', file_count: valid.length, file_type: valid[0].type || mediaTypeFromName(valid[0].name) });
    fileInput.value = '';
    renderSelectedFiles(valid);
    syncAnalyzeButton();
  });

  // ─── Analyze ─────────────────────────────────────────────────────
  async function runAnalysis() {
    if (isAnalyzing) return;
    if (!selectedFiles.length) { setStatus(t('status.no_file'), true); return; }

    try {
      isAnalyzing = true;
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
      wasmApi = await ensureWasm();
      setStatus(t('status.analyzing'));
      ga('analysis_started', { file_count: selectedFiles.length });

      const results = [];
      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        setStatus(`${t('status.analyzing')} (${i + 1}/${selectedFiles.length})`);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const outcome = await analyzeFile(file, bytes);
        results.push({
          file,
          report: outcome.report,
          baseReport: outcome.baseReport,
          frameAnalysisFailed: outcome.frameAnalysisFailed,
        });
      }

      // Derive evidence state from the first result for the completion event
      const firstReport = results[0]?.report;
      const evidenceState = firstReport ? deriveEvidenceState(firstReport).state : 'C';
      const signalCount = (firstReport?.signals || []).length;
      const mediaType = firstReport?.media_type || (firstReport?.mime_type?.startsWith('video/') ? 'video' : 'image');
      ga('analysis_completed', {
        evidence_state: evidenceState,
        signal_count: signalCount,
        media_type: mediaType,
        file_count: results.length,
      });

      renderReports(results);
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
      ga('analysis_failed', { error_type: error?.code || error?.constructor?.name || 'UnknownError' });
    } finally {
      isAnalyzing = false;
      document.getElementById('report-skeleton')?.classList.add('hidden');
      syncAnalyzeButton();
    }
  }

  async function retryVideoFrames(results) {
    if (isAnalyzing) return;
    try {
      isAnalyzing = true;
      syncAnalyzeButton();
      setStatus(t('status.analyzing'));
      wasmApi = await ensureWasm();

      for (const entry of results) {
        if (!entry.frameAnalysisFailed) continue;
        try {
          const bytes = new Uint8Array(await entry.file.arrayBuffer());
          const frameReports = await analyzeVideoFrames(entry.file, bytes);
          entry.report = mergeFrameReports(entry.baseReport, frameReports);
          entry.frameAnalysisFailed = false;
        } catch (error) {
          console.warn('Video frame analysis retry failed', error);
          entry.report = withLimitation(entry.baseReport, t('video.frame_failed_detail'));
          entry.frameAnalysisFailed = true;
        }
      }

      renderReports(results);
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
      console.error(error);
      setStatus(t('video.frame_failed_detail'), {
        isError: true,
        messageKey: 'video.frame_failed_detail',
        retryKey: 'video.retry_frames',
        retryLabel: t('video.retry_frames'),
        onRetry: () => retryVideoFrames(results),
      });
    } finally {
      isAnalyzing = false;
      syncAnalyzeButton();
    }
  }

  analyzeBtn.addEventListener('click', runAnalysis);

  async function analyzeFile(file, bytes) {
    const report = wasmApi.analyzeMedia
      ? await wasmApi.analyzeMedia(bytes, file.name)
      : await wasmApi.analyzeImage(bytes, file.name);

    if (!shouldAnalyzeVideoFrames(file, report)) {
      return { report, baseReport: report, frameAnalysisFailed: false };
    }

    try {
      const frameReports = await analyzeVideoFrames(file, bytes);
      return {
        report: mergeFrameReports(report, frameReports),
        baseReport: report,
        frameAnalysisFailed: false,
      };
    } catch (error) {
      console.warn('Video frame analysis failed', error);
      return {
        report: withLimitation(report, t('video.frame_failed_detail')),
        baseReport: report,
        frameAnalysisFailed: true,
      };
    }
  }

  function shouldAnalyzeVideoFrames(file, report) {
    return isSupportedVideo(file)
      && wasmApi?.analyzeVideoFrameRgba
      && !(report.signals || []).length;
  }

  async function analyzeVideoFrames(file, bytes) {
    const frames = await extractVideoFrames(file, bytes);
    const reports = [];
    for (const frame of frames) {
      if (!frame?.rgba || !frame.width || !frame.height) continue;
      reports.push(await wasmApi.analyzeVideoFrameRgba(
        frame.rgba,
        Number(frame.width),
        Number(frame.height),
        Number(frame.timestamp ?? frame.timestamp_seconds ?? 0),
      ));
    }
    return reports;
  }

  async function extractVideoFrames(file, bytes) {
    if (typeof window.__AICHECK_TEST_FRAME_EXTRACTOR__ === 'function') {
      return await window.__AICHECK_TEST_FRAME_EXTRACTOR__(file, bytes);
    }

    const [ffmpeg, duration] = await Promise.all([
      getFfmpeg(),
      getVideoDuration(file),
    ]);
    const inputName = `input-${Date.now()}-${safeFfmpegName(file.name)}`;
    const outputWidth = 320;
    const outputHeight = 180;
    const timestamps = Number.isFinite(duration) && duration > 0
      ? [duration * 0.25, duration * 0.5, duration * 0.75]
      : [1, 2, 3];
    const frames = [];

    await ffmpeg.writeFile(inputName, bytes);
    try {
      for (const timestampSeconds of timestamps) {
        const timestamp = Math.max(0, Math.round(timestampSeconds * 10) / 10);
        const outputName = `frame-${String(timestamp).replace('.', '-')}-${Date.now()}.rgba`;
        const args = [
          '-ss', String(timestamp),
          '-i', inputName,
          '-frames:v', '1',
          '-vf', `scale=${outputWidth}:${outputHeight},format=rgba`,
          '-f', 'rawvideo',
          outputName,
        ];
        const code = await ffmpeg.exec(args);
        if (code !== 0) continue;
        const data = await ffmpeg.readFile(outputName);
        if (data?.length === outputWidth * outputHeight * 4) {
          frames.push({ rgba: data, width: outputWidth, height: outputHeight, timestamp });
        }
        try { await ffmpeg.deleteFile(outputName); } catch {}
      }
    } finally {
      try { await ffmpeg.deleteFile(inputName); } catch {}
    }

    if (!frames.length) {
      throw new Error(t('video.no_frames') || 'No decodable video frames were extracted');
    }
    return frames;
  }

  function getVideoDuration(file) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(file);
      let done = false;
      const timer = window.setTimeout(() => cleanup(Number.NaN), 3000);
      const cleanup = (value) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        URL.revokeObjectURL(url);
        video.removeAttribute('src');
        video.load();
        resolve(value);
      };
      video.preload = 'metadata';
      video.muted = true;
      video.onloadedmetadata = () => cleanup(video.duration);
      video.onerror = () => cleanup(Number.NaN);
      video.src = url;
    });
  }

  function mergeFrameReports(baseReport, frameReports) {
    const frameSignals = frameReports.flatMap((report) => report.signals || []);
    if (!frameSignals.length) return baseReport;

    const signals = [...(baseReport.signals || []), ...frameSignals];
    const limitations = [
      ...(baseReport.limitations || []),
      ...frameReports.flatMap((report) => report.limitations || []),
    ];
    return {
      ...baseReport,
      signals,
      limitations: dedupe(limitations),
      ai_generated: true,
      overall_confidence: strongestConfidence(signals),
    };
  }

  function withLimitation(report, limitation) {
    return {
      ...report,
      limitations: dedupe([...(report.limitations || []), limitation]),
    };
  }

  // ─── Render: selected files ──────────────────────────────────────
  function renderSelectedFiles(files) {
    if (!files.length) {
      fileMetaEl.classList.add('hidden');
      fileMetaEl.innerHTML = '';
      setStatus(t('status.no_file'));
      return;
    }
    fileMetaEl.classList.remove('hidden');
    if (files.length === 1) {
      const file = files[0];
      fileMetaEl.innerHTML = `
        <div>
          <strong>${escapeHtml(file.name)}</strong>
          <span>${escapeHtml(file.type || 'unknown')}</span>
        </div>
        <span>${escapeHtml(formatBytes(file.size))}</span>
      `;
    } else {
      const total = files.reduce((s, f) => s + f.size, 0);
      fileMetaEl.innerHTML = `
        <div>
          <strong>${files.length} ${t('upload.files.selected') || 'files selected'}</strong>
          <span>${files.map(f => escapeHtml(f.name)).join(', ')}</span>
        </div>
        <span>${escapeHtml(formatBytes(total))}</span>
      `;
    }
    setStatus((t('status.selected') || 'Selected: ') + files.map(f => f.name).join(', '));
  }

  // ─── Render: multi-file reports ──────────────────────────────────
  function renderReports(results) {
    reportEl._lastReports = results;
    emptyStateEl.classList.add('hidden');
    reportEl.classList.remove('hidden');

    // Draw the eye to the fresh report
    const resultCard = document.getElementById('result-card');
    if (resultCard) {
      resultCard.classList.remove('flash');
      void resultCard.offsetWidth; // restart the animation
      resultCard.classList.add('flash');
    }

    if (results.length === 1) {
      renderSingleReport(results[0].report);
      return;
    }

    // Summary bar for batch
    const aiCount = results.filter(r => r.report.ai_generated).length;
    const expertOn = expertModeEl?.checked ?? false;
    const summaryHtml = `
      <div class="batch-summary">
        <strong>${results.length} ${t('batch.files') || 'files'}</strong> —
        <span class="badge ${aiCount > 0 ? 'high' : 'none'}">${aiCount} ${t('batch.ai_detected') || 'AI signals detected'}</span>
        <button class="share-btn" id="share-btn">${t('share.button') || '📋 Copy Report'}</button>
      </div>
      <div class="batch-results">
        ${results.map((r, i) => `
          <details class="batch-item" ${i === 0 ? 'open' : ''}>
            <summary class="batch-item-header">
              <span class="badge ${r.report.overall_confidence || 'none'}">${escapeHtml(labelForConfidence(r.report.overall_confidence, t))}</span>
              <span class="batch-item-name">${escapeHtml(r.file.name)}</span>
            </summary>
            <div class="batch-item-body" data-batch-idx="${i}"></div>
          </details>
        `).join('')}
      </div>
    `;
    reportEl.innerHTML = summaryHtml;
    // Render each batch item via renderResult
    results.forEach((r, i) => {
      const bodyEl = reportEl.querySelector(`.batch-item-body[data-batch-idx="${i}"]`);
      if (bodyEl) renderResult(bodyEl, r.report, { expert: expertOn });
    });
    document.getElementById('share-btn')?.addEventListener('click', () => copyReport(results));
  }

  function renderSingleReport(report) {
    lastSingleReport = report;
    const expertOn = expertModeEl?.checked ?? false;
    renderResult(reportEl, report, { expert: expertOn });
  }

  function buildReportHtml(report) {
    const signals = report.signals || [];
    const signalCards = signals.length
      ? signals.map(renderSignalCard).join('')
      : `<div class="empty-state success-state">${escapeHtml(t('report.no_signals'))}</div>`;

    const limitations = (report.limitations || [])
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join('') || `<li>${escapeHtml(t('report.no_limitations'))}</li>`;

    return `
      <div class="summary-grid">
        <div class="summary-item">
          <div class="label">${escapeHtml(t('report.label.filename'))}</div>
          <div class="value">${escapeHtml(report.file_name || '—')}</div>
        </div>
        <div class="summary-item">
          <div class="label">${escapeHtml(t('report.label.mime'))}</div>
          <div class="value">${escapeHtml(report.mime_type || 'unknown')}</div>
        </div>
        <div class="summary-item">
          <div class="label">${escapeHtml(t('report.label.media_type') || 'Media')}</div>
          <div class="value">${escapeHtml(report.media_type || 'image')}</div>
        </div>
        <div class="summary-item">
          <div class="label">${escapeHtml(t('report.label.mode'))}</div>
          <div class="value">${escapeHtml(report.mode || 'browser-image')}</div>
        </div>
        <div class="summary-item">
          <div class="label">${escapeHtml(t('report.label.signals'))}</div>
          <div class="value">${signals.length}</div>
        </div>
      </div>
      <h3>${escapeHtml(t('report.heading.signals'))}</h3>
      <div class="signal-list">${signalCards}</div>
      <h3>${escapeHtml(t('report.heading.limits'))}</h3>
      <ul class="limitation-list">${limitations}</ul>
    `;
  }

  function renderSignalCard(signal) {
    const detailItems = (signal.details || [])
      .map((d) => `<li><strong>${escapeHtml(d.key)}：</strong>${escapeHtml(d.value)}</li>`)
      .join('');
    return `
      <article class="signal-card">
        <div class="signal-meta">
          <span class="signal-source">${escapeHtml(signal.source || 'UNKNOWN')}</span>
          <span class="badge ${escapeHtml(signal.confidence || 'low')}">${escapeHtml(labelForConfidence(signal.confidence, t))}</span>
          ${signal.tool ? `<span class="tag-inline">${escapeHtml(signal.tool)}</span>` : ''}
        </div>
        <div>${escapeHtml(signal.description || '')}</div>
        ${detailItems ? `<ul class="detail-list">${detailItems}</ul>` : ''}
      </article>
    `;
  }

  // ─── Share / copy ────────────────────────────────────────────────
  function copyReport(results) {
    const btn = document.getElementById('share-btn');
    const lines = results.map(({ file, report }) => {
      const signals = (report.signals || []).map(s => `  • [${s.confidence?.toUpperCase()}] ${s.description}`).join('\n');
      return [
        `File: ${report.file_name || file?.name || '—'}`,
        `Result: ${report.ai_generated ? 'AI signals detected' : 'No AI signals found'}`,
        `Confidence: ${(report.overall_confidence || 'none').toUpperCase()}`,
        `Signals: ${(report.signals || []).length}`,
        signals ? `\nSignals:\n${signals}` : '',
        `\nAnalyzed by AICheck365 (aicheck365.com)`,
      ].filter(Boolean).join('\n');
    }).join('\n\n---\n\n');

    navigator.clipboard.writeText(lines).then(() => {
      if (btn) {
        btn.textContent = t('share.copied') || '✓ Copied!';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.textContent = t('share.button') || '📋 Copy Report';
          btn.classList.remove('copied');
        }, 2000);
      }
    }).catch(() => {});
  }

  // ─── Utils ───────────────────────────────────────────────────────
  function syncAnalyzeButton() {
    analyzeBtn.disabled = !selectedFiles.length || isAnalyzing;
    analyzeBtn.textContent = isAnalyzing ? t('btn.running') : t('btn.idle');
  }

  function isSupportedMedia(file) {
    return isSupportedImage(file) || isSupportedVideo(file);
  }

  function isSupportedImage(file) {
    return /^image\/(jpeg|png|webp|gif|bmp|tiff)$/.test(file.type)
      || /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(file.name);
  }

  function isSupportedVideo(file) {
    return /^video\/(mp4|quicktime|x-m4v|webm|x-msvideo|avi)$/.test(file.type)
      || /\.(mp4|mov|m4v|webm|avi)$/i.test(file.name);
  }

  function mediaTypeFromName(name) {
    if (/\.(mp4|mov|m4v|webm|avi)$/i.test(name)) return 'video';
    if (/\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(name)) return 'image';
    return 'unknown';
  }

  function safeFfmpegName(name) {
    return (name || 'video')
      .replace(/[^a-z0-9._-]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      || 'video';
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
    let value = bytes / 1024, i = 0;
    while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
    return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[i]}`;
  }

  function setStatus(message, options = false) {
    const opts = typeof options === 'boolean' ? { isError: options } : (options || {});
    const isError = Boolean(opts.isError);
    lastStatusSpec = opts.messageKey ? { ...opts, message } : null;

    statusEl.replaceChildren();
    const textSpan = document.createElement('span');
    textSpan.className = 'status-text';
    textSpan.textContent = message;
    statusEl.appendChild(textSpan);

    const hasAction = typeof opts.onRetry === 'function';
    if (hasAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'status-retry-btn';
      btn.textContent = opts.retryLabel || t('status.retry') || '重试';
      btn.addEventListener('click', () => {
        if (isAnalyzing) return;
        opts.onRetry();
      });
      statusEl.appendChild(btn);
    }

    statusEl.classList.toggle('muted', !isError);
    statusEl.classList.toggle('error', isError);
    statusEl.classList.toggle('has-action', hasAction);
  }

  // ─── Open-sample button ──────────────────────────────────────────
  const openSampleBtn = document.querySelector('#open-sample');
  // Load a specific sample file (by its public fileRef) into the detector and analyze it.
  async function loadSampleIntoDetector(fileRef, id) {
    if (!fileRef) { setStatus(t('sample.soon') || '样本即将上线'); return; }
    try {
      setStatus(t('status.loading_engine') || '正在加载样本…');
      // Start WASM engine download concurrently with the sample media fetch;
      // attach a no-op catch so a rejected preload does not emit an unhandled
      // rejection if fetching the sample fails first (analyzeBtn awaits ensureWasm).
      ensureWasm().catch(() => {});
      const res = await fetch(fileRef);
      if (!res.ok) throw new Error(`Failed to fetch sample: ${res.status}`);
      const blob = await res.blob();
      const ext = (fileRef.split('.').pop() || 'bin').split(/[?#]/)[0];
      const file = new File([blob], `${id || 'sample'}.${ext}`, { type: blob.type });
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

  // Click (or keyboard-activate) any sample card to analyze that specific sample.
  function handleSampleCard(card) {
    const fileRef = card?.dataset?.fileRef;
    if (!fileRef) return;
    ga('sample_opened', { input_source: 'card', sample: card.dataset.sampleId || '' });
    document.querySelector('#upload-zone')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    loadSampleIntoDetector(fileRef, card.dataset.sampleId);
  }
  document.addEventListener('click', (e) => {
    const card = e.target?.closest?.('.sample-card[data-file-ref]');
    if (card) handleSampleCard(card);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target?.closest?.('.sample-card[data-file-ref]');
    if (card) { e.preventDefault(); handleSampleCard(card); }
  });
}
