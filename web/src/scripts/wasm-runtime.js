export class EngineLoadError extends Error {
  constructor(code, message, options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'EngineLoadError';
    this.code = code;
  }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function withTimeout(promise, timeoutMs, code, message) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return promise;
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new EngineLoadError(code, message));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

export function resolveWasmModuleUrl(moduleUrl) {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : typeof self !== 'undefined' && self.location?.origin
        ? self.location.origin
        : null;
  if (!origin) return moduleUrl;
  try {
    return new URL(moduleUrl, origin).href;
  } catch {
    return moduleUrl;
  }
}

export function buildWasmModuleUrl(moduleUrl, attemptIndex = 0) {
  const resolved = resolveWasmModuleUrl(moduleUrl);
  if (attemptIndex <= 0) return resolved;
  const hashIndex = resolved.indexOf('#');
  const base = hashIndex >= 0 ? resolved.slice(0, hashIndex) : resolved;
  const hash = hashIndex >= 0 ? resolved.slice(hashIndex) : '';
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}retry=${attemptIndex}${hash}`;
}

export async function loadWasmOnce(moduleUrl, timeoutMs, attemptIndex = 0) {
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

export async function loadWasmWithRetries({
  moduleUrl,
  timeoutMs,
  retryDelayMs = 0,
  maxRetries = 0,
  initialAttempt = 0,
} = {}) {
  let lastError = null;
  let attemptsUsed = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const attemptIndex = initialAttempt + attemptsUsed;
    attemptsUsed += 1;
    try {
      const pkg = await loadWasmOnce(moduleUrl, timeoutMs, attemptIndex);
      return { pkg, attemptsUsed };
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && retryDelayMs > 0) {
        await sleep(retryDelayMs);
      }
    }
  }

  const finalError =
    lastError instanceof EngineLoadError
      ? lastError
      : new EngineLoadError('wasm_load_failed', 'Failed to load the local analysis engine.', {
          cause: lastError,
        });
  finalError.attemptsUsed = attemptsUsed;
  throw finalError;
}
