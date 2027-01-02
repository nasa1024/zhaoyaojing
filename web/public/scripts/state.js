export const EVIDENCE_STATE = { A: 'A', B: 'B', C: 'C', D: 'D' };

const AI_SOURCE_HINTS = [
  'trainedalgorithmicmedia',
  'compositewithtrainedalgorithmicmedia',
  'compositesynthetic',
  'algorithmicmedia',
  'datadrivenmedia',
  'trainedalgorithmicdata',
];
const CAMERA_HINTS = ['make', 'model', '相机', 'camera', 'lens', '镜头'];
const AI_TOOL_HINTS = [
  'openai',
  'dall-e',
  'dall·e',
  'dalle',
  'gpt image',
  'imagen',
  'gemini',
  'google ai',
  'midjourney',
  'stable diffusion',
  'stability',
  'firefly',
  'flux',
  'ideogram',
  'leonardo',
  'novelai',
  'sora',
  'kling',
  'runway',
  'pika',
  'veo',
  'comfyui',
  'grok',
  'seedream',
  'recraft',
  'qwen',
  'jimeng',
];

function manifestPointsToAi(m) {
  if (!m) return false;
  const dst = (m.digital_source_type || '').toLowerCase();
  if (AI_SOURCE_HINTS.some((h) => dst.includes(h))) return true;
  if (m.claim_generator && typeof m.claim_generator === 'string') {
    const cg = m.claim_generator.toLowerCase();
    if (AI_TOOL_HINTS.some((h) => cg.includes(h))) return true;
  }
  return false;
}

function aiSignals(report) {
  return (report.signals || []).filter((s) => (s.confidence || 'none') !== 'none');
}

// The "no camera fields" hint also mentions cameras, but it supports an AI origin
// instead of contradicting one.
function reportsMissingCamera(signal) {
  return (signal.details || []).some((d) => d.key === 'camera_tags_present' && d.value === '0');
}

export function hasFieldConflict(report) {
  const signals = report.signals || [];
  const cameraLike = signals.some(
    (s) =>
      CAMERA_HINTS.some((h) => (s.description || '').toLowerCase().includes(h)) &&
      !s.tool &&
      !reportsMissingCamera(s),
  );
  const aiTool = signals.some((s) => Boolean(s.tool));
  return cameraLike && aiTool;
}

// The signing certificate has expired and nothing else failed, so the signature
// still matches the file. An expired certificate may also be reported as
// untrusted if its root is not in the trust list.
function onlyCertificateExpired(prov) {
  const EXPIRED = 'signingCredential.expired';
  const codes = (prov.validation_status || []).map((issue) => issue.code);
  return (
    prov.state === 'invalid' &&
    codes.includes(EXPIRED) &&
    codes.every((code) => code === EXPIRED || code === 'signingCredential.untrusted')
  );
}

// Plain-text origin for exports, e.g. "openai / gpt-image-2".
function originText(attribution) {
  if (!attribution) return '';
  const { tool, model, product_alias: alias } = attribution;
  const named = [tool, model && alias ? `${model} (${alias})` : model].filter(Boolean);
  return named.join(' / ') || 'AI-generated (no tool named)';
}

export function deriveEvidenceState(report) {
  const prov = report.provenance || { state: 'unsigned', manifest: null };
  const ai = aiSignals(report);
  const provAi = manifestPointsToAi(prov.manifest);
  const conflicts = [];
  let state,
    signature = null,
    untrustedSignature = false,
    level;

  if (prov.state === 'invalid') {
    state = EVIDENCE_STATE.D;
    conflicts.push('signature-invalid');
    level = 'fail';
  } else if (hasFieldConflict(report)) {
    state = EVIDENCE_STATE.D;
    conflicts.push('field-conflict');
    level = 'fail';
  } else if (prov.state === 'trusted' && provAi) {
    state = EVIDENCE_STATE.A;
    signature = 'trusted';
    level = 'verified';
  } else if (prov.state === 'valid' && (provAi || ai.length > 0)) {
    state = EVIDENCE_STATE.B;
    signature = 'valid';
    untrustedSignature = true;
    level = 'weak';
  } else if (ai.length > 0) {
    state = EVIDENCE_STATE.B;
    level = 'weak';
  } else {
    state = EVIDENCE_STATE.C;
    level = 'unknown';
  }

  return {
    state,
    level,
    signature,
    untrustedSignature,
    conflicts,
    aiSignals: ai,
    origin: originText(report.attribution),
    // Nothing in the file declares an AI origin; only the file name, missing
    // camera fields or image statistics point to one.
    heuristicOnly: report.evidence_level === 'heuristic',
    // Still state D, but without a broken signature or conflicting fields.
    certificateExpired: onlyCertificateExpired(prov) && !hasFieldConflict(report),
    hasProvenanceAi: provAi,
  };
}
