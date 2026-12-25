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
let ffmpegLoader = null;
let ffmpegCoreAssetUrls = null;

export class EngineLoadError extends Error {
  constructor(code, message, options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'EngineLoadError';
    this.code = code;
  }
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
 * Lazily loads and initializes the WebAssembly analysis engine.
 * Applies a bounded timeout with one automatic retry before surfacing an error,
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

    wasmReadyPromise = (async () => {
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
    })().catch((error) => {
      wasmReadyPromise = null;
      throw error;
    });
  }
  return wasmReadyPromise;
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
    hasFfmpegLoader: ffmpegLoader !== null,
    hasFfmpegAssetUrls: ffmpegCoreAssetUrls !== null,
  };
}
