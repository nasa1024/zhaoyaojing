import { deriveEvidenceState } from './state.js';
import { t as builtinT } from './i18n.js';
import { parseC2paProvenance, renderProvenanceHtml } from './c2pa-provenance.js';
import { ga } from '/scripts/client-helpers.js';

const SIG_CLASS = {
  verified: 'sig-verified',
  neutral: 'sig-neutral',
  weak: 'sig-weak',
  fail: 'sig-fail',
  unknown: 'sig-unknown',
};
const LEVEL_CLASS = {
  verified: 'sig-verified',
  weak: 'sig-weak',
  unknown: 'sig-unknown',
  fail: 'sig-fail',
};

// Evidence-level human labels keyed by derived state level
const LEVEL_LABEL = {
  verified: { key: 'result.level.a', fallback: '签名有效' },
  weak: { key: 'result.level.b', fallback: '弱信号（未签名元数据）' },
  unknown: { key: 'result.level.c', fallback: '未发现可识别信号' },
  fail: { key: 'result.level.d', fallback: '验证失败 / 字段冲突' },
};

// Keywords that qualify a signal as an editing/creation-software clue (not AI tool)
const EDIT_KEYWORDS = [
  'software',
  '软件',
  '编辑',
  '导出',
  'premiere',
  'photoshop',
  'ffmpeg',
  'lightroom',
  'capcut',
  '剪映',
];
const COMPRESS_KEYWORDS = [
  '压缩',
  '截图',
  '转码',
  '导出',
  '转发',
  '壓縮',
  '圧縮',
  '압축',
  'compress',
  'screenshot',
  'transcod',
];

function esc(v) {
  return String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

// detect.js injects its own translator via setTranslator(t) once i18n loads.
// Until then we use i18n's own t directly: i18n resolves currentLang at import
// time, so rendering a result before detect.js finishes bootstrapping still
// gets the right language instead of falling back to the Chinese copy below.
let _t = null;
export function setTranslator(fn) {
  _t = fn;
}
function tt(key, fallback) {
  try {
    const translate = _t || builtinT;
    const v = translate ? translate(key) : null;
    return v && v !== key ? v : fallback;
  } catch {
    return fallback;
  }
}

const STATE_COPY = {
  A: { key: 'result.state.a', fallback: '发现可验证的来源凭证', level: 'verified' },
  B: { key: 'result.state.b', fallback: '发现 AI 相关元数据', level: 'weak' },
  C: { key: 'result.state.c', fallback: '未发现可识别的来源信号', level: 'unknown' },
  D: { key: 'result.state.d', fallback: '来源声明无法完成验证', level: 'fail' },
};
// State B without any declaration in the file
const HEURISTIC_COPY = {
  state: { key: 'result.heuristic.state', fallback: '仅有启发式线索' },
  level: { key: 'result.heuristic.level', fallback: '启发式线索（文件未声明）' },
  note: {
    key: 'result.heuristic.note',
    fallback:
      '这些线索来自文件名、缺失的相机字段或画面统计。文件里没有写明由 AI 生成，不能据此下结论。',
  },
};
// State D when the signing certificate has expired but the signature matches
const EXPIRED_COPY = {
  state: { key: 'result.expired.state', fallback: '签名证书已过期' },
  level: { key: 'result.expired.level', fallback: '签名与内容一致，证书已过期' },
  note: {
    key: 'result.expired.note',
    fallback:
      '签名与文件内容一致，说明签名之后没有被改动。但证书已过期，无法确认签名时证书是否有效，所以这份来源声明不能算已验证。',
  },
};
const ORIGIN_SCOPE = {
  model_id: '具体模型',
  backend: '后端或软件版本',
  series: '模型系列',
  provider: '只写明工具或厂商',
  ai_only: '只写明由 AI 生成',
};
const ORIGIN_SIGNATURE = {
  trusted: '有效，签发者在信任列表内',
  valid: '有效',
  valid_untrusted: '有效，签发者不在本站信任列表内',
  expired: '证书已过期',
  invalid: '未通过校验',
};
const STATE_DISCLAIMER = {
  C: {
    key: 'result.state.c.note',
    fallback:
      '这不能证明文件由人类创作。来源信息可能从未写入，也可能在截图、压缩、转码或重新导出时被删除。',
  },
  D: {
    key: 'result.state.d.note',
    fallback: '文件包含来源信息，但签名失效或字段之间存在冲突，不能给出确定性来源结论。',
  },
};

// A browser can still hold an older cached i18n.js without some of these labels.
// Then keep the earlier layout instead of showing the Chinese fallbacks on every
// language's page.
const hasOriginLabels = () => tt('result.origin', '') !== '';

// Copy that replaces the default text of the state, if this result needs any.
function specialCopy(d) {
  let copy = null;
  if (d.state === 'B' && d.heuristicOnly) copy = HEURISTIC_COPY;
  if (d.certificateExpired) copy = EXPIRED_COPY;
  return copy && tt(copy.state.key, '') ? copy : null;
}

function reportPreviewBadge(preview, fileName) {
  const mime = (preview?.mime || '').toLowerCase();
  const name = (preview?.name || fileName || '').toLowerCase();
  if (preview?.kind === 'document' || mime === 'application/pdf' || /\.pdf$/i.test(name)) {
    return 'PDF';
  }
  if (mime === 'image/heic' || /\.heic$/i.test(name)) return 'HEIC';
  if (mime === 'image/heif' || /\.heif$/i.test(name)) return 'HEIF';
  if (mime === 'image/avif' || /\.avif$/i.test(name)) return 'AVIF';
  if (mime === 'image/tiff' || /\.tiff?$/i.test(name)) return 'TIFF';
  return 'IMG';
}

function renderReportPreview(preview, fileName) {
  if (!preview || typeof preview.url !== 'string' || !preview.url.startsWith('blob:')) return '';
  const altText = fileName || tt('preview.label', '媒体预览');
  if (preview.kind === 'document') {
    const badge = reportPreviewBadge(preview, fileName);
    return `<div class="report-preview" data-preview-kind="document">
      <div class="report-preview-badge" role="img" aria-label="${esc(altText)}">${esc(badge)}</div>
    </div>`;
  }
  if (preview.kind === 'audio') {
    return `<div class="report-preview" data-preview-kind="audio">
      <audio class="report-preview-media report-preview-audio" src="${esc(preview.url)}" preload="metadata" controls aria-label="${esc(altText)}"></audio>
    </div>`;
  }
  if (preview.kind === 'video') {
    return `<div class="report-preview" data-preview-kind="video">
      <video class="report-preview-media" src="${esc(preview.url)}" preload="metadata" muted playsinline controls aria-label="${esc(altText)}"></video>
    </div>`;
  }
  const fallbackBadge = reportPreviewBadge(preview, fileName);
  return `<div class="report-preview" data-preview-kind="image">
    <img class="report-preview-media" src="${esc(preview.url)}" alt="${esc(altText)}" loading="lazy" decoding="async" data-fallback-badge="${esc(fallbackBadge)}" />
  </div>`;
}

function formatFrameTimestamp(seconds) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  if (safe >= 60) {
    const mins = Math.floor(safe / 60);
    const secs = (safe % 60).toFixed(1).padStart(4, '0');
    return `${mins}:${secs}`;
  }
  return `${safe.toFixed(1)}s`;
}

function parseFrameTimestampSeconds(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const secMatch = trimmed.match(/^(\d+(?:\.\d+)?)s$/i);
  if (secMatch) {
    const parsed = Number(secMatch[1]);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  const minSecMatch = trimmed.match(/^(\d+):(\d+(?:\.\d+)?)$/);
  if (minSecMatch) {
    const parsed = Number(minSecMatch[1]) * 60 + Number(minSecMatch[2]);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

function fillTimelineTemplate(template, vars) {
  let out = String(template || '');
  for (const [key, value] of Object.entries(vars)) {
    out = out.replaceAll(`{${key}}`, String(value ?? ''));
  }
  return out;
}

function renderFrameTimeline(report, { hasLiveVideo = false, canRunFrameSampling = false } = {}) {
  const timeline = Array.isArray(report?.frame_timeline) ? report.frame_timeline : [];
  const skippedByDefault = Boolean(report?.frame_sampling_skipped) && timeline.length === 0;
  if (!timeline.length && !skippedByDefault) return '';

  const title = tt('video.timeline.title', '视频帧时间线');

  if (skippedByDefault) {
    const notice = tt(
      'video.timeline.skipped_notice',
      '容器元数据已命中信号，默认跳过视频帧抽样。',
    );
    const runBtn = canRunFrameSampling
      ? `<button type="button" class="frame-timeline-run-btn" data-action="run-frame-sampling">${esc(tt('video.timeline.run_frames', '执行视频帧抽样'))}</button>`
      : '';
    return `<section class="frame-timeline frame-timeline--skipped" aria-label="${esc(title)}">
      <div class="frame-timeline-head">
        <span class="frame-timeline-title">${esc(title)}</span>
        ${runBtn}
      </div>
      <p class="frame-timeline-skipped-msg">${esc(notice)}</p>
    </section>`;
  }

  const flaggedCount = timeline.filter((entry) => entry?.status === 'flagged').length;
  const summary =
    flaggedCount > 0
      ? fillTimelineTemplate(tt('video.timeline.summary', '已抽样 {total} 帧 · {flagged} 帧命中'), {
          total: timeline.length,
          flagged: flaggedCount,
        })
      : fillTimelineTemplate(tt('video.timeline.summary_clean', '已抽样 {total} 帧 · 未命中水印'), {
          total: timeline.length,
        });

  const pillsHtml = timeline
    .map((entry) => {
      const ts = Number(entry?.timestamp_seconds);
      const safeTs = Number.isFinite(ts) ? Math.max(0, Math.round(ts * 10) / 10) : 0;
      const status =
        entry?.status === 'flagged' || entry?.status === 'skipped' ? entry.status : 'clean';
      const conf = String(entry?.strongest_confidence || 'none').toLowerCase();
      const signalCount = Number(entry?.signal_count) || 0;
      const timeLabel = formatFrameTimestamp(safeTs);
      const statusFallback = status === 'flagged' ? '命中' : status === 'skipped' ? '跳过' : '正常';
      const statusLabel = tt(`video.timeline.status.${status}`, statusFallback);
      const ariaLabel = fillTimelineTemplate(
        tt('video.timeline.seek_aria', '跳转到 {time}（{status}）'),
        { time: timeLabel, status: statusLabel },
      );
      const disabledAttr = hasLiveVideo ? '' : ' disabled aria-disabled="true"';
      const countBadge =
        status === 'flagged' && signalCount > 0
          ? `<span class="frame-timeline-pill-count">${signalCount}</span>`
          : '';
      const confAttr = status === 'flagged' ? ` data-confidence="${esc(conf)}"` : '';
      return `<button type="button" class="frame-timeline-pill frame-timeline-pill--${status}" data-seek-seconds="${safeTs}" data-frame-status="${status}"${confAttr} aria-pressed="false" aria-label="${esc(ariaLabel)}"${disabledAttr}>
        <span class="frame-timeline-pill-dot" aria-hidden="true"></span>
        <span class="frame-timeline-pill-time mono">${esc(timeLabel)}</span>
        <span class="frame-timeline-pill-status">${esc(statusLabel)}</span>
        ${countBadge}
      </button>`;
    })
    .join('');

  const historyNote = hasLiveVideo
    ? ''
    : `<p class="frame-timeline-note">${esc(tt('video.timeline.history_note', '历史记录不含视频本体，重新拖入原视频即可点击跳转预览。'))}</p>`;

  return `<section class="frame-timeline" aria-label="${esc(title)}">
    <div class="frame-timeline-head">
      <span class="frame-timeline-title">${esc(title)}</span>
      <span class="frame-timeline-summary">${esc(summary)}</span>
    </div>
    <div class="frame-timeline-strip" role="group" aria-label="${esc(title)}">
      ${pillsHtml}
    </div>
    ${historyNote}
  </section>`;
}

// `checkedAt` is when the file was analyzed. Receipts carry that date even if the
// report is reopened from the history later.
export function renderResult(
  container,
  report,
  { expert = false, preview = null, checkedAt = Date.now(), onRunFrameSampling = null } = {},
) {
  const d = deriveEvidenceState(report);
  if (expert) ga('expert_mode_enabled', {});
  const sc = STATE_COPY[d.state];
  const special = specialCopy(d);
  const expired = special === EXPIRED_COPY;
  const levelClass = LEVEL_CLASS[special ? 'weak' : sc.level];
  const sections = [];

  // 1. Conclusion summary (state badge + semantic color + optional live media preview)
  const stateCopy = special?.state || sc;
  const stateLabel = tt(stateCopy.key, stateCopy.fallback);
  // Surface the AI-detected / no-signals headline that regression tests rely on
  const hasSignals = (report.signals || []).length > 0;
  const headlineText = hasSignals
    ? tt('report.ai_yes', '检测到 AI 来源信号')
    : tt('report.ai_no', '未检测到 AI 来源信号');
  const hasLiveVideo = Boolean(
    preview &&
    preview.kind === 'video' &&
    typeof preview.url === 'string' &&
    preview.url.startsWith('blob:'),
  );
  const previewHtml = renderReportPreview(preview, report.file_name);
  const summaryBody = `<div class="evidence-summary">
    <span class="sig ${levelClass}">${esc(stateLabel)}</span>
    <strong class="case-file-name">${esc(report.file_name || '—')}</strong>
    <span class="ai-verdict">${esc(headlineText)}</span>
  </div>`;
  sections.push(
    previewHtml
      ? `<div class="report-hero">${previewHtml}<div class="report-hero-summary">${summaryBody}</div></div>`
      : summaryBody,
  );

  // 1b. Timestamped video frame timeline strip (directly below video preview / hero)
  const timelineHtml = renderFrameTimeline(report, {
    hasLiveVideo,
    canRunFrameSampling: typeof onRunFrameSampling === 'function',
  });
  if (timelineHtml) sections.push(timelineHtml);

  // 2. Evidence note for states C and D, and for results with their own copy
  const note = special?.note || STATE_DISCLAIMER[d.state];
  if (note) {
    sections.push(`<p class="evidence-note">${esc(tt(note.key, note.fallback))}</p>`);
  }

  // 2a. State D: surface the specific failure / conflict reasons (state.js fills d.conflicts)
  if (d.state === 'D' && !expired && (d.conflicts || []).length) {
    const CONFLICT_LABEL = {
      'signature-invalid': tt(
        'result.conflict.signature',
        '数字签名验证失败：来源声明存在，但无法被验证。',
      ),
      'field-conflict': tt(
        'result.conflict.fields',
        '字段之间存在冲突：例如相机 EXIF 与 AI 工具标记同时出现。',
      ),
    };
    const items = d.conflicts.map((c) => `<li>${esc(CONFLICT_LABEL[c] || c)}</li>`).join('');
    sections.push(
      `<div class="conflict-block"><h3>${esc(tt('result.conflict', '失败 / 冲突详情'))}</h3><ul class="conflict-list">${items}</ul></div>`,
    );
  }

  // 2b. Standalone "证据等级" (Evidence Level) block — Fix 1
  const ll = special?.level || LEVEL_LABEL[sc.level];
  const levelLabel = tt(ll.key, ll.fallback);
  sections.push(`<div class="evidence-level-section">
    <h3>${esc(tt('result.level', '证据等级'))}</h3>
    <div class="evidence-level"><span class="sig ${levelClass}">${esc(levelLabel)}</span> <span>${esc(levelLabel)}</span></div>
  </div>`);

  // 2c. Origin the file itself declares
  if (report.attribution && hasOriginLabels()) sections.push(renderOrigin(report.attribution));

  // 2d. C2PA Provenance tree, signer details, and action timeline (default view)
  const provHtml = renderC2paProvenance(report);
  if (provHtml) sections.push(provHtml);

  // Summary grid: mime_type, mode etc. (for regression: video/mp4 must appear)
  sections.push(`<div class="summary-grid">
    <div class="summary-item">
      <div class="label">${esc(tt('report.label.filename', '文件名'))}</div>
      <div class="value">${esc(report.file_name || '—')}</div>
    </div>
    <div class="summary-item">
      <div class="label">${esc(tt('report.label.mime', '文件类型'))}</div>
      <div class="value">${esc(report.mime_type || 'unknown')}</div>
    </div>
    <div class="summary-item">
      <div class="label">${esc(tt('report.label.media_type', 'Media'))}</div>
      <div class="value">${esc(report.media_type || 'image')}</div>
    </div>
    <div class="summary-item">
      <div class="label">${esc(tt('report.label.mode', '模式'))}</div>
      <div class="value">${esc(report.mode || 'browser-image')}</div>
    </div>
    <div class="summary-item">
      <div class="label">${esc(tt('report.label.signals', '信号数'))}</div>
      <div class="value">${(report.signals || []).length}</div>
    </div>
  </div>`);

  // 3. Found signals (Evidence Cards)
  const found = report.signals || [];
  sections.push(
    `<h3>${esc(tt('result.found', '发现的信号'))}</h3>` +
      (found.length
        ? `<div class="signal-list">${found.map((s) => renderEvidenceCard(s, { hasLiveVideo })).join('')}</div>`
        : `<p class="muted">${esc(tt('result.none', '无'))}</p>`),
  );

  // 4. Not-found signals
  sections.push(`<h3>${esc(tt('result.notfound', '未发现的信号'))}</h3>${renderNotFound(report)}`);

  // 5. Propagation / edit clues — Fix 2
  sections.push(renderClues(report));

  // 6. Raw fields / expert mode
  if (expert) sections.push(renderExpert(report));

  // 7. Limitations
  const lims = report.limitations || [];
  sections.push(
    `<h3>${esc(tt('result.limits', '限制说明'))}</h3><ul class="limitation-list">${
      lims.map((l) => `<li>${esc(l)}</li>`).join('') || `<li>${esc(tt('result.none', '无'))}</li>`
    }</ul>`,
  );

  // 8. Next-steps decision tree. The C/D steps look for screenshots and
  // recompression, which a matching signature rules out.
  sections.push(
    `<h3>${esc(tt('result.next', '下一步建议'))}</h3>${renderNextSteps(expired ? 'A' : d.state)}`,
  );

  // 8b. SynthID Detector handoff: the pixel watermark survives the metadata
  // stripping that empties state C, and it cross-checks SynthID partners.
  const synthid = renderSynthidHandoff(report, d.state);
  if (synthid) sections.push(synthid);

  // 9/10. Related platform profiles + knowledge articles
  sections.push(renderRelatedLinks(report));

  // 11. Receipt export mount point (attribute avoids duplicate IDs in batch mode)
  sections.push(`<div data-receipt-mount></div>`);

  ga('result_status_viewed', { state: d.state });
  container.innerHTML = sections.join('\n');

  // evidence_card_expanded: cards render open, so no event fires on initial
  // render — only when the user toggles one back open after collapsing it.
  container.querySelectorAll('details.evidence-card').forEach((card) => {
    card.addEventListener('toggle', () => {
      if (card.open)
        ga('evidence_card_expanded', {
          evidence_source: card.querySelector('.signal-source')?.textContent || '',
        });
    });
  });

  container.querySelector('#synthid-handoff')?.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a) ga('synthid_handoff_clicked', { target: a.dataset.synthidTarget || '', state: d.state });
  });

  // platform_page_clicked / related_guide_clicked: delegated click tracking on
  // the related-links nav. Params carry only the destination path (no private data).
  container.querySelector('#related-links')?.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (href.includes('/platforms/')) ga('platform_page_clicked', { href });
    else if (href.includes('/blog/')) ga('related_guide_clicked', { href });
  });

  // Delegated click-to-seek and manual frame sampling handlers scoped to this report container
  if (container._aicheckResultClickHandler) {
    container.removeEventListener('click', container._aicheckResultClickHandler);
  }
  const onResultClick = (e) => {
    const runBtn = e.target?.closest?.('button[data-action="run-frame-sampling"]');
    if (runBtn && container.contains(runBtn)) {
      if (runBtn.disabled || typeof onRunFrameSampling !== 'function') return;
      runBtn.disabled = true;
      runBtn.textContent = tt('video.timeline.running_frames', '正在抽样视频帧…');
      onRunFrameSampling();
      return;
    }

    const seekBtn = e.target?.closest?.('button[data-seek-seconds]');
    if (!seekBtn || !container.contains(seekBtn) || seekBtn.disabled) return;
    const targetSeconds = Number(seekBtn.dataset.seekSeconds);
    if (!Number.isFinite(targetSeconds)) return;
    const video = container.querySelector('video.report-preview-media');
    if (!video) return;

    const duration = video.duration;
    const maxSeek =
      Number.isFinite(duration) && duration > 0 ? Math.max(0, duration - 0.001) : null;
    const clamped =
      maxSeek !== null ? Math.min(Math.max(0, targetSeconds), maxSeek) : Math.max(0, targetSeconds);
    try {
      video.currentTime = clamped;
    } catch {}

    container.querySelectorAll('.frame-timeline-pill[data-seek-seconds]').forEach((pill) => {
      const pillTs = Number(pill.dataset.seekSeconds);
      const active =
        pill === seekBtn || (Number.isFinite(pillTs) && Math.abs(pillTs - targetSeconds) < 0.05);
      pill.classList.toggle('is-active', active);
      pill.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  };
  container._aicheckResultClickHandler = onResultClick;
  container.addEventListener('click', onResultClick);

  import('./receipt.js')
    .then((m) =>
      m.mountReceipt(container.querySelector('[data-receipt-mount]'), report, tt, checkedAt),
    )
    .catch(() => {});
}

// Read-only view of a summary that came from a #receipt= link. Nothing in it was
// checked on this page, so it never looks like a normal result.
export function renderSharedReceipt(container, model) {
  if (!container || !model) return;
  const rows = model.lines
    .map((line) => `<dt>${esc(line.label)}</dt><dd>${esc(line.value)}</dd>`)
    .join('');
  // Same wording as a normal report, including heuristic-only and expired results.
  const stateCopy = specialCopy(model)?.state || STATE_COPY[model.state];
  const stateLabel = tt(stateCopy.key, model.conclusion);
  container.innerHTML = `<div class="shared-receipt" data-shared-receipt>
    <p class="notice warning shared-receipt-banner">${esc(tt('receipt.share_banner', 'Shared summary read from the link. No media file was uploaded, and this page has not checked the file. Anyone can edit such a link, so check the original file yourself.'))}</p>
    <h3>${esc(stateLabel)}</h3>
    <dl class="origin-list" lang="en">${rows}</dl>
    <p lang="en">${esc(model.conclusion)}</p>
    <p class="muted" lang="en">${esc(model.disclaimer)}</p>
    <div data-receipt-mount></div>
    <a class="btn-primary shared-receipt-cta" href="#upload-zone">${esc(tt('receipt.share_verify_cta', 'Check a file now'))}</a>
  </div>`;
  import('./receipt.js')
    .then((m) => m.mountSharedReceipt?.(container.querySelector('[data-receipt-mount]'), model, tt))
    .catch(() => {});
}

function renderOrigin(a) {
  const lookup = (group, fallbacks, value) =>
    value && tt(`result.origin.${group}.${value}`, fallbacks[value] || value);
  const items = [
    ['model', '模型', a.product_alias ? `${a.model} (${a.product_alias})` : a.model],
    ['tool', '工具或厂商', a.tool],
    ['scope', '精确程度', lookup('scope', ORIGIN_SCOPE, a.scope)],
    ['signature', 'C2PA 签名', lookup('signature', ORIGIN_SIGNATURE, a.c2pa_validation)],
    ['field', '依据字段', a.evidence_field],
  ]
    .filter(([, , value]) => value)
    .map(
      ([key, fallback, value]) =>
        `<dt>${esc(tt(`result.origin.${key}`, fallback))}</dt><dd data-origin="${key}">${esc(value)}</dd>`,
    )
    .join('');
  return `<div class="origin-section">
    <h3>${esc(tt('result.origin', '文件声明的来源'))}</h3>
    <dl class="origin-list">${items}</dl>
  </div>`;
}

function buildProvenanceLabels() {
  if (!tt('c2pa.prov.title', '')) return {};
  const opt = (key) => {
    const val = tt(key, '');
    return val || undefined;
  };
  const group = (prefix, keys) => {
    const out = {};
    for (const k of keys) {
      const val = opt(`${prefix}.${k}`);
      if (val) out[k] = val;
    }
    return out;
  };
  return {
    sectionTitle: opt('c2pa.prov.title'),
    signerTitle: opt('c2pa.prov.signer'),
    treeTitle: opt('c2pa.prov.tree'),
    timelineTitle: opt('c2pa.prov.timeline'),
    issuer: opt('c2pa.prov.issuer'),
    commonName: opt('c2pa.prov.common_name'),
    signedAt: opt('c2pa.prov.signed_at'),
    algorithm: opt('c2pa.prov.algorithm'),
    generator: opt('c2pa.prov.generator'),
    format: opt('c2pa.prov.format'),
    sourceType: opt('c2pa.prov.source_type'),
    softwareAgent: opt('c2pa.prov.software_agent'),
    parameters: opt('c2pa.prov.parameters'),
    validation: opt('c2pa.prov.validation'),
    activeManifest: opt('c2pa.prov.active_manifest'),
    noEmbeddedManifest: opt('c2pa.prov.no_manifest'),
    cycleDetected: opt('c2pa.prov.cycle'),
    depthTruncated: opt('c2pa.prov.truncated'),
    actionsCount: opt('c2pa.prov.actions_count'),
    ingredientsCount: opt('c2pa.prov.ingredients_count'),
    trust: group('c2pa.prov.trust', ['trusted', 'valid', 'expired', 'invalid', 'unsigned']),
    nodeStatus: group('c2pa.prov.status', ['trusted', 'valid', 'expired', 'invalid', 'unknown']),
    relationships: group('c2pa.prov.rel', ['parentOf', 'componentOf', 'inputTo']),
    actions: group('c2pa.action', [
      'c2pa.created',
      'c2pa.edited',
      'c2pa.opened',
      'c2pa.placed',
      'c2pa.cropped',
      'c2pa.resized',
      'c2pa.converted',
      'c2pa.color_adjustments',
      'c2pa.filtered',
      'c2pa.drawing',
      'c2pa.published',
      'c2pa.repackaged',
      'c2pa.transcoded',
      'c2pa.watermarked',
      'c2pa.unknown',
    ]),
    sourceTypes: group('c2pa.source', [
      'trainedAlgorithmicMedia',
      'compositeWithTrainedAlgorithmicMedia',
      'algorithmicMedia',
      'digitalCapture',
      'compositeCapture',
      'digitalArt',
      'humanEdits',
      'compositeSynthetic',
    ]),
  };
}

function renderC2paProvenance(report) {
  const prov = report?.provenance;
  if (!prov || (!prov.manifest && !prov.raw_json)) return '';
  const parsed = parseC2paProvenance(prov.raw_json, {
    state: prov.state,
    validationStatus: prov.validation_status,
  });
  if (!parsed && !prov.manifest) return '';
  return renderProvenanceHtml(parsed, {
    state: prov.state || 'unsigned',
    fallbackManifest: prov.manifest,
    labels: buildProvenanceLabels(),
    showSigner: true,
    wrapSection: true,
  });
}

// Confidence-level → CSS class. Never maps to sig-verified (green is reserved for signature).
// high→sig-neutral (teal/blue), medium→sig-weak (yellow), low/other→sig-unknown (grey).
const CONF_CLASS = { high: 'sig-neutral', medium: 'sig-weak', low: 'sig-unknown' };

// Fix 3: per-card badge always sig-neutral; confidence chip uses CONF_CLASS
function renderEvidenceCard(s, { hasLiveVideo = false } = {}) {
  const confKey = (s.confidence || 'low').toLowerCase();
  const confClass = CONF_CLASS[confKey] || SIG_CLASS.unknown;
  const details = (s.details || [])
    .map((x) => {
      if (x.key === 'frame_timestamp') {
        const ts = parseFrameTimestampSeconds(x.value);
        if (ts !== null) {
          const ariaLabel = fillTimelineTemplate(
            tt('video.timeline.seek_aria', '跳转到 {time}（{status}）'),
            {
              time: x.value,
              status: tt('video.timeline.status.flagged', '命中'),
            },
          );
          const disabledAttr = hasLiveVideo ? '' : ' disabled aria-disabled="true"';
          return `<li><span class="mono">${esc(x.key)}</span>: <button type="button" class="frame-seek-btn mono" data-seek-seconds="${ts}" aria-label="${esc(ariaLabel)}"${disabledAttr}>${esc(x.value)}</button></li>`;
        }
      }
      return `<li><span class="mono">${esc(x.key)}</span>: <span class="mono">${esc(x.value)}</span></li>`;
    })
    .join('');
  // Expandable Evidence Card: the head (source/confidence/tool) is the summary
  // and is always visible; the body (description + raw fields) collapses. Open
  // by default so nothing is hidden on first render; a toggle-to-open fires the
  // evidence_card_expanded analytics event (wired in renderResult).
  return `<details class="evidence-card" open>
    <summary class="evidence-card-head">
      <span class="signal-source mono sig sig-neutral">${esc(s.source || '')}</span>
      <span class="sig ${confClass}">${esc((s.confidence || 'low').toUpperCase())}</span>
      ${s.tool ? `<span class="tag-inline">${esc(s.tool)}</span>` : ''}
      ${s.model ? `<span class="tag-inline">${esc(s.model)}</span>` : ''}
      ${s.evidence === 'heuristic' && hasOriginLabels() ? `<span class="tag-inline">${esc(tt('result.heuristic', '启发式线索'))}</span>` : ''}
    </summary>
    <div class="evidence-card-body">
      <div>${esc(s.description || '')}</div>
      ${details ? `<ul class="detail-list">${details}</ul>` : ''}
    </div>
  </details>`;
}

function renderNotFound(report) {
  const layers = [
    ['C2PA', tt('layer.c2pa', 'C2PA 数字签名')],
    ['XMP', 'XMP'],
    ['EXIF', 'EXIF'],
    ['PNG', tt('layer.png', 'PNG 生成参数')],
    ['MP4', tt('layer.mp4', '视频容器/SEI')],
  ];
  const present = new Set((report.signals || []).map((s) => s.source));
  const items = layers
    .filter(([k]) => !present.has(k))
    .map(([, label]) => `<li><span class="sig sig-unknown">—</span> ${esc(label)}</li>`)
    .join('');
  return `<ul class="notfound-list">${items || `<li class="muted">${esc(tt('result.allfound', '所有层都发现了信号'))}</li>`}</ul>`;
}

// Fix 2: Propagation / edit clues section
function renderClues(report) {
  const heading = esc(tt('result.clues', '传播与编辑线索'));

  // Collect editing-software signals: no tool AND description contains edit keyword
  const editClues = (report.signals || [])
    .filter(
      (s) =>
        !s.tool && EDIT_KEYWORDS.some((kw) => (s.description || '').toLowerCase().includes(kw)),
    )
    .map((s) => s.description);

  // Collect limitations that mention compression/screenshot/transcode
  const limClues = (report.limitations || []).filter((l) =>
    COMPRESS_KEYWORDS.some((kw) => l.toLowerCase().includes(kw)),
  );

  const allClues = [...editClues, ...limClues];

  if (allClues.length > 0) {
    return `<h3>${heading}</h3><ul class="clues-list">${allClues.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`;
  }
  return `<h3>${heading}</h3><p class="clues-none">${esc(tt('result.clues.none', '未发现明显的编辑或传播线索（这既不能证明也不能否定文件被处理过）。'))}</p>`;
}

// Fix 4: stable ASCII i18n keys using index, Chinese text as fallback
function renderNextSteps(state) {
  const stepsCD = [
    '确认是否为原始文件',
    '尝试获取最早发布版本',
    '检查是否为截图',
    '检查是否经过聊天软件压缩',
    '谨慎参考视觉异常，不要单独依赖',
    '查看对应平台的已知标记',
    '对比其他来源文件',
  ];
  const stepsAB = [
    '查看该字段的含义',
    '查看平台指纹档案',
    '比较其他平台的来源声明',
    '查看相同平台真实样本',
    '导出检测报告',
  ];
  const isCD = state === 'C' || state === 'D';
  const list = isCD ? stepsCD : stepsAB;
  const prefix = isCD ? 'next.c.' : 'next.ab.';
  return `<ol class="next-steps">${list.map((x, i) => `<li>${esc(tt(prefix + i, x))}</li>`).join('')}</ol>`;
}

function renderExpert(report) {
  const prov = report.provenance || {};
  return `<details class="expert-block" open><summary>${esc(tt('result.expert', '专家模式'))}</summary>
    <div class="kv mono">provenance.state: ${esc(prov.state || 'unsigned')}</div>
    ${(prov.validation_status || []).map((v) => `<div class="kv mono">${esc(v.code || '')}</div>`).join('')}
    ${prov.raw_json ? `<pre class="mono raw-json">raw_json:\n${esc(prov.raw_json)}</pre>` : ''}
  </details>`;
}

// ── §9.2 (9/10): related platform profiles + knowledge articles ───────────────
// Map a detected tool / claim-generator substring to an existing platform-guide slug.
const PLATFORM_SLUGS = [
  ['firefly', 'firefly'],
  ['photoshop', 'firefly'],
  ['adobe', 'firefly'],
  ['dall', 'dall-e'],
  ['openai', 'dall-e'],
  ['chatgpt', 'dall-e'],
  ['gpt image', 'dall-e'],
  ['gpt-image', 'dall-e'],
  ['gpt-4o', 'dall-e'],
  ['gemini', 'gemini'],
  ['imagen', 'imagen'],
  ['midjourney', 'midjourney'],
  ['stable diffusion', 'stable-diffusion'],
  ['stability', 'stable-diffusion'],
  ['automatic1111', 'stable-diffusion'],
  ['a1111', 'stable-diffusion'],
  ['comfyui', 'comfyui'],
  ['flux', 'flux'],
  ['ideogram', 'ideogram'],
  ['leonardo', 'leonardo'],
  ['sora', 'sora'],
  ['kling', 'kling'],
  ['runway', 'runway'],
];

// Generators that embed SynthID (synthid.com: Google, OpenAI, NVIDIA, Kakao).
// Word-boundary match so e.g. "veo" does not fire inside another word.
const SYNTHID_PARTNER_RE =
  /\b(google|gemini|imagen|veo|lyria|nano banana|openai|dall-?e|gpt[- ]?(?:image|4o)|chatgpt|sora|nvidia|cosmos|kakao)\b/;
const SYNTHID_MEDIA = new Set(['image', 'video', 'audio']);

function renderSynthidHandoff(report, state) {
  const mime = report.mime_type || '';
  const media = report.media_type || mime.split('/')[0] || 'image';
  if (!SYNTHID_MEDIA.has(media)) return '';
  const m = (report.provenance && report.provenance.manifest) || {};
  const signals = report.signals || [];
  const namesPartner = (list, ...more) =>
    SYNTHID_PARTNER_RE.test(
      [...list.map((s) => `${s.tool || ''} ${s.description || ''}`), ...more]
        .join(' ')
        .toLowerCase(),
    );
  // Only what the file declares points to a partner. File names and stray bytes
  // in the media data are just clues.
  const declared = namesPartner(
    signals.filter((s) => s.evidence !== 'heuristic'),
    m.claim_generator || '',
  );
  const hinted = !declared && namesPartner(signals);
  if (!declared && !hinted && state !== 'C') return '';
  let body = tt(
    'result.synthid.none',
    '元数据可能已被截图或压缩洗掉，但 SynthID 隐形水印织在像素里，通常还在。如果文件可能来自 Google、OpenAI、NVIDIA 或 Kakao，可以用 Google 的 SynthID Detector 再查一次。',
  );
  if (declared) {
    body = tt(
      'result.synthid.partner',
      '这个文件的来源信号指向 SynthID 合作方（Google、OpenAI、NVIDIA、Kakao）。可以把同一个原文件上传到 Google 的 SynthID Detector，确认像素里的隐形水印是否还在。',
    );
  } else if (hinted) {
    // The general text above also fits when an older cached i18n.js lacks this label.
    body = tt('result.synthid.hint', body);
  }
  // The guide exists in zh-CN and English only; Chinese readers get zh-CN.
  const p = langPrefix();
  const guide = !p || p === '/zh-TW' ? '/blog/synthid-detector/' : '/en/blog/synthid-detector/';
  return `<div class="synthid-handoff" id="synthid-handoff">
    <h3>${esc(tt('result.synthid.title', '再查一层：SynthID 水印'))}</h3>
    <p>${esc(body)}</p>
    <p class="muted">${esc(tt('result.synthid.note', 'SynthID Detector 需要登录并把文件上传给 Google；本站不会代为上传。'))}</p>
    <nav class="related-links-inline" aria-label="${esc(tt('result.synthid.title', '再查一层：SynthID 水印'))}">
      <a href="https://synthid.com/" target="_blank" rel="noopener" data-synthid-target="portal">${esc(tt('result.synthid.cta', '打开 SynthID Detector'))} ↗</a>
      <a href="${guide}" data-no-localize data-synthid-target="guide">${esc(tt('result.synthid.guide', 'SynthID Detector 使用说明'))} →</a>
    </nav>
  </div>`;
}

function langPrefix() {
  try {
    const seg = (location.pathname || '').split('/').filter(Boolean)[0];
    const PREFIXED = ['zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR']; // zh-CN is the un-prefixed default
    return PREFIXED.includes(seg) ? `/${seg}` : '';
  } catch {
    return '';
  }
}

function detectedPlatformSlug(report) {
  const m = (report.provenance && report.provenance.manifest) || {};
  const hay = [
    ...(report.signals || []).map((s) => `${s.tool || ''} ${s.description || ''}`),
    m.claim_generator || '',
    m.digital_source_type || '',
  ]
    .join(' ')
    .toLowerCase();
  for (const [kw, slug] of PLATFORM_SLUGS) {
    if (hay.includes(kw)) return slug;
  }
  return null;
}

function renderRelatedLinks(report) {
  const p = langPrefix();
  const isVideo = report.media_type === 'video' || (report.mime_type || '').startsWith('video/');
  const guide = isVideo ? 'how-to-detect-ai-videos' : 'how-to-detect-ai-images';
  const links = [];
  const slug = detectedPlatformSlug(report);
  if (slug) {
    links.push(
      `<a href="${p}/platforms/${slug}/">${esc(tt('result.related.platform', '查看该平台检测指南'))} →</a>`,
    );
  }
  links.push(
    `<a href="${p}/platforms/">${esc(tt('result.related.platforms', '全部平台指南'))} →</a>`,
  );
  links.push(
    `<a href="${p}/blog/${guide}/">${esc(tt('result.related.guide', '相关检测指南'))} →</a>`,
  );
  links.push(
    `<a href="${p}/methodology/">${esc(tt('result.related.methodology', '方法论与限制'))} →</a>`,
  );
  return `<div class="related-row" id="related-links">
    <h3>${esc(tt('result.related', '相关阅读'))}</h3>
    <nav class="related-links-inline" aria-label="${esc(tt('result.related', '相关阅读'))}">${links.join('')}</nav>
  </div>`;
}
