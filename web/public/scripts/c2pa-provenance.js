// Shared client-side C2PA provenance parser and HTML renderer.
// Used by both the homepage detector (/scripts/render.js) and raw tool
// inspectors (src/scripts/tool-inspector.js). Zero external dependencies,
// no network calls, and never imports state.js or renders A/B/C/D verdicts.

const DEFAULT_MAX_DEPTH = 10;
const DEFAULT_MAX_NODES = 100;

export function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
}

const DEFAULT_LABELS = {
  sectionTitle: 'C2PA Provenance',
  signerTitle: 'Signer & Trust',
  treeTitle: 'Provenance Tree',
  timelineTitle: 'Edit & Action Timeline',
  issuer: 'Issuer',
  commonName: 'Signer',
  signedAt: 'Signed at',
  algorithm: 'Algorithm',
  generator: 'Generator',
  format: 'Format',
  sourceType: 'Source type',
  softwareAgent: 'Software agent',
  parameters: 'Parameters',
  validation: 'Validation',
  activeManifest: 'Active manifest',
  noEmbeddedManifest: 'No embedded manifest',
  cycleDetected: 'Cycle detected — traversal stopped',
  depthTruncated: 'Nested ingredients truncated at depth limit',
  actionsCount: 'actions',
  ingredientsCount: 'ingredients',
  trust: {
    trusted:
      'Cryptographic signature is valid and the signer chains to the bundled C2PA Trust List snapshot (2026-12-21).',
    valid:
      'Cryptographic signature matches the file content, but the signer does not chain to the bundled C2PA Trust List snapshot (2026-12-21) and cannot be confirmed.',
    expired:
      'Signature matches the file content, but the signing certificate has expired and cannot be confirmed as valid at signing time.',
    invalid: 'Signature or content hash validation failed; claims cannot be verified.',
    unsigned: 'No cryptographic C2PA signature found.',
  },
  nodeStatus: {
    trusted: 'Trusted',
    valid: 'Valid (untrusted)',
    expired: 'Expired',
    invalid: 'Invalid',
    unknown: 'Unverified',
  },
  relationships: {
    parentOf: 'Parent of',
    componentOf: 'Component of',
    inputTo: 'Input to',
  },
  actions: {
    'c2pa.created': 'Created',
    'c2pa.edited': 'Edited',
    'c2pa.opened': 'Opened',
    'c2pa.placed': 'Placed',
    'c2pa.cropped': 'Cropped',
    'c2pa.resized': 'Resized',
    'c2pa.converted': 'Converted',
    'c2pa.color_adjustments': 'Color adjustments',
    'c2pa.filtered': 'Filtered',
    'c2pa.drawing': 'Drawing / painting',
    'c2pa.published': 'Published',
    'c2pa.repackaged': 'Repackaged',
    'c2pa.transcoded': 'Transcoded',
    'c2pa.watermarked': 'Watermarked',
    'c2pa.unknown': 'Unknown edit',
  },
  sourceTypes: {
    trainedAlgorithmicMedia: 'AI-generated (trained algorithmic media)',
    compositeWithTrainedAlgorithmicMedia: 'Composite with AI-generated elements',
    algorithmicMedia: 'Algorithmically generated media',
    digitalCapture: 'Digital camera capture',
    compositeCapture: 'Composite of real captures',
    digitalArt: 'Human-created digital art',
    humanEdits: 'Human edits',
    compositeSynthetic: 'Composite synthetic media',
  },
};

function mergeLabels(custom = {}) {
  return {
    ...DEFAULT_LABELS,
    ...custom,
    trust: { ...DEFAULT_LABELS.trust, ...(custom.trust || {}) },
    nodeStatus: { ...DEFAULT_LABELS.nodeStatus, ...(custom.nodeStatus || {}) },
    relationships: { ...DEFAULT_LABELS.relationships, ...(custom.relationships || {}) },
    actions: { ...DEFAULT_LABELS.actions, ...(custom.actions || {}) },
    sourceTypes: { ...DEFAULT_LABELS.sourceTypes, ...(custom.sourceTypes || {}) },
  };
}

function asString(value) {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function formatClaimGenerator(manifest) {
  if (!manifest || typeof manifest !== 'object') return '';
  if (typeof manifest.claim_generator === 'string' && manifest.claim_generator.trim()) {
    return manifest.claim_generator.trim();
  }
  const info = manifest.claim_generator_info;
  if (Array.isArray(info) && info.length) {
    const parts = info
      .map((entry) => {
        if (typeof entry === 'string') return entry.trim();
        if (!entry || typeof entry !== 'object') return '';
        const name = asString(entry.name);
        const version = asString(entry.version);
        return [name, version].filter(Boolean).join(' ');
      })
      .filter(Boolean);
    if (parts.length) return parts.join(', ');
  }
  return '';
}

function formatSoftwareAgent(agent) {
  if (!agent) return '';
  if (typeof agent === 'string') return agent.trim();
  if (typeof agent === 'object') {
    const name = asString(agent.name);
    const version = asString(agent.version);
    return [name, version].filter(Boolean).join(' ');
  }
  return '';
}

export function normalizeDigitalSourceType(raw) {
  const s = asString(raw);
  if (!s) return '';
  const idx = s.lastIndexOf('/');
  return idx >= 0 ? s.slice(idx + 1) : s;
}

function extractActionParameters(params) {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return [];
  const entries = [];
  for (const [key, val] of Object.entries(params)) {
    if (val == null) continue;
    // Skip internal JUMBF ingredient hash references to keep timeline readable
    if (key === 'ingredients' && Array.isArray(val)) continue;
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      const text = String(val).trim();
      if (text) entries.push({ key, value: text.length > 160 ? `${text.slice(0, 157)}...` : text });
    } else if (Array.isArray(val)) {
      const primitives = val
        .filter((v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
        .map((v) => String(v));
      if (primitives.length) {
        const joined = primitives.join(', ');
        entries.push({
          key,
          value: joined.length > 160 ? `${joined.slice(0, 157)}...` : joined,
        });
      }
    } else if (typeof val === 'object') {
      const summary = Object.entries(val)
        .filter(([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
        .slice(0, 4)
        .map(([k, v]) => `${k}=${v}`)
        .join(', ');
      if (summary) {
        entries.push({
          key,
          value: summary.length > 160 ? `${summary.slice(0, 157)}...` : summary,
        });
      }
    }
    if (entries.length >= 6) break;
  }
  return entries;
}

function extractManifestActions(manifest, nodeId, nodeTitle) {
  const assertions = Array.isArray(manifest?.assertions) ? manifest.assertions : [];
  const actions = [];
  for (const assertion of assertions) {
    if (!assertion || typeof assertion !== 'object') continue;
    const label = asString(assertion.label);
    if (
      label !== 'c2pa.actions' &&
      label !== 'c2pa.actions.v2' &&
      !label.startsWith('c2pa.actions.')
    )
      continue;
    const rawList = Array.isArray(assertion.data?.actions)
      ? assertion.data.actions
      : Array.isArray(assertion.actions)
        ? assertion.actions
        : [];
    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const action = asString(item.action);
      if (!action) continue;
      const softwareAgent = formatSoftwareAgent(item.softwareAgent ?? item.software_agent);
      const when = asString(item.when);
      const digitalSourceType = normalizeDigitalSourceType(
        item.digitalSourceType ?? item.digital_source_type,
      );
      const parameters = extractActionParameters(item.parameters);
      actions.push({
        action,
        softwareAgent,
        when,
        digitalSourceType,
        parameters,
        nodeId,
        nodeTitle,
      });
    }
  }
  return actions;
}

function extractSignature(manifest) {
  const sig = manifest?.signature_info || manifest?.signatureInfo;
  if (!sig || typeof sig !== 'object') return null;
  const issuer = asString(sig.issuer);
  const commonName = asString(sig.common_name ?? sig.commonName);
  const time = asString(sig.time);
  const alg = asString(sig.alg);
  const certSerialNumber = asString(sig.cert_serial_number ?? sig.certSerialNumber);
  if (!issuer && !commonName && !time && !alg && !certSerialNumber) return null;
  return { issuer, commonName, time, alg, certSerialNumber };
}

function classifyIssues(issues, fallbackState = 'unknown') {
  const list = Array.isArray(issues) ? issues.filter(Boolean) : [];
  if (!list.length) return fallbackState;
  const codes = list.map((item) =>
    typeof item === 'string' ? item : asString(item.code || item.explanation),
  );
  const hasHardFailure = codes.some((c) => {
    const low = c.toLowerCase();
    return (
      !low.includes('expired') &&
      !low.includes('untrusted') &&
      !low.includes('validated') &&
      !low.includes('match') &&
      !low.includes('insidevalidity')
    );
  });
  if (hasHardFailure) return 'invalid';
  if (codes.some((c) => c.toLowerCase().includes('expired'))) return 'expired';
  if (fallbackState === 'trusted' || fallbackState === 'valid') return fallbackState;
  return 'valid';
}

function collectManifestValidation(
  manifestId,
  data,
  externalValidationStatus,
  ingredient,
  isRoot,
  topState,
) {
  const issues = [];
  const addIssues = (arr) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (!item) continue;
      if (typeof item === 'string') {
        issues.push({ code: item, explanation: '' });
      } else if (typeof item === 'object' && (item.code || item.explanation)) {
        issues.push({ code: asString(item.code), explanation: asString(item.explanation) });
      }
    }
  };

  // 1. Ingredient-scoped validation_status (v1) or validation_results (v2)
  if (ingredient) {
    addIssues(ingredient.validation_status);
    addIssues(ingredient.validation_results?.activeManifest?.failure);
  }

  // 2. Top-level validation_status entries targeting this manifestId
  const topList = [
    ...(Array.isArray(data?.validation_status) ? data.validation_status : []),
    ...(Array.isArray(externalValidationStatus) ? externalValidationStatus : []),
  ];
  const seen = new Set(issues.map((i) => `${i.code}|${i.explanation}`));
  for (const item of topList) {
    if (!item || typeof item !== 'object') continue;
    const url = asString(item.url);
    const matchesNode = manifestId ? url.includes(manifestId) : false;
    if (matchesNode || (isRoot && !url)) {
      const key = `${asString(item.code)}|${asString(item.explanation)}`;
      if (!seen.has(key)) {
        seen.add(key);
        issues.push({ code: asString(item.code), explanation: asString(item.explanation) });
      }
    }
  }

  // 3. v2 validation_results.ingredientDeltas targeting this manifestId
  const deltas = Array.isArray(data?.validation_results?.ingredientDeltas)
    ? data.validation_results.ingredientDeltas
    : [];
  for (const delta of deltas) {
    const failures = Array.isArray(delta?.validationDeltas?.failure)
      ? delta.validationDeltas.failure
      : [];
    for (const item of failures) {
      const url = asString(item?.url);
      if (manifestId && url.includes(manifestId)) {
        const key = `${asString(item.code)}|${asString(item.explanation)}`;
        if (!seen.has(key)) {
          seen.add(key);
          issues.push({ code: asString(item.code), explanation: asString(item.explanation) });
        }
      }
    }
  }

  let status = 'unknown';
  if (isRoot) {
    const normalizedTop = asString(topState || data?.validation_state).toLowerCase();
    if (normalizedTop === 'trusted') status = 'trusted';
    else if (normalizedTop === 'valid') status = 'valid';
    else if (normalizedTop === 'invalid') status = classifyIssues(issues, 'invalid');
    else status = classifyIssues(issues, 'unknown');
  } else if (issues.length) {
    status = classifyIssues(issues, 'invalid');
  } else if (
    Array.isArray(ingredient?.validation_results?.activeManifest?.success) &&
    ingredient.validation_results.activeManifest.success.length > 0
  ) {
    status = 'valid';
  } else if (manifestId) {
    status = 'valid';
  }

  return { status, issues };
}

/**
 * Parse a C2PA reader.json() string (or object) into a normalized manifest tree
 * and chronological action timeline. Returns null if the input is absent,
 * malformed, or has no manifest store.
 */
export function parseC2paProvenance(rawJson, options = {}) {
  if (!rawJson) return null;
  let data = rawJson;
  if (typeof rawJson === 'string') {
    try {
      data = JSON.parse(rawJson);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;

  const manifests = data.manifests;
  if (!manifests || typeof manifests !== 'object' || Array.isArray(manifests)) return null;
  const manifestKeys = Object.keys(manifests);
  if (!manifestKeys.length) return null;

  const activeId =
    typeof data.active_manifest === 'string' && manifests[data.active_manifest]
      ? data.active_manifest
      : manifestKeys[0];
  if (!activeId || !manifests[activeId] || typeof manifests[activeId] !== 'object') return null;

  const maxDepth =
    Number.isInteger(options.maxDepth) && options.maxDepth >= 0
      ? options.maxDepth
      : DEFAULT_MAX_DEPTH;
  const maxNodes =
    Number.isInteger(options.maxNodes) && options.maxNodes >= 1
      ? options.maxNodes
      : DEFAULT_MAX_NODES;
  const externalValidation = options.validationStatus || [];
  const topState = options.state || data.validation_state || '';

  let nodeCount = 0;

  function buildNode(manifestId, ingredient, depth, ancestors) {
    nodeCount += 1;
    const isRoot = depth === 0;
    const manifest =
      manifestId && manifests[manifestId] && typeof manifests[manifestId] === 'object'
        ? manifests[manifestId]
        : null;

    const title =
      asString(manifest?.title) ||
      asString(ingredient?.title) ||
      asString(manifestId) ||
      'Manifest';
    const format = asString(manifest?.format) || asString(ingredient?.format);
    const claimGenerator = formatClaimGenerator(manifest);
    const relationship = isRoot ? '' : asString(ingredient?.relationship);
    const signature = extractSignature(manifest);
    const actions = manifest ? extractManifestActions(manifest, manifestId || '', title) : [];
    const digitalSourceType = actions.find((a) => a.digitalSourceType)?.digitalSourceType || '';
    const validation = collectManifestValidation(
      manifestId,
      data,
      externalValidation,
      ingredient,
      isRoot,
      topState,
    );

    const node = {
      id: manifestId || '',
      title,
      format,
      claimGenerator,
      relationship,
      signature,
      digitalSourceType,
      validation,
      actions,
      ingredients: [],
      depth,
      hasManifest: Boolean(manifest),
      cycle: false,
      truncated: false,
    };

    const rawIngredients = Array.isArray(manifest?.ingredients) ? manifest.ingredients : [];
    if (!rawIngredients.length) return node;

    if (depth >= maxDepth) {
      node.truncated = true;
      return node;
    }

    const nextAncestors = new Set(ancestors);
    if (manifestId) nextAncestors.add(manifestId);

    for (const ing of rawIngredients) {
      if (!ing || typeof ing !== 'object') continue;
      if (nodeCount >= maxNodes) {
        node.truncated = true;
        break;
      }
      const childManifestId = asString(ing.active_manifest ?? ing.activeManifest);
      if (childManifestId && nextAncestors.has(childManifestId)) {
        nodeCount += 1;
        node.ingredients.push({
          id: childManifestId,
          title: asString(ing.title) || childManifestId,
          format: asString(ing.format),
          claimGenerator: '',
          relationship: asString(ing.relationship),
          signature: null,
          digitalSourceType: '',
          validation: collectManifestValidation(
            childManifestId,
            data,
            externalValidation,
            ing,
            false,
            topState,
          ),
          actions: [],
          ingredients: [],
          depth: depth + 1,
          hasManifest: false,
          cycle: true,
          truncated: false,
        });
        continue;
      }

      node.ingredients.push(buildNode(childManifestId || null, ing, depth + 1, nextAncestors));
    }

    return node;
  }

  const root = buildNode(activeId, null, 0, new Set());

  // Build chronological timeline: post-order (oldest ingredients first -> root manifest last),
  // preserving original order when timestamps are missing, or sorting chronologically when
  // all entries have parseable ISO timestamps.
  const timeline = [];
  function collectTimeline(node) {
    for (const child of node.ingredients) collectTimeline(child);
    for (const action of node.actions) timeline.push(action);
  }
  collectTimeline(root);

  if (timeline.length > 1 && timeline.every((a) => a.when && !Number.isNaN(Date.parse(a.when)))) {
    timeline.sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
  }

  return {
    activeManifestId: activeId,
    manifestCount: manifestKeys.length,
    root,
    timeline,
    signer: root.signature,
    rootValidation: root.validation,
  };
}

function countTreeNodes(node) {
  return 1 + node.ingredients.reduce((sum, child) => sum + countTreeNodes(child), 0);
}

function actionDisplayName(actionCode, labels) {
  return labels.actions[actionCode] || actionCode;
}

function sourceTypeDisplayName(code, labels) {
  return labels.sourceTypes[code] || code;
}

function relationshipDisplayName(rel, labels) {
  return labels.relationships[rel] || rel;
}

function collectNodeSearchText(node, labels) {
  const parts = [
    node.title,
    node.format,
    node.claimGenerator,
    node.relationship,
    relationshipDisplayName(node.relationship, labels),
    node.digitalSourceType,
    sourceTypeDisplayName(node.digitalSourceType, labels),
    node.id,
    node.signature?.issuer,
    node.signature?.commonName,
    node.signature?.time,
    node.signature?.alg,
    node.validation?.status,
    labels.nodeStatus[node.validation?.status],
    ...(node.validation?.issues || []).map((i) => `${i.code} ${i.explanation}`),
    ...node.actions.map(
      (a) =>
        `${a.action} ${actionDisplayName(a.action, labels)} ${a.softwareAgent} ${a.when} ${a.digitalSourceType}`,
    ),
  ];
  for (const child of node.ingredients) {
    parts.push(collectNodeSearchText(child, labels));
  }
  return parts.filter(Boolean).join(' ').toLowerCase();
}

function statusTone(status) {
  if (status === 'trusted') return 'valid';
  if (status === 'valid' || status === 'expired') return 'warn';
  if (status === 'invalid') return 'invalid';
  return 'neutral';
}

function renderSignerCard(parsed, state, labels, includeSearchAttrs) {
  const sig = parsed?.signer;
  const effectiveStatus = parsed?.rootValidation?.status || state || 'unsigned';
  const trustCopy = labels.trust[effectiveStatus] || labels.trust[state] || '';
  if (!sig && !trustCopy) return '';

  const fields = [];
  if (sig?.issuer) fields.push([labels.issuer, sig.issuer]);
  if (sig?.commonName && sig.commonName !== sig.issuer)
    fields.push([labels.commonName, sig.commonName]);
  if (sig?.time) fields.push([labels.signedAt, sig.time]);
  if (sig?.alg) fields.push([labels.algorithm, sig.alg]);

  const searchAttr = includeSearchAttrs
    ? ` data-search="${escapeHtml(`${labels.signerTitle} ${fields.map(([, v]) => v).join(' ')} ${trustCopy}`.toLowerCase())}"`
    : '';

  const dl = fields.length
    ? `<dl class="c2pa-signer-grid">${fields
        .map(
          ([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd class="mono">${escapeHtml(v)}</dd></div>`,
        )
        .join('')}</dl>`
    : '';

  return `<div class="c2pa-signer-card c2pa-signer-card--${escapeHtml(statusTone(effectiveStatus))}"${searchAttr}>
    <div class="c2pa-signer-head">
      <span class="c2pa-signer-title">${escapeHtml(labels.signerTitle)}</span>
      <span class="c2pa-pill c2pa-pill--${escapeHtml(statusTone(effectiveStatus))}">${escapeHtml(labels.nodeStatus[effectiveStatus] || effectiveStatus)}</span>
    </div>
    ${dl}
    ${trustCopy ? `<p class="c2pa-trust-note">${escapeHtml(trustCopy)}</p>` : ''}
  </div>`;
}

function renderTreeNode(node, labels, includeSearchAttrs) {
  const tone = statusTone(node.validation?.status);
  const statusText = labels.nodeStatus[node.validation?.status] || node.validation?.status || '';
  const relText = node.relationship
    ? relationshipDisplayName(node.relationship, labels)
    : node.depth === 0
      ? labels.activeManifest
      : '';
  const searchAttr = includeSearchAttrs
    ? ` data-search="${escapeHtml(collectNodeSearchText(node, labels))}"`
    : '';

  const metaRows = [];
  if (node.claimGenerator) metaRows.push([labels.generator, node.claimGenerator]);
  if (node.format) metaRows.push([labels.format, node.format]);
  if (node.digitalSourceType) {
    metaRows.push([labels.sourceType, sourceTypeDisplayName(node.digitalSourceType, labels)]);
  }
  if (node.signature?.issuer) {
    const signerLabel =
      node.signature.commonName && node.signature.commonName !== node.signature.issuer
        ? `${node.signature.issuer} (${node.signature.commonName})`
        : node.signature.issuer;
    metaRows.push([labels.issuer, signerLabel]);
  }
  if (node.signature?.time) metaRows.push([labels.signedAt, node.signature.time]);
  if (node.validation?.issues?.length) {
    metaRows.push([
      labels.validation,
      node.validation.issues
        .map((i) => i.code || i.explanation)
        .filter(Boolean)
        .join(', '),
    ]);
  }

  const metaHtml = metaRows.length
    ? `<dl class="c2pa-node-meta">${metaRows
        .map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`)
        .join('')}</dl>`
    : '';

  const notices = [];
  if (node.cycle) {
    notices.push(
      `<p class="c2pa-node-notice c2pa-node-notice--warn">${escapeHtml(labels.cycleDetected)}</p>`,
    );
  }
  if (node.truncated) {
    notices.push(
      `<p class="c2pa-node-notice c2pa-node-notice--warn">${escapeHtml(labels.depthTruncated)}</p>`,
    );
  }
  if (!node.hasManifest && !node.cycle && node.depth > 0) {
    notices.push(`<p class="c2pa-node-notice">${escapeHtml(labels.noEmbeddedManifest)}</p>`);
  }

  const childrenHtml = node.ingredients.length
    ? `<div class="c2pa-node-children">${node.ingredients
        .map((child) => renderTreeNode(child, labels, includeSearchAttrs))
        .join('')}</div>`
    : '';

  const openAttr = node.depth === 0 ? ' open' : '';
  const counts = [];
  if (node.actions.length) counts.push(`${node.actions.length} ${labels.actionsCount}`);
  if (node.ingredients.length) counts.push(`${node.ingredients.length} ${labels.ingredientsCount}`);

  return `<details class="c2pa-node c2pa-node--depth-${Math.min(node.depth, 4)}"${openAttr}${searchAttr}>
    <summary class="c2pa-node-summary">
      <span class="c2pa-node-chevron" aria-hidden="true"></span>
      <strong class="c2pa-node-title">${escapeHtml(node.title)}</strong>
      ${relText ? `<span class="c2pa-pill c2pa-pill--rel">${escapeHtml(relText)}</span>` : ''}
      ${node.format ? `<span class="c2pa-pill c2pa-pill--fmt mono">${escapeHtml(node.format)}</span>` : ''}
      ${statusText ? `<span class="c2pa-pill c2pa-pill--${escapeHtml(tone)}">${escapeHtml(statusText)}</span>` : ''}
      ${counts.length ? `<span class="c2pa-node-counts">${escapeHtml(counts.join(' · '))}</span>` : ''}
    </summary>
    <div class="c2pa-node-body">
      ${metaHtml}
      ${notices.join('')}
      ${childrenHtml}
    </div>
  </details>`;
}

function renderTimeline(timeline, multiNode, labels, includeSearchAttrs) {
  if (!Array.isArray(timeline) || !timeline.length) return '';

  const items = timeline
    .map((item) => {
      const displayAction = actionDisplayName(item.action, labels);
      const sourceLabel = item.digitalSourceType
        ? sourceTypeDisplayName(item.digitalSourceType, labels)
        : '';
      const paramsText = (item.parameters || []).map((p) => `${p.key}: ${p.value}`).join(' · ');
      const searchText = [
        item.action,
        displayAction,
        item.softwareAgent,
        item.when,
        item.digitalSourceType,
        sourceLabel,
        item.nodeTitle,
        paramsText,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const searchAttr = includeSearchAttrs ? ` data-search="${escapeHtml(searchText)}"` : '';

      const metaParts = [];
      if (item.softwareAgent) {
        metaParts.push(
          `<span><strong>${escapeHtml(labels.softwareAgent)}:</strong> ${escapeHtml(item.softwareAgent)}</span>`,
        );
      }
      if (sourceLabel) {
        metaParts.push(
          `<span><strong>${escapeHtml(labels.sourceType)}:</strong> ${escapeHtml(sourceLabel)}</span>`,
        );
      }
      if (multiNode && item.nodeTitle) {
        metaParts.push(`<span class="c2pa-action-node mono">${escapeHtml(item.nodeTitle)}</span>`);
      }

      const paramsHtml = item.parameters?.length
        ? `<div class="c2pa-action-params mono">${item.parameters
            .map((p) => `<span>${escapeHtml(p.key)}=${escapeHtml(p.value)}</span>`)
            .join('')}</div>`
        : '';

      return `<li class="c2pa-action-item"${searchAttr}>
        <div class="c2pa-action-head">
          <strong class="c2pa-action-name">${escapeHtml(displayAction)}</strong>
          <code class="c2pa-action-code">${escapeHtml(item.action)}</code>
          ${item.when ? `<time class="c2pa-action-time mono">${escapeHtml(item.when)}</time>` : ''}
        </div>
        ${metaParts.length ? `<div class="c2pa-action-meta">${metaParts.join('')}</div>` : ''}
        ${paramsHtml}
      </li>`;
    })
    .join('');

  return `<div class="c2pa-timeline">
    <h4 class="c2pa-subhead">${escapeHtml(labels.timelineTitle)}</h4>
    <ol class="c2pa-timeline-list">${items}</ol>
  </div>`;
}

/**
 * Render the shared C2PA provenance UI (signer summary, collapsible tree,
 * and action timeline). Degrades gracefully to flat manifest summary if
 * `parsed` is null and `fallbackManifest` is provided.
 */
export function renderProvenanceHtml(parsed, options = {}) {
  const labels = mergeLabels(options.labels);
  const includeSearchAttrs = Boolean(options.includeSearchAttrs);
  const state = options.state || 'unsigned';
  const showSigner = options.showSigner !== false;
  const showTreeHeading = options.showTreeHeading !== false;
  const wrapSection = options.wrapSection !== false;

  if (!parsed) {
    const fm = options.fallbackManifest;
    if (!fm || typeof fm !== 'object') return '';
    const rows = [];
    if (fm.title) rows.push([labels.activeManifest, fm.title]);
    if (fm.claim_generator) rows.push([labels.generator, fm.claim_generator]);
    if (fm.format) rows.push([labels.format, fm.format]);
    if (fm.digital_source_type) {
      rows.push([
        labels.sourceType,
        sourceTypeDisplayName(normalizeDigitalSourceType(fm.digital_source_type), labels),
      ]);
    }
    if (!rows.length) return '';
    const trustCopy = labels.trust[state] || '';
    const inner = `<div class="c2pa-signer-card c2pa-signer-card--${escapeHtml(statusTone(state))}">
      <dl class="c2pa-signer-grid">${rows
        .map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`)
        .join('')}</dl>
      ${trustCopy ? `<p class="c2pa-trust-note">${escapeHtml(trustCopy)}</p>` : ''}
    </div>`;
    return wrapSection
      ? `<section class="c2pa-provenance"><h3>${escapeHtml(labels.sectionTitle)}</h3>${inner}</section>`
      : inner;
  }

  const parts = [];
  if (showSigner) {
    const signerHtml = renderSignerCard(parsed, state, labels, includeSearchAttrs);
    if (signerHtml) parts.push(signerHtml);
  }

  const treeHtml = `<div class="c2pa-tree">
    ${showTreeHeading ? `<h4 class="c2pa-subhead">${escapeHtml(labels.treeTitle)}</h4>` : ''}
    ${renderTreeNode(parsed.root, labels, includeSearchAttrs)}
  </div>`;
  parts.push(treeHtml);

  const multiNode = countTreeNodes(parsed.root) > 1;
  const timelineHtml = renderTimeline(parsed.timeline, multiNode, labels, includeSearchAttrs);
  if (timelineHtml) parts.push(timelineHtml);

  const inner = parts.join('\n');
  if (!wrapSection) return inner;
  return `<section class="c2pa-provenance">
    <h3>${escapeHtml(labels.sectionTitle)}</h3>
    ${inner}
  </section>`;
}
