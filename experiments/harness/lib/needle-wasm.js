// Browser transport for the pinned Cactus 4.1.4 WASM engine (upstream
// releases/4.1.4/wasm/{cactus.js,cactus.wasm}) running genuine Needle 3
// inference on needle3.cact. The engine runs inside a dedicated Web Worker so
// the UI thread stays responsive; the same ABI as CactusNeedleSharp's native
// binding is used (cactus_load/cactus_init/cactus_complete/cactus_reset/
// cactus_last_error/cactus_set_threads). Artifacts are SHA-256 verified
// against the CactusNeedleSharp 0.3.0 pins before use.

import { PINS, fetchVerifiedArtifact } from './pins.js';

const WORKER_SOURCE = `
// Injected at worker startup. The emscripten glue is loaded from a blob
// because a worker has no document.currentScript to locate cactus.wasm.
let M = null;
let glueUrl = null;

async function boot(glueText, wasmBinary) {
  // cactus.js is a classic (non-module) script: in a classic worker, importScripts
  // binds the top-level "var createCactus" as a global. Dynamic import() would not.
  glueUrl = URL.createObjectURL(new Blob([glueText], { type: 'text/javascript' }));
  importScripts(glueUrl);
  if (typeof createCactus !== 'function') throw new Error('glue did not define createCactus');
  M = await createCactus({ wasmBinary });
  return {
    exports: ['cactus_load','cactus_init','cactus_complete','cactus_reset','cactus_last_error','cactus_set_threads','cactus_models']
      .filter((n) => typeof M['_' + n] === 'function'),
  };
}

function cstring(s) {
  const bytes = new TextEncoder().encode(s + '\0');
  const ptr = M._malloc(bytes.length);
  M.HEAPU8.set(bytes, ptr);
  return { ptr, len: bytes.length };
}

function loadModel(bytes) {
  const ptr = M._malloc(bytes.length);
  M.HEAPU8.set(bytes, ptr);
  try {
    // unsigned long long length must be a BigInt under WASM_BIGINT
    const rc = M._cactus_load(ptr, BigInt(bytes.length));
    return { rc, error: rc < 0 ? readCString(M._cactus_last_error()) : null };
  } finally {
    M._free(ptr);
  }
}

function readCString(ptr) {
  if (!ptr) return null;
  const heap = M.HEAPU8;
  let end = ptr;
  while (heap[end] !== 0) end++;
  return new TextDecoder().decode(heap.subarray(ptr, end));
}

function init(systemFacts, toolsJson) {
  const a = systemFacts ? cstring(systemFacts) : { ptr: 0 };
  const b = cstring(toolsJson);
  const c = { ptr: 0 };
  try {
    const rc = M._cactus_init(a.ptr, b.ptr, c.ptr);
    return { rc, error: rc < 0 ? readCString(M._cactus_last_error()) : null };
  } finally {
    if (a.ptr) M._free(a.ptr);
    M._free(b.ptr);
  }
}

function complete(input, maxNewTokens = 256, outCapacity = 65536) {
  const inPtr = cstring(input);
  const outPtr = M._malloc(outCapacity);
  try {
    const rc = M._cactus_complete(inPtr.ptr, 0, 0, maxNewTokens, outPtr, outCapacity);
    const heap = M.HEAPU8;
    let end = outPtr;
    while (end < outPtr + outCapacity && heap[end] !== 0) end++;
    const text = new TextDecoder().decode(heap.subarray(outPtr, end));
    return { rc, text, error: rc < 0 ? (text || readCString(M._cactus_last_error())) : null };
  } finally {
    M._free(inPtr.ptr);
    M._free(outPtr);
  }
}

function reset() { M._cactus_reset(); }
function setThreads(n) { M._cactus_set_threads(n); }
function models() { return M._cactus_models(); }
function lastError() { return readCString(M._cactus_last_error()); }

self.onmessage = async (ev) => {
  const { id, op, args } = ev.data;
  try {
    let result;
    switch (op) {
      case 'boot': result = await boot(args.glueText, args.wasmBinary); break;
      case 'load': result = loadModel(args.bytes); break;
      case 'init': result = init(args.systemFacts ?? null, args.toolsJson); break;
      case 'complete': result = complete(args.input, args.maxNewTokens, args.outCapacity); break;
      case 'reset': reset(); result = { ok: true }; break;
      case 'setThreads': setThreads(args.n); result = { ok: true }; break;
      case 'models': result = { models: models() }; break;
      case 'lastError': result = { error: lastError() }; break;
      default: throw new Error('unknown op ' + op);
    }
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.stack || err) });
  }
};
`;

export class NeedleWasmEngine {
  constructor() {
    this.worker = null;
    this.nextId = 0;
    this.pending = new Map();
    this.provenance = null;
  }

  async _call(op, args = {}) {
    const id = ++this.nextId;
    const promise = new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
    this.worker.postMessage({ id, op, args });
    return promise;
  }

  // Downloads + verifies engine and model, boots the worker, loads the model.
  async initialize({ allowRemote = true, cacheName = null, onProgress } = {}) {
    const t0 = performance.now();
    const engineJs = await fetchVerifiedArtifact(PINS.engine.wasm.js, { allowRemote, cacheName });
    const engineWasm = await fetchVerifiedArtifact(PINS.engine.wasm.wasm, { allowRemote, cacheName });
    if (onProgress) onProgress('engine-verified', { js: engineJs, wasm: engineWasm });
    const model = await fetchVerifiedArtifact(PINS.model, { allowRemote, cacheName });
    if (onProgress) onProgress('model-verified', { model });

    this.provenance = {
      engine: {
        name: PINS.engine.name, version: PINS.engine.version,
        repository: PINS.engine.repository, revision: PINS.engine.revision,
        license: PINS.engine.license,
        js: { source: engineJs.source, size: engineJs.size, sha256: engineJs.sha256 },
        wasm: { source: engineWasm.source, size: engineWasm.size, sha256: engineWasm.sha256 },
      },
      model: {
        name: PINS.model.name, repository: PINS.model.repository, revision: PINS.model.revision,
        license: PINS.model.license,
        source: model.source, size: model.size, sha256: model.sha256,
      },
      verifiedAgainst: 'CactusNeedleSharp 0.3.0 pins (a6be373), sha256 size+digest match',
    };

    const glueText = new TextDecoder().decode(engineJs.bytes);
    this.worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' })));
    this.worker.onmessage = (ev) => {
      const { id, ok, result, error } = ev.data;
      const entry = this.pending.get(id);
      if (!entry) return;
      this.pending.delete(id);
      if (ok) entry.resolve(result);
      else entry.reject(new Error(error));
    };
    const boot = await this._call('boot', {
      glueText,
      wasmBinary: engineWasm.bytes.buffer,
    });
    const bootMs = Math.round((performance.now() - t0) * 100) / 100;

    const tLoad = performance.now();
    // structured clone of a 35 MB buffer into the worker
    const load = await this._call('load', { bytes: model.bytes });
    const loadMs = Math.round((performance.now() - tLoad) * 100) / 100;
    if (load.rc < 0) throw new Error(`cactus_load failed rc=${load.rc}: ${load.error}`);
    return { bootMs, loadMs, boot, load };
  }

  async initSession(systemFacts, tools) {
    const toolsJson = JSON.stringify(tools);
    const t = performance.now();
    const r = await this._call('init', { systemFacts, toolsJson });
    const ms = Math.round((performance.now() - t) * 100) / 100;
    if (r.rc < 0) return { ok: false, rc: r.rc, error: r.error, ms };
    return { ok: true, rc: r.rc, ms, toolsJson };
  }

  async complete(input, { maxNewTokens = 256, outCapacity = 65536 } = {}) {
    const t = performance.now();
    const r = await this._call('complete', { input, maxNewTokens, outCapacity });
    const ms = Math.round((performance.now() - t) * 100) / 100;
    if (r.rc < 0) return { ok: false, rc: r.rc, error: r.error, raw: r.text ?? null, ms };
    let envelope = null;
    let parseError = null;
    try {
      envelope = JSON.parse(r.text);
    } catch (err) {
      parseError = String(err);
    }
    return { ok: true, rc: r.rc, raw: r.text, envelope, parseError, ms };
  }

  async reset() { return this._call('reset'); }
  async setThreads(n) { return this._call('setThreads', { n }); }
  async models() { return this._call('models'); }
  async lastError() { return this._call('lastError'); }

  terminate() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
  }
}
