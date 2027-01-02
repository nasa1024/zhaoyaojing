const DEFAULT_WASM_MODULE_URL = '/pkg/aicheck.js';
const DEFAULT_WASM_TIMEOUT_MS = 30_000;
const DEFAULT_WASM_RETRY_DELAY_MS = 250;
const DEFAULT_WASM_MAX_RETRIES = 1;

export const FFMPEG_CORE_MIRRORS = [
  'https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd',
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd',
];

const DEFAULT_FFMPEG_FETCH_TIMEOUT_MS = 20_000;

let wasmReadyPromise = null;
let wasmLoadAttempt = 0;
let activeWasmWorker = null;
let wasmRpcSeq = 0;
let ffmpegLoader = null;
let ffmpegCoreAssetUrls = null;

export class EngineLoadError extends Error {
  constructor(code, message, options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'EngineLoadError';
    this.code = code;
  }
}

function createAbortError(message = 'Analysis cancelled') {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

function readRuntimeConfig() {
  if (typeof window !== 'undefined' && window.__AICHECK_LOADER_CONFIG__) {
    return window.__AICHECK_LOADER_CONFIG__;
  }
  return {};
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, timeoutMs, code, message) {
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

function buildWasmModuleUrl(moduleUrl, attemptIndex) {
  if (attemptIndex <= 0) return moduleUrl;
  const hashIndex = moduleUrl.indexOf('#');
  const base = hashIndex >= 0 ? moduleUrl.slice(0, hashIndex) : moduleUrl;
  const hash = hashIndex >= 0 ? moduleUrl.slice(hashIndex) : '';
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}retry=${attemptIndex}${hash}`;
}

function resolveWasmModuleUrl(moduleUrl) {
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

function reconstructWorkerError(serialized) {
  if (serialized?.name === 'EngineLoadError') {
    return new EngineLoadError(
      serialized.code || 'wasm_load_failed',
      serialized.message || 'Failed to load the local analysis engine.',
    );
  }
  if (serialized?.name === 'AbortError') {
    return createAbortError(serialized.message || 'Analysis cancelled');
  }
  const err = new Error(serialized?.message || 'WASM worker execution failed.');
  if (serialized?.name) err.name = serialized.name;
  if (serialized?.code) err.code = serialized.code;
  return err;
}

function collectTransferables(args) {
  const seen = new Set();
  for (const arg of args) {
    if (
      arg instanceof Uint8Array &&
      arg.buffer instanceof ArrayBuffer &&
      arg.byteOffset === 0 &&
      arg.byteLength === arg.buffer.byteLength
    ) {
      seen.add(arg.buffer);
    }
  }
  return Array.from(seen);
}

function teardownWorkerSession(session, rejectError) {
  if (!session) return;
  if (activeWasmWorker === session) {
    activeWasmWorker = null;
  }
  session.terminated = true;
  try {
    session.worker.terminate();
  } catch {
    // Ignore errors when terminating an already-stopped worker.
  }
  if (session.pending.size > 0) {
    const entries = Array.from(session.pending.values());
    session.pending.clear();
    for (const entry of entries) {
      entry.reject(rejectError);
    }
  }
}

function createWasmWorkerSession() {
  const worker = new Worker(new URL('./wasm-worker.js', import.meta.url), { type: 'module' });
  const session = {
    worker,
    pending: new Map(),
    terminated: false,
  };

  worker.addEventListener('message', (event) => {
    const { id, ok, result, error } = event.data || {};
    const entry = session.pending.get(id);
    if (!entry) return;
    session.pending.delete(id);
    if (ok) {
      entry.resolve(result);
    } else {
      const err = reconstructWorkerError(error);
      if (error?.attemptsUsed) {
        err.attemptsUsed = error.attemptsUsed;
      }
      entry.reject(err);
    }
  });

  const handleFatalWorkerError = (message) => {
    const err = new EngineLoadError('wasm_worker_error', message);
    if (activeWasmWorker === session) {
      wasmReadyPromise = null;
    }
    teardownWorkerSession(session, err);
  };

  worker.addEventListener('error', (event) => {
    handleFatalWorkerError(event?.message || 'WASM analysis worker encountered an error.');
  });

  worker.addEventListener('messageerror', () => {
    handleFatalWorkerError('WASM analysis worker received an unreadable message.');
  });

  return session;
}

function sendWorkerRpc(session, payload, transferables = []) {
  if (!session || session.terminated) {
    return Promise.reject(createAbortError('WASM worker was terminated.'));
  }
  const id = ++wasmRpcSeq;
  return new Promise((resolve, reject) => {
    session.pending.set(id, { resolve, reject });
    try {
      session.worker.postMessage({ ...payload, id }, transferables);
    } catch (error) {
      session.pending.delete(id);
      reject(error);
    }
  });
}

function createWorkerProxy(session, availableMethods) {
  const proxy = {};
  for (const method of availableMethods) {
    proxy[method] = (...args) => {
      const transferables = collectTransferables(args);
      return sendWorkerRpc(session, { type: 'call', method, args }, transferables);
    };
  }
  const hasInspectorMethod =
    availableMethods.includes('inspectExifXmp') ||
    availableMethods.includes('verifyC2pa') ||
    availableMethods.includes('inspectPngMetadata');
  if (hasInspectorMethod) {
    proxy.inspectAllImageMetadata = (bytes, mime) => {
      const args = [bytes, mime];
      const transferables = collectTransferables(args);
      return sendWorkerRpc(
        session,
        { type: 'call', method: 'inspectAllImageMetadata', args },
        transferables,
      );
    };
  }
  return proxy;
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

/**
 * Lazily loads and initializes the WebAssembly analysis engine inside a dedicated
 * module Web Worker (falling back to main-thread import only when Worker is unavailable).
 * Applies a bounded timeout with automatic retry before surfacing an error,
 * and clears the cached promise on any rejection so subsequent attempts recover cleanly.
 */
export function ensureWasm(options = {}) {
  if (!wasmReadyPromise) {
    const runtimeCfg = readRuntimeConfig();
    const moduleUrl = options.moduleUrl || runtimeCfg.wasmModuleUrl || DEFAULT_WASM_MODULE_URL;
    const timeoutMs = options.timeoutMs ?? runtimeCfg.wasmTimeoutMs ?? DEFAULT_WASM_TIMEOUT_MS;
    const retryDelayMs =
      options.retryDelayMs ?? runtimeCfg.wasmRetryDelayMs ?? DEFAULT_WASM_RETRY_DELAY_MS;
    const maxRetries = options.maxRetries ?? runtimeCfg.wasmMaxRetries ?? DEFAULT_WASM_MAX_RETRIES;

    const promise = (async () => {
      if (typeof Worker === 'undefined') {
        let lastError = null;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          const attemptIndex = wasmLoadAttempt++;
          try {
            return await loadWasmOnce(moduleUrl, timeoutMs, attemptIndex);
          } catch (error) {
            lastError = error;
            if (attempt < maxRetries && retryDelayMs > 0) {
              await sleep(retryDelayMs);
            }
          }
        }
        throw lastError instanceof EngineLoadError
          ? lastError
          : new EngineLoadError('wasm_load_failed', 'Failed to load the local analysis engine.', {
              cause: lastError,
            });
      }

      const session = createWasmWorkerSession();
      activeWasmWorker = session;
      const initialAttempt = wasmLoadAttempt;
      try {
        const initResult = await sendWorkerRpc(session, {
          type: 'init',
          config: {
            moduleUrl: resolveWasmModuleUrl(moduleUrl),
            timeoutMs,
            retryDelayMs,
            maxRetries,
            initialAttempt,
          },
        });
        wasmLoadAttempt += initResult.attemptsUsed || 1;
        return createWorkerProxy(session, initResult.availableMethods || []);
      } catch (error) {
        wasmLoadAttempt += error?.attemptsUsed || 1;
        teardownWorkerSession(session, error);
        if (error?.name === 'AbortError' || error instanceof EngineLoadError) {
          throw error;
        }
        throw new EngineLoadError('wasm_load_failed', 'Failed to load the local analysis engine.', {
          cause: error,
        });
      }
    })();

    const wrappedPromise = promise.catch((error) => {
      if (wasmReadyPromise === wrappedPromise) {
        wasmReadyPromise = null;
      }
      throw error;
    });
    wasmReadyPromise = wrappedPromise;
  }
  return wasmReadyPromise;
}

/**
 * Terminates the active WASM Web Worker, immediately rejects any in-flight RPC
 * promises with AbortError, and clears the cached promise so the next scan
 * initializes a fresh worker cleanly.
 */
export function terminateWasmWorker() {
  const session = activeWasmWorker;
  activeWasmWorker = null;
  wasmReadyPromise = null;
  teardownWorkerSession(session, createAbortError('WASM worker terminated'));
}

function revokeAssetUrls(urls) {
  if (!urls || typeof URL?.revokeObjectURL !== 'function') return;
  for (const url of Object.values(urls)) {
    if (typeof url === 'string' && url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revocation errors for already-revoked or invalid URLs.
      }
    }
  }
}

export async function toBlobUrl(url, mimeType, timeoutMs = DEFAULT_FFMPEG_FETCH_TIMEOUT_MS) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timerId = null;
  if (controller && Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timerId = setTimeout(() => controller.abort(), timeoutMs);
  }
  try {
    const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!response.ok) {
      throw new EngineLoadError(
        'ffmpeg_asset_http_error',
        `Failed to load FFmpeg asset: ${response.status}`,
      );
    }
    const buffer = await response.arrayBuffer();
    return URL.createObjectURL(new Blob([buffer], { type: mimeType }));
  } catch (error) {
    if (error instanceof EngineLoadError) throw error;
    const code =
      error?.name === 'AbortError' ? 'ffmpeg_asset_timeout' : 'ffmpeg_asset_fetch_failed';
    throw new EngineLoadError(code, 'Failed to fetch video decoder assets.', { cause: error });
  } finally {
    if (timerId !== null) clearTimeout(timerId);
  }
}

/**
 * Fetches @ffmpeg/core@0.12.10 assets from an ordered list of pinned CDN mirrors,
 * revoking any partially created blob URLs on failure and clearing the cached promise on rejection.
 */
export function getFfmpegCoreAssetUrls(options = {}) {
  if (!ffmpegCoreAssetUrls) {
    const runtimeCfg = readRuntimeConfig();
    const mirrors =
      Array.isArray(options.mirrors) && options.mirrors.length
        ? options.mirrors
        : Array.isArray(runtimeCfg.ffmpegMirrors) && runtimeCfg.ffmpegMirrors.length
          ? runtimeCfg.ffmpegMirrors
          : FFMPEG_CORE_MIRRORS;
    const timeoutMs =
      options.timeoutMs ?? runtimeCfg.ffmpegTimeoutMs ?? DEFAULT_FFMPEG_FETCH_TIMEOUT_MS;

    ffmpegCoreAssetUrls = (async () => {
      let lastError = null;
      for (const baseUrl of mirrors) {
        const coreAssetUrl = `${baseUrl}/ffmpeg-core.js`;
        const wasmAssetUrl = `${baseUrl}/ffmpeg-core.wasm`;
        const [coreResult, wasmResult] = await Promise.allSettled([
          toBlobUrl(coreAssetUrl, 'text/javascript', timeoutMs),
          toBlobUrl(wasmAssetUrl, 'application/wasm', timeoutMs),
        ]);

        if (coreResult.status === 'fulfilled' && wasmResult.status === 'fulfilled') {
          return { coreURL: coreResult.value, wasmURL: wasmResult.value };
        }

        revokeAssetUrls({
          coreURL: coreResult.status === 'fulfilled' ? coreResult.value : null,
          wasmURL: wasmResult.status === 'fulfilled' ? wasmResult.value : null,
        });
        lastError = coreResult.status === 'rejected' ? coreResult.reason : wasmResult.reason;
      }

      throw lastError instanceof EngineLoadError
        ? lastError
        : new EngineLoadError(
            'ffmpeg_load_failed',
            'Failed to load video decoder assets from all CDN mirrors.',
            { cause: lastError },
          );
    })().catch((error) => {
      ffmpegCoreAssetUrls = null;
      throw error;
    });
  }
  return ffmpegCoreAssetUrls;
}

/**
 * Lazily loads FFmpeg and its core assets with CDN mirror failover.
 * Clears both ffmpegLoader and ffmpegCoreAssetUrls and revokes blob URLs on any failure.
 */
export function getFfmpeg(options = {}) {
  if (!ffmpegLoader) {
    ffmpegLoader = (async () => {
      const runtimeCfg = readRuntimeConfig();
      if (typeof runtimeCfg.createFfmpeg === 'function') {
        return await runtimeCfg.createFfmpeg(options);
      }
      let assetUrls = null;
      try {
        const { FFmpeg } = await import('@ffmpeg/ffmpeg');
        const ffmpeg = new FFmpeg();
        assetUrls = await getFfmpegCoreAssetUrls(options);
        await ffmpeg.load(assetUrls);
        return ffmpeg;
      } catch (error) {
        revokeAssetUrls(assetUrls);
        ffmpegCoreAssetUrls = null;
        throw error instanceof EngineLoadError
          ? error
          : new EngineLoadError(
              'ffmpeg_init_failed',
              'Failed to initialize the local video decoder.',
              { cause: error },
            );
      }
    })().catch((error) => {
      ffmpegLoader = null;
      ffmpegCoreAssetUrls = null;
      throw error;
    });
  }
  return ffmpegLoader;
}

/**
 * Terminates an active or in-flight FFmpeg instance and clears ffmpegLoader
 * so the next video run initializes a clean FFmpeg worker.
 */
export function terminateFfmpeg(ffmpegInstance = null) {
  const pendingLoader = ffmpegLoader;
  ffmpegLoader = null;
  try {
    ffmpegInstance?.terminate?.();
  } catch {
    // Ignore errors when terminating an already-stopped worker.
  }
  if (pendingLoader) {
    pendingLoader
      .then((loaded) => {
        if (loaded && loaded !== ffmpegInstance) {
          try {
            loaded.terminate?.();
          } catch {
            // Ignore cleanup errors on late-resolving FFmpeg workers.
          }
        }
      })
      .catch(() => {});
  }
}

/**
 * Exposes read-only loader cache status for diagnostics and automated tests.
 */
export function getEngineLoaderState() {
  return {
    hasWasmPromise: wasmReadyPromise !== null,
    hasWasmWorker: activeWasmWorker !== null,
    wasmInFlightCount: activeWasmWorker ? activeWasmWorker.pending.size : 0,
    hasFfmpegLoader: ffmpegLoader !== null,
    hasFfmpegAssetUrls: ffmpegCoreAssetUrls !== null,
  };
}
