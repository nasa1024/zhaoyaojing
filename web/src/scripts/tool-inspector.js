// Shared raw-metadata inspector island for /tools/ pages.
// Renders ONLY the verbatim engine return — no verdict, no confidence, no
// A/B/C/D state. Distinct from the homepage Detector by construction:
// it never imports state.js / deriveEvidenceState and renders under .tool-raw-*.
import { escapeHtml as esc } from './format.js';
import { ga } from './analytics.js';
import { downloadBlob } from './batch-export.js';
import { ensureWasm, EngineLoadError } from './engine-loader.js';
import { localizeInspectorReport, translateInspectorText } from './engine-messages.js';
import {
  fetchRemoteMedia,
  extractClipboardUrl,
  isEditableElement,
  parseAcceptAttribute,
  MediaUrlError,
} from './media-url.js';
import {
  createPreviewManager,
  bindPageHideCleanup,
  renderMediaThumbHtml,
} from './preview-manager.js';
import { focusFirstFallback, isControlFocused, runWithFocusHandoff } from './focus-handoff.js';
import { parseC2paProvenance, renderProvenanceHtml } from '../../public/scripts/c2pa-provenance.js';
import { publicScriptUrl } from '../config/public-scripts.js';

function readLabels() {
  try {
    return JSON.parse(document.getElementById('tool-i18n')?.textContent || '{}');
  } catch {
    return {};
  }
}

function guessMime(name = '') {
  const ext = name.split('.').pop()?.toLowerCase();
  const map = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
    bmp: 'image/bmp',
    tif: 'image/tiff',
    tiff: 'image/tiff',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    m4v: 'video/x-m4v',
    webm: 'video/webm',
  };
  return map[ext] || 'application/octet-stream';
}

const FORMAT_ERROR_RE =
  /仅支持|只支持|未识别为|only supports|supports\s+jpeg|not recognized as|unsupported|invalid\s+format/i;

function normalizeFileMime(mime) {
  if (!mime || typeof mime !== 'string') return '';
  const base = mime.split(';')[0].trim().toLowerCase();
  if (base === 'image/jpg') return 'image/jpeg';
  return base;
}

function fileExtension(name) {
  if (!name || typeof name !== 'string') return '';
  const match = name.trim().match(/\.([a-z0-9]{1,8})$/i);
  return match ? match[1].toLowerCase() : '';
}

export function matchesAcceptRules(file, acceptRules) {
  if (!file) return false;
  if (!acceptRules) return true;
  const { allowedMimes, allowedExtensions } = acceptRules;
  const mime = normalizeFileMime(file.type || '');
  const ext = fileExtension(file.name || '');

  if (mime && mime !== 'application/octet-stream' && mime !== 'binary/octet-stream') {
    if (allowedMimes?.has(mime)) return true;
    return false;
  }
  if (ext && allowedExtensions?.has(ext)) return true;
  return false;
}

export function formatAcceptedFormats(acceptRules) {
  const exts = Array.from(acceptRules?.allowedExtensions || []);
  const canonical = [];
  const seen = new Set();
  for (const rawExt of exts) {
    let label = rawExt.toUpperCase();
    if (label === 'JPG' || label === 'JPEG') label = 'JPEG';
    if (label === 'TIF' || label === 'TIFF') label = 'TIFF';
    if (!seen.has(label)) {
      seen.add(label);
      canonical.push(label);
    }
  }
  return canonical.join(', ');
}

export function resolveInspectorError(err, lang = 'en', labels = {}) {
  const isEngineError = err instanceof EngineLoadError || err?.name === 'EngineLoadError';
  if (isEngineError) {
    return {
      message: labels.engineLoadFailed || '本地解析引擎加载失败，请检查网络后重试。',
      isEngineError: true,
      isFormatError: false,
    };
  }
  const raw =
    typeof err === 'string'
      ? err.trim()
      : typeof err?.message === 'string'
        ? err.message.trim()
        : '';
  if (!raw || raw === 'WASM worker execution failed.') {
    return {
      message: labels.analysisFailed || '文件解析失败，请重试或更换文件。',
      isEngineError: false,
      isFormatError: false,
    };
  }
  const localized = translateInspectorText(raw, lang || 'en');
  const isFormatError = FORMAT_ERROR_RE.test(raw) || FORMAT_ERROR_RE.test(localized);
  return {
    message: localized,
    isEngineError: false,
    isFormatError,
  };
}

function formatToolFileNames(files, maxNames = 3) {
  const names = files.map((f) => f?.name || 'unnamed').filter(Boolean);
  if (names.length <= maxNames) return names.join(', ');
  return `${names.slice(0, maxNames).join(', ')} +${names.length - maxNames}`;
}

function fillToolTemplate(template, vars) {
  let out = String(template || '');
  for (const [key, value] of Object.entries(vars)) {
    out = out.replaceAll(`{${key}}`, String(value ?? ''));
  }
  return out;
}

function cleanToken(value, fallback = 'unknown') {
  const cleaned = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

function pageLocale() {
  const htmlLang = document.documentElement?.lang || '';
  return cleanToken(htmlLang || 'zh-CN');
}

function mimeGroup(mime = '') {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/octet-stream') return 'unknown';
  return 'other';
}

function fileCategory(file) {
  return mimeGroup(file?.type || guessMime(file?.name || ''));
}

function fileCountBucket(count) {
  if (count <= 1) return '1';
  if (count <= 3) return '2-3';
  if (count <= 10) return '4-10';
  return '11+';
}

function durationBucket(ms) {
  if (ms < 1000) return '<1s';
  if (ms < 3000) return '1-3s';
  if (ms < 10000) return '3-10s';
  return '10s+';
}

function resultCategory(report) {
  const state = cleanToken(report?.state || '', '');
  if (state) return `c2pa_${state}`;
  if (report?.supported === false) return 'unsupported';
  if (Array.isArray(report?.signals) && report.signals.length) return 'signals_found';
  if (
    (Array.isArray(report?.fields) && report.fields.length) ||
    (Array.isArray(report?.blobs) && report.blobs.length)
  )
    return 'metadata_found';
  return 'empty';
}

function sanitizedErrorCode(err) {
  return cleanToken(err?.name || err?.constructor?.name || 'error', 'error');
}

function trackDetectorView(mount, toolType) {
  let fired = false;
  const fire = () => {
    if (fired) return;
    fired = true;
    ga('detector_view', { locale: pageLocale(), page_type: 'tool', tool_type: toolType });
  };

  if (typeof IntersectionObserver !== 'function') {
    fire();
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        fire();
        observer.disconnect();
      }
    },
    { threshold: 0.2 },
  );
  observer.observe(mount);
}

// A table row carrying a lowercased data-search index so the filter works.
function row(key, value, kind = 'text') {
  const v = value == null ? '' : String(value);
  const search = `${key} ${v}`.toLowerCase();
  return `<tr data-search="${esc(search)}"><th scope="row">${esc(key)}</th><td class="tool-raw-val tool-raw-val--${esc(kind)}">${esc(v)}</td></tr>`;
}

function table(rows) {
  return `<table class="tool-raw-table"><tbody>${rows.join('')}</tbody></table>`;
}

function section(title, inner) {
  if (!inner) return '';
  return `<section class="tool-raw-section"><h3 class="tool-raw-h">${esc(title)}</h3>${inner}</section>`;
}

function badge(text, tone = 'neutral') {
  return `<span class="tool-raw-badge tool-raw-badge--${esc(tone)}">${esc(text)}</span>`;
}

function groupedFields(fields = [], L = {}) {
  const labels = L || {};
  const defaultGroup = labels.fieldsGroup || 'Fields';
  const sensitiveLabel = labels.sensitive || 'Sensitive';
  const groups = new Map();
  for (const field of fields) {
    const group = field.group || defaultGroup;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(field);
  }
  return [...groups.entries()]
    .map(([group, rows]) => {
      const body = rows.map((field) => {
        const flags = [
          field.ai_related ? '<span class="tool-pill tool-pill--ai">AI</span>' : '',
          field.sensitive
            ? `<span class="tool-pill tool-pill--sensitive">${esc(sensitiveLabel)}</span>`
            : '',
        ]
          .filter(Boolean)
          .join(' ');
        const key = flags ? `${esc(field.key || '')} ${flags}` : esc(field.key || '');
        const source = field.source
          ? `<small class="tool-source">${esc(field.source)}</small>`
          : '';
        return `<tr data-search="${esc(`${field.key || ''} ${field.value || ''} ${field.source || ''} ${group}`.toLowerCase())}"><th scope="row">${key}${source}</th><td class="tool-raw-val tool-raw-val--text">${esc(field.value ?? '')}</td></tr>`;
      });
      return section(group, table(body));
    })
    .join('');
}

function renderSignals(signals = [], L) {
  if (!Array.isArray(signals) || !signals.length) return '';
  const rows = signals.map((signal) => {
    const details = Array.isArray(signal.details)
      ? signal.details.map((d) => `${d.key}: ${d.value}`).join(' | ')
      : '';
    return `<tr data-search="${esc(`${signal.source || ''} ${signal.confidence || ''} ${signal.description || ''} ${signal.tool || ''} ${details}`.toLowerCase())}"><th scope="row">${esc(signal.source || '')}<small class="tool-source">${esc(signal.confidence || '')}</small></th><td>${esc(signal.description || '')}${signal.tool ? ` <span class="tool-pill tool-pill--ai">${esc(signal.tool)}</span>` : ''}${details ? `<div class="tool-detail">${esc(details)}</div>` : ''}</td></tr>`;
  });
  return section(L.signals || 'AI-related signals', table(rows));
}

function renderBlobs(blobs = [], L = {}) {
  if (!Array.isArray(blobs) || !blobs.length) return '';
  const labels = L || {};
  const sensitiveLabel = labels.sensitive || 'Sensitive';
  const items = blobs
    .map((blob, idx) => {
      const flags = [
        blob.kind ? `<span class="tool-pill">${esc(blob.kind)}</span>` : '',
        blob.ai_related ? '<span class="tool-pill tool-pill--ai">AI</span>' : '',
        blob.sensitive
          ? `<span class="tool-pill tool-pill--sensitive">${esc(sensitiveLabel)}</span>`
          : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `<details class="tool-blob" data-search="${esc(`${blob.title || ''} ${blob.kind || ''} ${blob.value || ''}`.toLowerCase())}" ${idx === 0 ? 'open' : ''}>
      <summary>${esc(blob.title || labels.rawData || 'Raw data')} ${flags}</summary>
      <pre class="tool-raw-json mono">${esc(blob.value || '')}</pre>
    </details>`;
    })
    .join('');
  return section(labels.rawData || 'Raw data', items);
}

export function renderInspectorRaw(report, L = {}) {
  const labels = L || {};
  const blocks = [];
  const summary = Array.isArray(report.summary) ? report.summary : [];
  if (summary.length) {
    blocks.push(
      `<div class="tool-summary">${summary.map((s) => badge(s, report.supported === false ? 'unsigned' : 'valid')).join('')}</div>`,
    );
  }
  const warnings = Array.isArray(report.warnings) ? report.warnings : [];
  if (warnings.length) {
    blocks.push(
      section(
        labels.warnings || 'Warnings',
        `<ul class="tool-raw-list">${warnings.map((w) => `<li data-search="${esc(w.toLowerCase())}">${esc(w)}</li>`).join('')}</ul>`,
      ),
    );
  }
  blocks.push(renderSignals(report.signals, labels));
  blocks.push(groupedFields(report.fields, labels));
  blocks.push(renderBlobs(report.blobs, labels));

  const hasContent =
    summary.length ||
    warnings.length ||
    (Array.isArray(report.fields) && report.fields.length) ||
    (Array.isArray(report.blobs) && report.blobs.length) ||
    (Array.isArray(report.signals) && report.signals.length);
  if (!hasContent)
    blocks.push(
      `<p class="tool-raw-empty">${esc(labels.none || 'No readable metadata found.')}</p>`,
    );
  return blocks.join('');
}

// Defensively pull the active manifest object from the c2pa reader.json() blob.
function activeManifest(rawJson) {
  if (!rawJson) return null;
  let data;
  try {
    data = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const id = data.active_manifest;
  if (id && data.manifests && data.manifests[id]) return data.manifests[id];
  // Fall back to the first manifest if active id is absent.
  const first = data.manifests && Object.values(data.manifests)[0];
  return first || null;
}

function validationProblemLabel(issue, L) {
  const text = `${issue?.code || ''} ${issue?.explanation || ''}`.toLowerCase();
  if (text.includes('expired')) return L.problemExpired || 'Certificate expired';
  if (text.includes('hash') && text.includes('mismatch'))
    return L.problemHashMismatch || 'Content hash mismatch';
  if (text.includes('untrusted')) return L.problemUntrusted || 'Signer is not in the trust list';
  if (text.includes('parse') || text.includes('jumbf') || text.includes('malformed'))
    return L.problemParse || 'Manifest parse error';
  if (text.includes('signature')) return L.problemSignature || 'Signature validation issue';
  return issue?.code || L.problemUnknown || 'Validation issue';
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function provenanceSummary(report, L) {
  const state = report.state || 'unsigned';
  const issues = Array.isArray(report.validation_status) ? report.validation_status : [];
  const hasManifest = Boolean(report.manifest || report.raw_json || issues.length);
  const problems = unique(issues.map((issue) => validationProblemLabel(issue, L)));

  const signatureValidity =
    state === 'trusted' || state === 'valid'
      ? L.signatureValid || 'Cryptographically valid'
      : state === 'invalid'
        ? L.signatureInvalid || 'Invalid or unverifiable'
        : L.signatureNotFound || 'No C2PA signature found';

  const trustStatus =
    state === 'trusted'
      ? L.trustTrusted || 'Signer trusted by this engine'
      : state === 'valid'
        ? L.trustUnlisted || 'Signature valid, signer not trusted here'
        : state === 'invalid'
          ? problems.length
            ? problems.join(' | ')
            : L.trustInvalid || 'Trust could not be established'
          : L.trustNone || 'No signer to evaluate';

  return [
    [
      L.manifestPresence || 'Manifest',
      hasManifest ? L.manifestFound || 'Found' : L.manifestMissing || 'Not found',
    ],
    [L.signatureValidity || 'Signature validity', signatureValidity],
    [L.trustStatus || 'Trust status', trustStatus],
    [
      L.problemSummary || 'Problem summary',
      problems.length
        ? problems.join(' | ')
        : state === 'unsigned'
          ? L.noManifestProblem || 'No readable C2PA manifest'
          : L.noValidationProblems || 'No validation problem reported',
    ],
  ];
}

function renderProvenanceSummary(report, L) {
  const rows = provenanceSummary(report, L).map(([key, value]) => row(key, value));
  return section(
    L.statusSummary || 'Status summary',
    `<div class="tool-state-summary">${table(rows)}</div>`,
  );
}

export function safeHttpUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function provenanceToolLabels(L = {}) {
  const pick = (v) => (v ? v : undefined);
  const nodeStatus = {};
  if (L.states) {
    if (L.states.trusted) nodeStatus.trusted = L.states.trusted;
    if (L.states.valid) nodeStatus.valid = L.states.valid;
    if (L.states.invalid) nodeStatus.invalid = L.states.invalid;
    if (L.problemExpired) nodeStatus.expired = L.problemExpired;
  }
  if (L.provUnknown) {
    nodeStatus.unknown = L.provUnknown;
  }
  return {
    sectionTitle: pick(L.provenanceTree),
    signerTitle: pick(L.signerTrust),
    treeTitle: pick(L.provenanceTree || L.ingredients),
    timelineTitle: pick(L.actionTimeline),
    issuer: pick(L.provIssuer),
    commonName: pick(L.provCommonName),
    signedAt: pick(L.provSignedAt),
    algorithm: pick(L.provAlgorithm),
    generator: pick(L.provGenerator),
    format: pick(L.provFormat),
    sourceType: pick(L.provSourceType),
    softwareAgent: pick(L.provSoftwareAgent),
    parameters: pick(L.provParameters),
    validation: pick(L.validation),
    activeManifest: pick(L.provActiveManifest),
    noEmbeddedManifest: pick(L.provNoManifest),
    cycleDetected: pick(L.provCycle),
    depthTruncated: pick(L.provTruncated),
    actionsCount: pick(L.provActionsCount),
    ingredientsCount: pick(L.provIngredientsCount),
    nodeStatus: Object.keys(nodeStatus).length ? nodeStatus : undefined,
    relationships: L.provRelationships,
    actions: L.provActions,
    sourceTypes: L.provSourceTypes,
  };
}

export function renderProvenanceRaw(report, L = {}) {
  const labels = L || {};
  const state = report.state || 'unsigned';
  const stateLabel = labels.states?.[state] || state;
  const blocks = [];

  blocks.push(
    `<div class="tool-raw-badge tool-raw-badge--${esc(state)}" data-state="${esc(state)}">${esc(labels.state || 'State')}: ${esc(stateLabel)}</div>`,
  );
  blocks.push(renderProvenanceSummary(report, labels));

  // validation_status
  const vs = Array.isArray(report.validation_status) ? report.validation_status : [];
  if (vs.length) {
    const rows = vs.map((s) => {
      const rawUrl = typeof s.url === 'string' ? s.url.trim() : '';
      const safeUrl = safeHttpUrl(rawUrl);
      const refTpl = labels.validationRef || 'Specification reference for {code}';
      const refCode = s.code || safeUrl || '';
      const refLabel = refTpl.includes('{code}')
        ? refTpl.replace('{code}', refCode)
        : `${refTpl} ${refCode}`.trim();
      const urlRef = safeUrl
        ? ` <a href="${esc(safeUrl)}" rel="noopener noreferrer" target="_blank"><span class="sr-only">${esc(refLabel)}</span><span aria-hidden="true">↗</span></a>`
        : rawUrl
          ? ` <code class="tool-raw-ref">${esc(rawUrl)}</code>`
          : '';
      return `<tr data-search="${esc(`${s.code || ''} ${s.explanation || ''} ${rawUrl}`.toLowerCase())}"><th scope="row">${esc(s.code || '')}</th><td>${esc(s.explanation || '')}${urlRef}</td></tr>`;
    });
    blocks.push(section(labels.validation || 'Validation', table(rows)));
  }

  // manifest (typed fields)
  const m = report.manifest;
  if (m) {
    const rows = [];
    if (m.title) rows.push(row('title', m.title));
    if (m.format) rows.push(row('format', m.format));
    if (m.claim_generator) rows.push(row('claim_generator', m.claim_generator));
    if (m.digital_source_type) rows.push(row('digitalSourceType', m.digital_source_type));
    if (m.model) rows.push(row('model', m.model));
    if (rows.length) blocks.push(section(labels.manifest || 'Manifest', table(rows)));
    const labelsList = Array.isArray(m.assertions) ? m.assertions : [];
    if (labelsList.length) {
      const items = labelsList
        .map((l) => `<li data-search="${esc(String(l).toLowerCase())}">${esc(l)}</li>`)
        .join('');
      blocks.push(
        section(labels.assertions || 'Assertions', `<ul class="tool-raw-list">${items}</ul>`),
      );
    }
  }

  // Shared provenance tree + c2pa.actions timeline parsed defensively from raw_json
  const parsedProv = parseC2paProvenance(report.raw_json, {
    state,
    validationStatus: vs,
  });
  if (parsedProv) {
    const treeAndTimeline = renderProvenanceHtml(parsedProv, {
      state,
      labels: provenanceToolLabels(labels),
      includeSearchAttrs: true,
      showSigner: false,
      showTreeHeading: false,
      wrapSection: false,
    });
    if (treeAndTimeline) {
      blocks.push(
        section(
          labels.provenanceTree || labels.ingredients || 'Provenance tree & edit history',
          `<div class="c2pa-provenance c2pa-provenance--tool">${treeAndTimeline}</div>`,
        ),
      );
    }
  }

  // signature / certificate details from active manifest
  const am = activeManifest(report.raw_json);
  if (am) {
    const sig = am.signature_info || am.signatureInfo;
    if (sig) {
      const rows = [];
      if (sig.issuer) rows.push(row('issuer', sig.issuer));
      if (sig.cert_serial_number || sig.certSerialNumber)
        rows.push(row('cert_serial_number', sig.cert_serial_number || sig.certSerialNumber));
      if (sig.time) rows.push(row('time', sig.time));
      if (sig.alg) rows.push(row('alg', sig.alg));
      if (rows.length)
        blocks.push(section(labels.signature || 'Signature / Certificate', table(rows)));
    }
  }

  // raw JSON (ground truth)
  if (report.raw_json) {
    blocks.push(
      section(
        labels.rawJson || 'Raw manifest JSON',
        `<pre class="tool-raw-json mono" data-search="${esc(String(report.raw_json).toLowerCase())}">${esc(report.raw_json)}</pre>`,
      ),
    );
  }

  // Empty state is derived from the data, not from how many blocks were pushed,
  // so reordering/adding blocks above can't silently break this message.
  const hasContent =
    (Array.isArray(report.validation_status) && report.validation_status.length > 0) ||
    Boolean(report.manifest) ||
    Boolean(report.raw_json);
  if (!hasContent) {
    blocks.push(
      `<p class="tool-raw-empty">${esc(labels.none || 'No C2PA manifest found in this file.')}</p>`,
    );
  }
  return blocks.join('');
}

function formattedManifestJson(report, L) {
  if (report?.raw_json) {
    try {
      return JSON.stringify(JSON.parse(report.raw_json), null, 2);
    } catch {
      return String(report.raw_json);
    }
  }
  return JSON.stringify(
    {
      state: report?.state || 'unsigned',
      message: L.none || 'No readable C2PA manifest found.',
      validation_status: Array.isArray(report?.validation_status) ? report.validation_status : [],
    },
    null,
    2,
  );
}

export function renderC2paViewerRaw(report, L) {
  const raw = formattedManifestJson(report, L);
  return `<pre class="tool-raw-json mono" data-search="${esc(raw.toLowerCase())}">${esc(raw)}</pre>`;
}

function isPngBytes(bytes) {
  return (
    bytes?.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

async function inspectAllImageMetadata(api, bytes, mime) {
  if (typeof api.inspectAllImageMetadata === 'function') {
    return await api.inspectAllImageMetadata(bytes, mime);
  }
  const [exifRes, c2paRes, pngRes] = await Promise.all([
    Promise.resolve()
      .then(() => api.inspectExifXmp(bytes))
      .catch((err) => ({ warnings: [String(err?.message || err)] })),
    Promise.resolve()
      .then(() => api.verifyC2pa(bytes, mime))
      .catch((err) => ({
        state: 'invalid',
        validation_status: [{ code: 'c2pa_error', explanation: String(err?.message || err) }],
      })),
    isPngBytes(bytes)
      ? Promise.resolve()
          .then(() => api.inspectPngMetadata(bytes))
          .catch((err) => ({ warnings: [String(err?.message || err)] }))
      : Promise.resolve(null),
  ]);

  const summary = [];
  if (c2paRes?.state && c2paRes.state !== 'unsigned') summary.push(`C2PA: ${c2paRes.state}`);
  if (pngRes?.summary?.length) summary.push(...pngRes.summary);
  if (exifRes?.summary?.length) summary.push(...exifRes.summary);

  const warnings = unique([
    ...(c2paRes?.warnings || []),
    ...(pngRes?.warnings || []),
    ...(exifRes?.warnings || []),
  ]);
  const signals = [...(pngRes?.signals || []), ...(exifRes?.signals || [])];
  const fields = [...(pngRes?.fields || []), ...(exifRes?.fields || [])];
  const blobs = [...(pngRes?.blobs || []), ...(exifRes?.blobs || [])];

  return {
    tool: 'ai-image-metadata-viewer',
    parser_version: exifRes?.parser_version || pngRes?.parser_version || '0.2.0',
    mime_type: mime,
    media_type: 'image',
    supported:
      exifRes?.supported !== false ||
      pngRes?.supported !== false ||
      Boolean(c2paRes?.manifest || c2paRes?.raw_json),
    summary: unique(summary),
    warnings,
    signals,
    fields,
    blobs,
    c2pa: c2paRes,
  };
}

export function renderAllImageMetadata(report, L) {
  const blocks = [];
  if (
    report.c2pa &&
    (report.c2pa.manifest ||
      report.c2pa.raw_json ||
      (Array.isArray(report.c2pa.validation_status) && report.c2pa.validation_status.length))
  ) {
    blocks.push(
      section(L.c2paLayer || 'C2PA Content Credentials', renderProvenanceRaw(report.c2pa, L)),
    );
  }
  const restHtml = renderInspectorRaw(report, L);
  if (restHtml) blocks.push(restHtml);
  return blocks.join('');
}

const TOOL_CONFIG = {
  'c2pa-validator': {
    call: (api, bytes, mime) => api.verifyC2pa(bytes, mime),
    view: renderProvenanceRaw,
  },
  'c2pa-viewer': {
    call: (api, bytes, mime) => api.verifyC2pa(bytes, mime),
    view: renderC2paViewerRaw,
    copyPayload: formattedManifestJson,
    exportPayload: formattedManifestJson,
    exportName: 'c2pa-viewer-manifest.json',
  },
  'exif-xmp-reader': {
    call: (api, bytes) => api.inspectExifXmp(bytes),
    view: renderInspectorRaw,
  },
  'png-parameter-extractor': {
    call: (api, bytes) => api.inspectPngMetadata(bytes),
    view: renderInspectorRaw,
  },
  'mp4-metadata-inspector': {
    call: (api, bytes) => api.inspectMp4Metadata(bytes),
    view: renderInspectorRaw,
  },
  'ai-image-metadata-viewer': {
    call: (api, bytes, mime) => inspectAllImageMetadata(api, bytes, mime),
    view: renderAllImageMetadata,
    exportName: 'ai-image-metadata-report.json',
  },
};

function formatFilterMatchCount(matched, total, L = {}) {
  const template = L.filterMatchCount || '{matched} of {total} matches';
  return template.replace(/\{matched\}/g, String(matched)).replace(/\{total\}/g, String(total));
}

function buildFilterEmptyState(doc, rawQuery, L = {}, onClear = null) {
  const panel = doc.createElement('div');
  panel.className = 'tool-filter-empty';
  panel.setAttribute('role', 'status');

  const msg = doc.createElement('p');
  msg.className = 'tool-filter-empty-text';
  const template = L.filterNoMatches || 'No metadata matches "{query}".';
  const parts = template.split('{query}');
  if (parts.length > 1) {
    parts.forEach((part, idx) => {
      if (part) msg.appendChild(doc.createTextNode(part));
      if (idx < parts.length - 1) {
        const queryEl = doc.createElement('strong');
        queryEl.className = 'tool-filter-empty-query';
        queryEl.textContent = rawQuery;
        msg.appendChild(queryEl);
      }
    });
  } else {
    msg.textContent = `${template} ${rawQuery}`.trim();
  }
  panel.appendChild(msg);

  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = 'ghost tool-filter-clear';
  btn.textContent = L.filterClear || 'Clear filter';
  if (typeof onClear === 'function') {
    btn.addEventListener('click', () => onClear());
  }
  panel.appendChild(btn);

  return panel;
}

export function filterToolOutput(outEl, query = '', options = {}) {
  const { labels = {}, countEl = null, onClear = null } = options;
  const rawQuery = String(query ?? '').trim();
  const q = rawQuery.toLowerCase();

  if (!outEl) {
    if (countEl) {
      countEl.textContent = '';
      countEl.hidden = true;
    }
    return { query: rawQuery, matched: 0, total: 0, isEmptyState: false };
  }

  outEl.querySelectorAll('.tool-filter-empty').forEach((el) => el.remove());

  const detailsEls = [...outEl.querySelectorAll('details')];
  if (q) {
    for (const details of detailsEls) {
      if (details.getAttribute('data-filter-was-open') === null) {
        details.setAttribute('data-filter-was-open', details.open ? 'true' : 'false');
      }
      details.open = details.getAttribute('data-filter-was-open') === 'true';
    }
  } else {
    for (const details of detailsEls) {
      const wasOpen = details.getAttribute('data-filter-was-open');
      if (wasOpen !== null) {
        details.open = wasOpen === 'true';
        details.removeAttribute('data-filter-was-open');
      }
    }
  }

  const items = [...outEl.querySelectorAll('[data-search]')];
  let matched = 0;
  for (const el of items) {
    const haystack = (el.dataset?.search ?? el.getAttribute?.('data-search') ?? '').toLowerCase();
    const isMatch = !q || haystack.includes(q);
    el.style.display = isMatch ? '' : 'none';
    if (isMatch) {
      matched += 1;
      if (q) {
        let cur = el;
        while (cur && cur !== outEl) {
          if (String(cur.tagName || '').toUpperCase() === 'DETAILS') {
            cur.open = true;
          }
          cur = cur.parentNode;
        }
      }
    }
  }

  // Collapse empty sections from deepest child to outermost parent so nested
  // sections (e.g. C2PA inside ai-image-metadata-viewer) prune cleanly.
  const sections = [...outEl.querySelectorAll('.tool-raw-section')].reverse();
  for (const sec of sections) {
    if (!q) {
      sec.style.display = '';
      continue;
    }
    const hasVisibleItem = [...sec.querySelectorAll('[data-search]')].some(
      (el) => el.style.display !== 'none',
    );
    sec.style.display = hasVisibleItem ? '' : 'none';
  }

  const total = items.length;
  if (countEl) {
    if (q && total > 0) {
      countEl.textContent = formatFilterMatchCount(matched, total, labels);
      countEl.hidden = false;
    } else {
      countEl.textContent = '';
      countEl.hidden = true;
    }
  }

  const isEmptyState = Boolean(q && total > 0 && matched === 0);
  if (isEmptyState) {
    const doc = outEl.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (doc) {
      outEl.appendChild(buildFilterEmptyState(doc, rawQuery, labels, onClear));
    }
  }

  return { query: rawQuery, matched, total, isEmptyState };
}

function initToolInspector() {
  const mount = document.querySelector('#tool-inspector');
  if (!mount) return;
  const cfg = TOOL_CONFIG[mount.dataset.tool];
  if (!cfg) return;
  const toolType = cleanToken(mount.dataset.tool);
  trackDetectorView(mount, toolType);

  const L = readLabels();
  const fileInput = mount.querySelector('#tool-file-input');
  const dropZone = mount.querySelector('#tool-drop-zone');
  const urlForm = mount.querySelector('#tool-url-form');
  const urlInput = mount.querySelector('#tool-url-input');
  const urlBtn = mount.querySelector('#tool-url-btn');
  const urlCancelBtn = mount.querySelector('#tool-url-cancel-btn');
  const statusEl = mount.querySelector('#tool-status');
  const outEl = mount.querySelector('#tool-output');
  const filterEl = mount.querySelector('#tool-filter');
  const copyBtn = mount.querySelector('#tool-copy');
  const exportBtn = mount.querySelector('#tool-export');
  let countEl = mount.querySelector('#tool-filter-count');
  if (!countEl && filterEl) {
    countEl = document.createElement('p');
    countEl.id = 'tool-filter-count';
    countEl.className = 'tool-filter-count';
    countEl.setAttribute('role', 'status');
    countEl.setAttribute('aria-live', 'polite');
    countEl.hidden = true;
    const toolbarEl = filterEl.closest('.tool-toolbar');
    if (toolbarEl) {
      toolbarEl.insertAdjacentElement('afterend', countEl);
    } else {
      filterEl.insertAdjacentElement('afterend', countEl);
    }
  }

  const acceptRules = parseAcceptAttribute(fileInput?.getAttribute('accept') || '');
  const previewManager = createPreviewManager();
  bindPageHideCleanup(previewManager);

  let lastReport = null;
  let lastFile = null;
  let isRunning = false;
  let isFetchingUrl = false;
  let activeUrlAbortController = null;
  let announcerMod = null;
  let filterDebounceTimer = null;

  const statusAnnouncerUrl = publicScriptUrl('status-announcer.js');
  const announcerPromise = import(/* @vite-ignore */ statusAnnouncerUrl)
    .then((mod) => {
      announcerMod = mod;
      return mod;
    })
    .catch(() => null);

  function formatToolBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB'];
    let value = bytes / 1024;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
      value /= 1024;
      i += 1;
    }
    return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[i]}`;
  }

  function getUrlCancelFallbacks() {
    return [urlInput, urlBtn, fileInput];
  }

  function syncUrlControls({ handoffFocus = true } = {}) {
    const busy = isRunning || isFetchingUrl;
    const updateControls = () => {
      if (urlInput) urlInput.disabled = busy;
      if (urlBtn) {
        urlBtn.disabled = busy;
        urlBtn.textContent = isFetchingUrl ? L.urlLoading || 'Loading…' : L.urlButton || 'Load URL';
      }
      if (urlCancelBtn) {
        urlCancelBtn.classList.toggle('hidden', !isFetchingUrl);
        urlCancelBtn.disabled = !isFetchingUrl;
        urlCancelBtn.textContent = L.urlCancel || 'Cancel';
      }
    };
    if (!handoffFocus) {
      updateControls();
      return;
    }
    runWithFocusHandoff({
      control: urlCancelBtn,
      fallbacks: getUrlCancelFallbacks(),
      update: updateControls,
    });
  }

  function renderPreviewCard(file) {
    const preview = previewManager.getOrCreate('active', file);
    const mediaHtml = renderMediaThumbHtml(preview, {
      variant: 'tool',
      escapeHtml: esc,
      alt: file?.name || L.previewLabel || 'Media preview',
      controls: true,
    });
    if (!mediaHtml) return '';
    const sizeText = formatToolBytes(file?.size);
    const mimeText = file?.type || guessMime(file?.name || '');
    const metaParts = [mimeText, sizeText].filter(Boolean).join(' · ');
    return `<div class="tool-preview-card" data-preview-kind="${esc(preview.kind)}">
      <div class="tool-preview-media-wrap">${mediaHtml}</div>
      <div class="tool-preview-meta">
        <strong class="tool-preview-name">${esc(file?.name || '—')}</strong>
        ${metaParts ? `<span class="tool-preview-sub">${esc(metaParts)}</span>` : ''}
      </div>
    </div>`;
  }

  function setStatus(msg, options = false) {
    if (!statusEl) return;
    const opts = typeof options === 'boolean' ? { isError: options } : options || {};
    const link = opts.link
      ? {
          ...opts.link,
          label: opts.link.label || L.urlOpenLink || 'Open media URL ↗',
        }
      : undefined;
    const mergedOpts = {
      ...opts,
      link,
      retryLabel: opts.retryLabel || L.retry || '重试',
      canRetry: () => !isRunning,
    };

    if (announcerMod?.announceStatus) {
      announcerMod.announceStatus(statusEl, msg, mergedOpts);
      return;
    }

    const isError = Boolean(mergedOpts.isError);
    statusEl.setAttribute('role', isError ? 'alert' : 'status');
    statusEl.setAttribute('aria-live', isError ? 'assertive' : 'polite');
    statusEl.setAttribute('aria-atomic', 'true');

    statusEl.replaceChildren();
    const textSpan = document.createElement('span');
    textSpan.className = 'status-text';
    textSpan.textContent = msg;
    statusEl.appendChild(textSpan);

    const hasAction = typeof mergedOpts.onRetry === 'function';
    if (hasAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'status-retry-btn';
      btn.textContent = mergedOpts.retryLabel;
      btn.addEventListener('click', () => {
        if (isRunning) return;
        mergedOpts.onRetry();
      });
      statusEl.appendChild(btn);
    }

    const hasLink = Boolean(
      opts.link && typeof opts.link.href === 'string' && /^https:\/\//i.test(opts.link.href),
    );
    if (hasLink) {
      const a = document.createElement('a');
      a.className = 'status-link';
      a.href = opts.link.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = opts.link.label || L.urlOpenLink || 'Open media URL ↗';
      statusEl.appendChild(a);
    }

    statusEl.classList.toggle('muted', !isError);
    statusEl.classList.toggle('error', isError);
    statusEl.classList.toggle('has-action', hasAction || hasLink);
  }

  function formatFilterAnnouncement(rawQuery, visible, total) {
    if (!rawQuery) {
      const clearedTpl = L.filterCleared || 'Filter cleared, showing all {total} items';
      return clearedTpl.replace('{total}', String(total));
    }
    if (visible === 0) {
      const noMatchTpl = L.filterNoMatches || 'No metadata matches "{query}".';
      return noMatchTpl.includes('{query}')
        ? noMatchTpl.replace(/\{query\}/g, rawQuery)
        : noMatchTpl;
    }
    const matchTpl = L.filterMatches || 'Showing {visible} of {total} matching items';
    return matchTpl.replace('{visible}', String(visible)).replace('{total}', String(total));
  }

  function clearFilter() {
    if (!filterEl) return;
    filterEl.value = '';
    applyFilter();
    filterEl.focus();
  }

  function applyFilter({ announce = true } = {}) {
    const { query, matched, total } = filterToolOutput(outEl, filterEl?.value || '', {
      labels: L,
      countEl,
      onClear: clearFilter,
    });

    if (filterDebounceTimer !== null) {
      window.clearTimeout(filterDebounceTimer);
      filterDebounceTimer = null;
    }
    if (announce && total > 0) {
      const message = formatFilterAnnouncement(query, matched, total);
      filterDebounceTimer = window.setTimeout(() => {
        filterDebounceTimer = null;
        setStatus(message);
      }, 250);
    }
  }

  function render(report, file = lastFile) {
    lastReport = report;
    window.__AICHECK_TOOL_LAST__ = report;
    const previewHtml = file ? renderPreviewCard(file) : '';
    outEl.innerHTML = `${previewHtml}${cfg.view(report, L)}`;
    outEl.classList.remove('hidden');
    if (filterEl) {
      filterEl.value = '';
      filterEl.disabled = false;
    }
    applyFilter({ announce: false });
    if (copyBtn) copyBtn.disabled = false;
    if (exportBtn) exportBtn.disabled = false;
  }

  function openFilePicker() {
    if (!fileInput) return;
    fileInput.value = '';
    fileInput.click();
  }

  async function run(file, { postNotice = '' } = {}) {
    if (!file) {
      setStatus(L.noFile || '请选择文件');
      return;
    }
    if (isRunning) return;
    lastFile = file;
    isRunning = true;
    syncUrlControls();
    const startedAt = performance.now();
    const category = fileCategory(file);
    try {
      setStatus(L.loading || '正在加载检测引擎…');
      const api = await ensureWasm();
      setStatus(L.analyzing || '正在分析…');
      ga('analysis_start', { tool_type: toolType });
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mime = file.type || guessMime(file.name);
      const report = localizeInspectorReport(
        await cfg.call(api, bytes, mime),
        document.documentElement.lang || 'en',
      );
      render(report, file);
      ga('analysis_completed', {
        result_category: resultCategory(report),
        duration_bucket: durationBucket(performance.now() - startedAt),
        file_category: category,
      });
      const doneText = L.done || '完成';
      setStatus(postNotice ? `${doneText} · ${postNotice}` : doneText);
    } catch (err) {
      console.error(err);
      const resolved = resolveInspectorError(err, document.documentElement.lang || 'en', L);
      if (resolved.isFormatError) {
        setStatus(resolved.message, {
          isError: true,
          retryLabel: L.chooseAnotherFile || 'Choose another file',
          onRetry: openFilePicker,
        });
      } else {
        setStatus(resolved.message, {
          isError: true,
          retryLabel: L.retry || '重试',
          onRetry: () => {
            if (lastFile) run(lastFile);
          },
        });
      }
      ga('analysis_error', {
        sanitized_error_code: sanitizedErrorCode(err),
        file_category: category,
      });
    } finally {
      isRunning = false;
      syncUrlControls();
    }
  }

  function statusForToolUrlError(err) {
    if (err instanceof MediaUrlError) {
      switch (err.code) {
        case 'insecure_scheme':
          return {
            message:
              L.urlHttpsOnly || 'Only https:// URLs are supported for local browser fetching.',
            opts: { isError: true },
          };
        case 'invalid_url':
          return {
            message: L.urlInvalid || 'Please enter a valid https:// media URL.',
            opts: { isError: true },
          };
        case 'cors_blocked':
          return {
            message:
              L.urlCorsBlocked ||
              'The remote host blocks direct browser access. Open the link, copy or save the media, then paste or drop it here.',
            opts: {
              isError: true,
              link: err.url
                ? { href: err.url, label: L.urlOpenLink || 'Open media URL ↗' }
                : undefined,
            },
          };
        case 'unsupported_type':
          return {
            message:
              L.urlUnsupported || 'This URL did not return a media format supported by this tool.',
            opts: { isError: true },
          };
        case 'too_large':
          return {
            message:
              L.urlTooLarge ||
              'This remote media exceeds the browser fetch size limit. Save it locally and select the file instead.',
            opts: { isError: true },
          };
        case 'timeout':
          return {
            message:
              L.urlTimeout ||
              'Fetching this URL timed out. Check the link or download the file locally and retry.',
            opts: { isError: true },
          };
        case 'aborted':
          return {
            message: L.urlCancelled || 'URL fetch cancelled.',
            opts: { isError: false },
          };
        default:
          break;
      }
    }
    return {
      message: L.urlHttpError || 'Could not fetch this URL (the remote server returned an error).',
      opts: { isError: true },
    };
  }

  function abortActiveUrlFetch(reason = 'superseded') {
    const controller = activeUrlAbortController;
    if (!controller) return false;
    activeUrlAbortController = null;
    isFetchingUrl = false;
    controller.abort(reason);
    syncUrlControls();
    if (reason === 'user') {
      const { message, opts } = statusForToolUrlError(
        new MediaUrlError('aborted', 'Fetch aborted.'),
      );
      setStatus(message, opts);
    }
    return true;
  }

  async function loadFromUrl(rawUrl) {
    if (isRunning || isFetchingUrl) return;
    const controller = new AbortController();
    activeUrlAbortController = controller;
    isFetchingUrl = true;
    syncUrlControls();
    setStatus(L.urlFetching || 'Fetching remote media directly in your browser…');
    let fetchedFile;
    let restoreFocusAfterRun = false;
    try {
      const { file } = await fetchRemoteMedia(rawUrl, {
        ...acceptRules,
        signal: controller.signal,
      });
      if (controller.signal.aborted || activeUrlAbortController !== controller) return;
      fetchedFile = file;
      if (urlInput) urlInput.value = '';
    } catch (err) {
      if (err?.code === 'aborted' || controller.signal.aborted) {
        if (controller.signal.reason !== 'superseded' && controller.signal.reason !== 'user') {
          const { message, opts } = statusForToolUrlError(err);
          setStatus(message, opts);
        }
        return;
      }
      const { message, opts } = statusForToolUrlError(err);
      setStatus(message, opts);
      ga('analysis_error', {
        sanitized_error_code: cleanToken(err?.code || 'url_fetch_error'),
        file_category: 'url',
      });
      return;
    } finally {
      if (activeUrlAbortController === controller) {
        activeUrlAbortController = null;
        isFetchingUrl = false;
        if (fetchedFile) {
          restoreFocusAfterRun = isControlFocused(urlCancelBtn);
          syncUrlControls({ handoffFocus: false });
        } else {
          syncUrlControls();
        }
      }
    }

    if (fetchedFile) {
      ga('file_select', {
        file_category: fileCategory(fetchedFile),
        mime_group: mimeGroup(fetchedFile.type || guessMime(fetchedFile.name)),
        file_count_bucket: '1',
      });
      await run(fetchedFile);
      if (
        restoreFocusAfterRun &&
        (!document.activeElement ||
          document.activeElement === document.body ||
          isControlFocused(urlCancelBtn))
      ) {
        focusFirstFallback(getUrlCancelFallbacks());
      }
    }
  }

  urlForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadFromUrl(urlInput?.value || '');
  });

  urlCancelBtn?.addEventListener('click', () => {
    if (!isFetchingUrl || !activeUrlAbortController) return;
    abortActiveUrlFetch('user');
  });

  function extractPastedFiles(clipboardData) {
    if (!clipboardData) return [];
    const fromItems = [];
    if (clipboardData.items?.length) {
      for (const item of Array.from(clipboardData.items)) {
        if (item?.kind === 'file') {
          const f = item.getAsFile?.();
          if (f) fromItems.push(f);
        }
      }
    }
    if (fromItems.length) return fromItems;
    return Array.from(clipboardData.files || []).filter(Boolean);
  }

  function handleIncomingFiles(rawFiles) {
    const files = Array.from(rawFiles || []).filter(Boolean);
    if (!files.length) return;
    if (isRunning) {
      if (fileInput) fileInput.value = '';
      setStatus(
        L.busyDrop ||
          'Inspection is already running. Wait for it to finish before selecting another file.',
        { isError: true },
      );
      return;
    }
    if (isFetchingUrl) abortActiveUrlFetch('superseded');

    const supported = [];
    const unsupported = [];
    for (const file of files) {
      if (matchesAcceptRules(file, acceptRules)) {
        supported.push(file);
      } else {
        unsupported.push(file);
      }
    }

    if (fileInput) fileInput.value = '';

    if (!supported.length) {
      const tpl = L.unsupportedFile || 'Unsupported file ({names}). Accepted formats: {formats}.';
      const msg = fillToolTemplate(tpl, {
        names: formatToolFileNames(unsupported),
        formats: formatAcceptedFormats(acceptRules),
      });
      setStatus(msg, {
        isError: true,
        retryLabel: L.chooseAnotherFile || 'Choose another file',
        onRetry: openFilePicker,
      });
      return;
    }

    const selected = supported[0];
    const extraSupported = supported.slice(1);
    const notices = [];
    if (unsupported.length) {
      const tpl = L.skippedUnsupportedFiles || 'Skipped {count} unsupported file(s) ({names}).';
      notices.push(
        fillToolTemplate(tpl, {
          count: unsupported.length,
          names: formatToolFileNames(unsupported),
        }),
      );
    }
    if (extraSupported.length) {
      const tpl =
        L.extraFilesIgnored ||
        'Only one file can be inspected at a time. Ignored {count} extra file(s) ({names}).';
      notices.push(
        fillToolTemplate(tpl, {
          count: extraSupported.length,
          names: formatToolFileNames(extraSupported),
        }),
      );
    }

    ga('file_select', {
      file_category: fileCategory(selected),
      mime_group: mimeGroup(selected.type || guessMime(selected.name)),
      file_count_bucket: fileCountBucket(files.length),
    });
    run(selected, { postNotice: notices.join(' ') });
  }

  document.addEventListener('paste', (e) => {
    if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
    const pastedFiles = extractPastedFiles(e.clipboardData);
    if (pastedFiles.length) {
      e.preventDefault();
      handleIncomingFiles(pastedFiles);
      return;
    }
    if (isRunning || isFetchingUrl) return;
    const pastedUrl = extractClipboardUrl(e.clipboardData);
    if (pastedUrl) {
      e.preventDefault();
      if (urlInput) urlInput.value = pastedUrl;
      loadFromUrl(pastedUrl);
    }
  });

  fileInput?.addEventListener('change', (e) => {
    handleIncomingFiles(e.target.files);
  });

  ['dragenter', 'dragover'].forEach((n) =>
    dropZone?.addEventListener(n, (e) => {
      e.preventDefault();
      if (!isRunning) dropZone.classList.add('drag-over');
    }),
  );
  ['dragleave', 'drop'].forEach((n) =>
    dropZone?.addEventListener(n, (e) => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
    }),
  );
  dropZone?.addEventListener('drop', (e) => {
    handleIncomingFiles(e.dataTransfer?.files);
  });

  filterEl?.addEventListener('input', () => applyFilter());
  filterEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && filterEl.value) {
      e.preventDefault();
      clearFilter();
    }
  });

  function hasSensitiveReportData(report) {
    return Boolean(
      report &&
      ((Array.isArray(report.fields) && report.fields.some((f) => f.sensitive)) ||
        (Array.isArray(report.blobs) && report.blobs.some((b) => b.sensitive))),
    );
  }

  function safeCopyPayload(report) {
    if (!report || !Array.isArray(report.fields)) return report;
    return {
      tool: report.tool,
      parser_version: report.parser_version,
      mime_type: report.mime_type,
      media_type: report.media_type,
      supported: report.supported,
      summary: report.summary || [],
      warnings: report.warnings || [],
      fields: report.fields.filter((field) => !field.sensitive),
      signals: report.signals || [],
      note: 'Sensitive fields and raw blobs are omitted from this copied summary.',
    };
  }

  function payloadText(payload) {
    return typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  }

  async function writeClipboard(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand?.('copy');
    textarea.remove();
    if (!ok) throw new Error('clipboard_unavailable');
  }

  copyBtn?.addEventListener('click', async () => {
    if (!lastReport) return;
    await announcerPromise;
    const payload = cfg.copyPayload ? cfg.copyPayload(lastReport, L) : safeCopyPayload(lastReport);
    try {
      await writeClipboard(payloadText(payload));
      ga('copy_result', { copy_type: 'json_summary' });
      const copiedText = L.copied || '✓';
      copyBtn.textContent = copiedText;
      setStatus(copiedText);
      setTimeout(() => {
        copyBtn.textContent = L.copy || 'Copy JSON';
      }, 1500);
    } catch {
      const failedText = L.copyFailed || L.error || 'Copy failed';
      copyBtn.textContent = failedText;
      setStatus(failedText, { isError: true });
      setTimeout(() => {
        copyBtn.textContent = L.copy || 'Copy JSON';
      }, 1500);
    }
  });

  exportBtn?.addEventListener('click', () => {
    if (!lastReport) return;
    const payload = cfg.exportPayload ? cfg.exportPayload(lastReport, L) : lastReport;
    if (!cfg.exportPayload && hasSensitiveReportData(lastReport)) {
      const ok = window.confirm(
        L.sensitiveExport ||
          'This export may include sensitive metadata such as GPS, author/contact data, prompts, or workflow JSON. Continue?',
      );
      if (!ok) return;
    }
    const blob = new Blob([payloadText(payload)], { type: 'application/json' });
    downloadBlob(cfg.exportName || `${mount.dataset.tool}-report.json`, blob, 1000);
    ga('export_result', { export_type: 'json_full' });
  });

  setStatus(L.empty || '选择一个文件开始');
  if (fileInput?.files?.[0]) {
    run(fileInput.files[0]);
  }

  const sampleBtns = [...mount.querySelectorAll('[data-sample-url]')];
  let sampleRunning = false;
  function setSampleButtonsDisabled(disabled) {
    sampleBtns.forEach((b) => {
      b.disabled = disabled;
    });
  }

  sampleBtns.forEach((btn) => {
    const loadSample = async () => {
      if (sampleRunning || isRunning) return;
      if (isFetchingUrl) abortActiveUrlFetch('superseded');
      const sampleUrl = btn.getAttribute('data-sample-url');
      const sampleName =
        btn.getAttribute('data-sample-name') || sampleUrl?.split('/').pop() || 'sample.jpg';
      if (!sampleUrl) return;
      sampleRunning = true;
      setSampleButtonsDisabled(true);
      try {
        setStatus(L.loading || '正在加载样本…');
        const resp = await fetch(sampleUrl);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        const file = new File([blob], sampleName, { type: blob.type || guessMime(sampleName) });
        ga('sample_run', { sample_name: cleanToken(sampleName), tool_type: toolType });
        await run(file);
      } catch (err) {
        console.error(err);
        setStatus(L.sampleLoadFailed || L.analysisFailed || '样本加载失败，请重试。', {
          isError: true,
          retryLabel: L.retry || '重试',
          onRetry: loadSample,
        });
      } finally {
        sampleRunning = false;
        setSampleButtonsDisabled(false);
      }
    };
    btn.addEventListener('click', loadSample);
  });
}

if (typeof document !== 'undefined') {
  initToolInspector();
}
