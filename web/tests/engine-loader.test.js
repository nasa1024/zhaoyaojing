import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ensureWasm,
  terminateWasmWorker,
  getEngineLoaderState,
  EngineLoadError,
} from '../src/scripts/engine-loader.js';

function createFakeWorkerClass(handler) {
  const instances = [];
  class FakeWorker {
    constructor(url, options) {
      this.url = url;
      this.options = options;
      this.terminated = false;
      this.listeners = new Map();
      this.messages = [];
      instances.push(this);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    postMessage(data, transferables) {
      this.messages.push({ data, transferables });
      handler(this, data, transferables);
    }
    emit(type, event) {
      for (const fn of this.listeners.get(type) || []) {
        fn(event);
      }
    }
    terminate() {
      this.terminated = true;
    }
  }
  FakeWorker.instances = instances;
  return FakeWorker;
}

test('ensureWasm spawns a module worker, transfers standalone Uint8Array buffers, and terminateWasmWorker rejects in-flight RPCs with AbortError', async () => {
  const originalWorker = globalThis.Worker;
  const FakeWorker = createFakeWorkerClass((worker, data) => {
    if (data.type === 'init') {
      queueMicrotask(() => {
        worker.emit('message', {
          data: {
            id: data.id,
            ok: true,
            result: {
              availableMethods: ['analyzeMedia', 'inspectExifXmp', 'verifyC2pa'],
              attemptsUsed: 1,
            },
          },
        });
      });
    }
    // Deliberately leave 'call' requests pending so terminateWasmWorker() can abort them.
  });

  globalThis.Worker = FakeWorker;
  try {
    terminateWasmWorker();
    assert.equal(getEngineLoaderState().hasWasmWorker, false);

    const api = await ensureWasm({ moduleUrl: '/pkg/aicheck.js' });
    assert.equal(FakeWorker.instances.length, 1);
    assert.equal(FakeWorker.instances[0].options?.type, 'module');
    assert.equal(typeof api.analyzeMedia, 'function');
    assert.equal(typeof api.inspectAllImageMetadata, 'function');
    assert.equal(api.analyzeVideoFrameRgba, undefined);
    assert.equal(getEngineLoaderState().hasWasmWorker, true);
    assert.equal(getEngineLoaderState().hasWasmPromise, true);

    const bytes = new Uint8Array([1, 2, 3, 4]);
    const inFlight = api.analyzeMedia(bytes, 'test.png');
    assert.equal(getEngineLoaderState().wasmInFlightCount, 1);

    // Verify the standalone Uint8Array buffer was passed in the transfer list.
    const callMsg = FakeWorker.instances[0].messages.find((m) => m.data.type === 'call');
    assert.equal(callMsg.transferables.length, 1);
    assert.equal(callMsg.transferables[0], bytes.buffer);

    terminateWasmWorker();
    assert.equal(FakeWorker.instances[0].terminated, true);
    assert.equal(getEngineLoaderState().hasWasmWorker, false);
    assert.equal(getEngineLoaderState().hasWasmPromise, false);
    assert.equal(getEngineLoaderState().wasmInFlightCount, 0);

    await assert.rejects(inFlight, (err) => err?.name === 'AbortError');
  } finally {
    terminateWasmWorker();
    globalThis.Worker = originalWorker;
  }
});

test('ensureWasm surfaces EngineLoadError from worker init failure and clears cached state for retry', async () => {
  const originalWorker = globalThis.Worker;
  const FakeWorker = createFakeWorkerClass((worker, data) => {
    if (data.type === 'init') {
      queueMicrotask(() => {
        worker.emit('message', {
          data: {
            id: data.id,
            ok: false,
            error: {
              name: 'EngineLoadError',
              code: 'wasm_timeout',
              message: 'Timed out while loading the local analysis engine.',
              attemptsUsed: 2,
            },
          },
        });
      });
    }
  });

  globalThis.Worker = FakeWorker;
  try {
    terminateWasmWorker();
    await assert.rejects(
      ensureWasm({ moduleUrl: '/pkg/aicheck.js', timeoutMs: 10, maxRetries: 1 }),
      (err) => err instanceof EngineLoadError && err.code === 'wasm_timeout',
    );
    assert.equal(FakeWorker.instances[0].terminated, true);
    assert.equal(getEngineLoaderState().hasWasmWorker, false);
    assert.equal(getEngineLoaderState().hasWasmPromise, false);
  } finally {
    terminateWasmWorker();
    globalThis.Worker = originalWorker;
  }
});
