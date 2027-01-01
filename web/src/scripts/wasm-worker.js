const KNOWN_WASM_METHODS = [
  'analyzeImage',
  'analyzeImageRgba',
  'analyzeMedia',
  'analyzeVideoFrameRgba',
  'verifyC2pa',
  'inspectExifXmp',
  'inspectPngMetadata',
  'inspectMp4Metadata',
  'supportedImageCapabilities',
  'supportedMediaCapabilities',
];

let wasmPkg = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createLoadError(code, message, cause) {
  const err = new Error(message, cause ? { cause } : undefined);
  err.name = 'EngineLoadError';
  err.code = code;
  return err;
}

function withTimeout(promise, timeoutMs, code, message) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return promise;
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(createLoadError(code, message));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

function resolveSameOriginUrl(moduleUrl) {
  try {
    return new URL(moduleUrl, self.location.origin).href;
  } catch {
    return moduleUrl;
  }
}

function buildWasmModuleUrl(moduleUrl, attemptIndex) {
  const resolved = resolveSameOriginUrl(moduleUrl);
  if (attemptIndex <= 0) return resolved;
  const hashIndex = resolved.indexOf('#');
  const base = hashIndex >= 0 ? resolved.slice(0, hashIndex) : resolved;
  const hash = hashIndex >= 0 ? resolved.slice(hashIndex) : '';
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}retry=${attemptIndex}${hash}`;
}

async function loadWasmOnce(moduleUrl, timeoutMs, attemptIndex = 0) {
  const requestUrl = buildWasmModuleUrl(moduleUrl, attemptIndex);
  const attempt = (async () => {
    const pkg = await import(/* @vite-ignore */ requestUrl);
    if (typeof pkg.default === 'function') {
      await pkg.default();
    }
    pkg.initPanicHook?.();
    return pkg;
  })();
  return withTimeout(
    attempt,
    timeoutMs,
    'wasm_timeout',
    'Timed out while loading the local analysis engine.',
  );
}

async function initWasm({ moduleUrl, timeoutMs, retryDelayMs, maxRetries, initialAttempt = 0 }) {
  let lastError = null;
  let attemptsUsed = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const attemptIndex = initialAttempt + attemptsUsed;
    attemptsUsed += 1;
    try {
      const pkg = await loadWasmOnce(moduleUrl, timeoutMs, attemptIndex);
      wasmPkg = pkg;
      const availableMethods = KNOWN_WASM_METHODS.filter((name) => typeof pkg[name] === 'function');
      return { availableMethods, attemptsUsed };
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && retryDelayMs > 0) {
        await sleep(retryDelayMs);
      }
    }
  }

  const finalError =
    lastError?.name === 'EngineLoadError'
      ? lastError
      : createLoadError('wasm_load_failed', 'Failed to load the local analysis engine.', lastError);
  finalError.attemptsUsed = attemptsUsed;
  throw finalError;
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

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

async function inspectAllImageMetadataInWorker(bytes, mime) {
  const [exifRes, c2paRes, pngRes] = await Promise.all([
    Promise.resolve()
      .then(() => wasmPkg.inspectExifXmp(bytes))
      .catch((err) => ({ warnings: [String(err?.message || err)] })),
    Promise.resolve()
      .then(() => wasmPkg.verifyC2pa(bytes, mime))
      .catch((err) => ({
        state: 'invalid',
        validation_status: [{ code: 'c2pa_error', explanation: String(err?.message || err) }],
      })),
    isPngBytes(bytes)
      ? Promise.resolve()
          .then(() => wasmPkg.inspectPngMetadata(bytes))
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

function serializeError(error) {
  return {
    name: error?.name || 'Error',
    code: error?.code || null,
    message: error?.message || String(error || 'Unknown worker error'),
    attemptsUsed: error?.attemptsUsed ?? 0,
  };
}

self.addEventListener('message', async (event) => {
  const { id, type, method, args, config } = event.data || {};
  if (id === undefined) return;

  try {
    if (type === 'init') {
      const result = await initWasm(config || {});
      self.postMessage({ id, ok: true, result });
      return;
    }

    if (type === 'call') {
      if (!wasmPkg) {
        throw createLoadError('wasm_not_initialized', 'WASM engine is not initialized in worker.');
      }

      if (method === 'inspectAllImageMetadata') {
        const [bytes, mime] = args || [];
        const result = await inspectAllImageMetadataInWorker(bytes, mime);
        self.postMessage({ id, ok: true, result });
        return;
      }

      const fn = wasmPkg[method];
      if (typeof fn !== 'function') {
        throw new TypeError(`WASM method "${method}" is not available.`);
      }
      const result = await fn(...(args || []));
      self.postMessage({ id, ok: true, result });
      return;
    }

    throw new Error(`Unsupported worker message type: ${type}`);
  } catch (error) {
    self.postMessage({ id, ok: false, error: serializeError(error) });
  }
});
