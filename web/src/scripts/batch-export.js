// ─── Batch filtering, CSV/JSON serialization, and local download ────
// Runs 100% locally in the browser with zero third-party dependencies.

const OBJECT_URL_TTL_MS = 30_000;
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export const BATCH_FILTERS = ['all', 'ai', 'none', 'high', 'medium', 'low', 'error'];

export const CSV_COLUMNS = [
  'file_name',
  'mime_type',
  'media_type',
  'ai_verdict',
  'overall_confidence',
  'evidence_state',
  'signal_count',
  'signal_summaries',
  'evidence_level',
  'declared_tool',
  'declared_model',
  'attribution_scope',
  'evidence_field',
  'signature_trust',
  'status',
  'error',
];

export function matchesBatchFilter(entry, filter = 'all') {
  if (entry?.error || !entry?.report) {
    return filter === 'all' || filter === 'error';
  }
  const report = entry.report;
  const aiDetected = Boolean(report.ai_generated);
  const confidence = String(report.overall_confidence || 'none').toLowerCase();

  switch (filter) {
    case 'error':
      return false;
    case 'ai':
      return aiDetected;
    case 'none':
      return !aiDetected;
    case 'high':
    case 'medium':
    case 'low':
      return confidence === filter;
    case 'all':
    default:
      return true;
  }
}

export function filterBatchResults(results, filter = 'all') {
  return (results || []).filter((entry) => matchesBatchFilter(entry, filter));
}

export function formatSignalSummary(signal) {
  const conf = String(signal?.confidence || 'none').toUpperCase();
  const source = signal?.source || 'UNKNOWN';
  const tool = signal?.tool ? ` (${signal.tool})` : '';
  const desc = signal?.description || '';
  return `[${conf}] ${source}${tool}${desc ? `: ${desc}` : ''}`;
}

export function serializeBatchRecord(entry, deriveEvidenceState) {
  const file = entry?.file;
  if (entry?.error || !entry?.report) {
    const mimeType = file?.type || 'unknown';
    const mediaType = mimeType.startsWith('audio/')
      ? 'audio'
      : mimeType.startsWith('video/')
        ? 'video'
        : 'image';
    const errorMessage = String(entry?.error || 'Analysis failed');
    return {
      file_name: file?.name || '—',
      mime_type: mimeType,
      media_type: mediaType,
      status: 'error',
      error: errorMessage,
      ai_generated: false,
      ai_verdict: 'Analysis error',
      overall_confidence: 'error',
      evidence_state: 'ERROR',
      signal_count: 0,
      signal_summaries: [],
      evidence_level: '',
      declared_tool: '',
      declared_model: '',
      attribution_scope: '',
      evidence_field: '',
      signature_trust: '',
    };
  }

  const report = entry.report;
  const mimeType = report.mime_type || file?.type || 'unknown';
  const mediaType =
    report.media_type ||
    (mimeType.startsWith('audio/') ? 'audio' : mimeType.startsWith('video/') ? 'video' : 'image');
  const signals = Array.isArray(report.signals) ? report.signals : [];
  const attribution = report.attribution || {};
  const derived =
    typeof deriveEvidenceState === 'function' ? deriveEvidenceState(report) : { state: 'C' };
  const provState = report.provenance?.state || '';
  const signatureTrust =
    derived?.certificateExpired || attribution.c2pa_validation === 'expired'
      ? 'expired'
      : provState === 'valid'
        ? 'valid_untrusted'
        : provState === 'trusted' || provState === 'invalid' || provState === 'unsigned'
          ? provState
          : '';

  return {
    file_name: report.file_name || file?.name || '—',
    mime_type: mimeType,
    media_type: mediaType,
    status: 'ok',
    error: '',
    ai_generated: Boolean(report.ai_generated),
    ai_verdict: report.ai_generated ? 'AI signals detected' : 'No AI signals found',
    overall_confidence: String(report.overall_confidence || 'none').toLowerCase(),
    evidence_state: derived?.state || 'C',
    signal_count: signals.length,
    signal_summaries: signals.map(formatSignalSummary),
    evidence_level: report.evidence_level || '',
    declared_tool: attribution.tool || '',
    declared_model: attribution.model || '',
    attribution_scope: attribution.scope || '',
    evidence_field: attribution.evidence_field || '',
    signature_trust: signatureTrust,
  };
}

export function escapeCsvCell(value) {
  let str = value == null ? '' : String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildBatchCsv(results, deriveEvidenceState) {
  const header = CSV_COLUMNS.map(escapeCsvCell).join(',');
  const rows = (results || []).map((entry) => {
    const rec = serializeBatchRecord(entry, deriveEvidenceState);
    return CSV_COLUMNS.map((column) => rec[column])
      .map((value) => escapeCsvCell(Array.isArray(value) ? value.join('; ') : value))
      .join(',');
  });
  return `\uFEFF${[header, ...rows].join('\r\n')}`;
}

export function buildBatchJson(allResults, filteredResults, filter, deriveEvidenceState) {
  const all = allResults || [];
  const exported = filteredResults || [];
  const records = exported.map((entry) => serializeBatchRecord(entry, deriveEvidenceState));
  const payload = {
    tool: 'AICheck365',
    exported_at: new Date().toISOString(),
    processing: 'Local browser only',
    filter: filter || 'all',
    total_files: all.length,
    exported_files: records.length,
    ai_detected_count: records.filter((r) => r.ai_generated).length,
    error_count: records.filter((r) => r.status === 'error').length,
    reports: records,
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadBlob(filename, blob, ttlMs = OBJECT_URL_TTL_MS) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), ttlMs);
}
