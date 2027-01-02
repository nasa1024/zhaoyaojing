import { EngineLoadError, loadWasmWithRetries } from './wasm-runtime.js';
import { aggregateImageMetadata } from './image-metadata.js';

const KNOWN_WASM_METHODS = [
  'analyzeImage',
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

async function initWasm(config = {}) {
  const { pkg, attemptsUsed } = await loadWasmWithRetries(config);
  wasmPkg = pkg;
  const availableMethods = KNOWN_WASM_METHODS.filter((name) => typeof pkg[name] === 'function');
  return { availableMethods, attemptsUsed };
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
        throw new EngineLoadError(
          'wasm_not_initialized',
          'WASM engine is not initialized in worker.',
        );
      }

      if (method === 'inspectAllImageMetadata') {
        const [bytes, mime] = args || [];
        const result = await aggregateImageMetadata(wasmPkg, bytes, mime);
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
