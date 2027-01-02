import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import {
  ensureWasm,
  terminateWasmWorker,
  getEngineLoaderState,
  EngineLoadError,
} from '../src/scripts/engine-loader.js';
import {
  EngineLoadError as RuntimeEngineLoadError,
  buildWasmModuleUrl,
  loadWasmWithRetries,
  resolveWasmModuleUrl,
} from '../src/scripts/wasm-runtime.js';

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

test('engine-loader re-exports EngineLoadError from wasm-runtime and URL helpers work without DOM globals', () => {
  assert.equal(EngineLoadError, RuntimeEngineLoadError);
  assert.equal(resolveWasmModuleUrl('/pkg/aicheck.js'), '/pkg/aicheck.js');
  assert.equal(buildWasmModuleUrl('/pkg/aicheck.js', 0), '/pkg/aicheck.js');
  assert.equal(buildWasmModuleUrl('/pkg/aicheck.js', 2), '/pkg/aicheck.js?retry=2');
  assert.equal(
    buildWasmModuleUrl('/pkg/aicheck.js?v=1#frag', 3),
    '/pkg/aicheck.js?v=1&retry=3#frag',
  );
});

test('loadWasmWithRetries exhausts retries and attaches attemptsUsed to EngineLoadError', async () => {
  const missingUrl = pathToFileURL(
    path.join(os.tmpdir(), `missing-wasm-${Date.now()}-${Math.random().toString(16).slice(2)}.mjs`),
  ).href;

  await assert.rejects(
    loadWasmWithRetries({
      moduleUrl: missingUrl,
      timeoutMs: 500,
      retryDelayMs: 1,
      maxRetries: 2,
      initialAttempt: 0,
    }),
    (err) =>
      err instanceof EngineLoadError &&
      err.code === 'wasm_load_failed' &&
      err.attemptsUsed === 3 &&
      Boolean(err.cause),
  );
});

test('loadWasmWithRetries surfaces wasm_timeout EngineLoadError with attemptsUsed', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wasm-runtime-timeout-'));
  const modPath = path.join(tmpDir, 'hang.mjs');
  await fs.writeFile(
    modPath,
    'export default function init() { return new Promise(() => {}); }\n',
    'utf8',
  );

  try {
    await assert.rejects(
      loadWasmWithRetries({
        moduleUrl: pathToFileURL(modPath).href,
        timeoutMs: 25,
        retryDelayMs: 5,
        maxRetries: 1,
      }),
      (err) =>
        err instanceof EngineLoadError && err.code === 'wasm_timeout' && err.attemptsUsed === 2,
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('loadWasmWithRetries recovers on retry and increments attempt index from initialAttempt', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wasm-runtime-retry-'));
  const modPath = path.join(tmpDir, 'flaky.mjs');
  await fs.writeFile(
    modPath,
    `
      export let panicHookCalls = 0;
      const retry = Number(new URL(import.meta.url).searchParams.get('retry') || '0');
      export default async function init() {
        if (retry < 2) {
          throw new Error('transient failure on retry=' + retry);
        }
      }
      export function initPanicHook() {
        panicHookCalls += 1;
      }
      export function analyzeMedia() {
        return { ok: true, retry };
      }
    `,
    'utf8',
  );

  try {
    const { pkg, attemptsUsed } = await loadWasmWithRetries({
      moduleUrl: pathToFileURL(modPath).href,
      timeoutMs: 500,
      retryDelayMs: 1,
      maxRetries: 2,
      initialAttempt: 1,
    });
    assert.equal(attemptsUsed, 2);
    assert.equal(pkg.panicHookCalls, 1);
    assert.deepEqual(pkg.analyzeMedia(), { ok: true, retry: 2 });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
