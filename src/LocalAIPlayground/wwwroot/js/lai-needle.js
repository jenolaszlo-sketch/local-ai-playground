// laiNeedle — JS interop surface for the pinned Cactus 4.1.4 WASM engine running
// genuine Needle 3 inference in a Web Worker. Same ABI exports as the native
// CactusNeedleSharp binding (cactus_load/init/complete/reset/last_error/set_threads).
// Artifacts are SHA-256-verified against the CactusNeedleSharp 0.3.0 pins before load,
// whether they arrive from the network or from Cache Storage (R-17: cache-primed).
window.laiNeedle = (() => {
  const PINS = {
    engineVersion: '4.1.4',
    engineRevision: 'f4ab2741203a282c6e7b89983de2b5e5b2e805a8',
    modelRevision: 'd6c7d6a2e9655505e0f8e23339356dd1705900eb',
    js: { size: 62247, sha256: '707341e44776ab0eb8dfc8f6a579ed5ac41e2ffc6419a18012f61619a6dfc70c' },
    wasm: { size: 1274011, sha256: 'fae56a5aae883224e8b196d2bc2fcd6ba1db5347ed2fcfd733f545775c7d3be0' },
    model: { size: 35335380, sha256: 'c9d915eca282ed42d1a09b143b592adb4cc6744ffe2d294adf5cfc5548170c38' },
  };
  const CACHE_NAME = 'lai-artifacts-v1';
  const HF = 'https://huggingface.co';
  const urls = {
    // Local paths resolve under the app's base href; the verification server mounts the
    // pinned artifacts at <base>/artifacts/. On a real static host (GitHub Pages) those
    // files are not shipped (model weights never enter the repo), so the SHA-256-pinned
    // Hugging Face URLs are the fallback there.
    js: { local: 'artifacts/wasm-4.1.4/cactus.js', remote: `${HF}/Cactus-Compute/cactus/resolve/${PINS.engineRevision}/releases/${PINS.engineVersion}/wasm/cactus.js` },
    wasm: { local: 'artifacts/wasm-4.1.4/cactus.wasm', remote: `${HF}/Cactus-Compute/cactus/resolve/${PINS.engineRevision}/releases/${PINS.engineVersion}/wasm/cactus.wasm` },
    model: { local: 'artifacts/model/needle3.cact', remote: `${HF}/Cactus-Compute/needle3/resolve/${PINS.modelRevision}/needle3.cact` },
  };

  async function sha256Hex(buffer) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function absolute(url) { return new URL(url, document.baseURI).href; }

  async function openCache() {
    try { return await caches.open(CACHE_NAME); } catch { return null; }
  }

  async function verify(bytes, pin, url, errors) {
    const sha256 = await sha256Hex(bytes);
    if (bytes.length !== pin.size || sha256 !== pin.sha256) {
      errors.push(`${url}: size=${bytes.length}/${pin.size} sha256 mismatch`);
      return null;
    }
    return { bytes, sha256, size: bytes.length };
  }

  async function readCached(cache, url, pin, phase, progressRef) {
    if (!cache) return null;
    try {
      const hit = await cache.match(url);
      if (!hit) return null;
      const bytes = new Uint8Array(await hit.arrayBuffer());
      const errors = [];
      const checked = await verify(bytes, pin, url, errors);
      if (!checked) { await cache.delete(url); return null; }
      if (progressRef) {
        await progressRef.invokeMethodAsync('OnProgress', phase, pin.size, pin.size);
      }
      return { ...checked, source: `cache:${url}`, cached: true };
    } catch { return null; }
  }

  async function download(url, phase, progressRef) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const declared = Number(res.headers.get('content-length')) || 0;
    if (!res.body || typeof res.body.getReader !== 'function') {
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (progressRef) await progressRef.invokeMethodAsync('OnProgress', phase, bytes.length, declared || bytes.length);
      return bytes;
    }
    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;
    let lastReport = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      const now = performance.now();
      if (progressRef && (now - lastReport > 200 || (declared && loaded >= declared))) {
        lastReport = now;
        await progressRef.invokeMethodAsync('OnProgress', phase, loaded, declared);
      }
    }
    const bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    if (progressRef) await progressRef.invokeMethodAsync('OnProgress', phase, loaded, declared || loaded);
    return bytes;
  }

  async function fetchVerified(spec, pin, allowRemote, phase, progressRef) {
    const cache = await openCache();
    const errors = [];
    const candidates = [absolute(spec.local), ...(allowRemote ? [absolute(spec.remote)] : [])];
    for (const url of candidates) {
      const cached = await readCached(cache, url, pin, phase, progressRef);
      if (cached) return cached;
      try {
        const bytes = await download(url, phase, progressRef);
        const checked = await verify(bytes, pin, url, errors);
        if (!checked) continue;
        if (cache) {
          try {
            await cache.put(url, new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } }));
          } catch { /* cache is best-effort */ }
        }
        return { ...checked, source: url, cached: false };
      } catch (e) { errors.push(`${url}: ${e.message}`); }
    }
    throw new Error(`artifact verification failed: ${errors.join('; ')}`);
  }

  const WORKER_SOURCE = [
    'let M = null;',
    'function cstring(s) { const b = new TextEncoder().encode(s + "\\0"); const p = M._malloc(b.length); M.HEAPU8.set(b, p); return p; }',
    'function readCString(p) { if (!p) return null; const h = M.HEAPU8; let e = p; while (h[e] !== 0) e++; return new TextDecoder().decode(h.subarray(p, e)); }',
    'self.onmessage = async (ev) => {',
    '  const { id, op, args } = ev.data;',
    '  try {',
    '    let result;',
    '    if (op === "boot") {',
    '      const glueUrl = URL.createObjectURL(new Blob([args.glueText], { type: "text/javascript" }));',
    '      importScripts(glueUrl);',
    '      M = await createCactus({ wasmBinary: args.wasmBinary });',
    '      result = { exports: Object.keys(M).filter((k) => k.indexOf("_cactus") === 0) };',
    '    } else if (op === "load") {',
    '      const p = M._malloc(args.bytes.length); M.HEAPU8.set(args.bytes, p);',
    '      try { const rc = M._cactus_load(p, BigInt(args.bytes.length)); result = { rc, error: rc < 0 ? readCString(M._cactus_last_error()) : null }; }',
    '      finally { M._free(p); }',
    '    } else if (op === "init") {',
    '      const a = args.systemFacts ? cstring(args.systemFacts) : 0;',
    '      const b = cstring(args.toolsJson);',
    '      try { const rc = M._cactus_init(a, b, 0); result = { rc, error: rc < 0 ? readCString(M._cactus_last_error()) : null }; }',
    '      finally { if (a) M._free(a); M._free(b); }',
    '    } else if (op === "complete") {',
    '      const ip = cstring(args.input); const op2 = M._malloc(args.outCapacity);',
    '      try {',
    '        const rc = M._cactus_complete(ip, 0, 0, args.maxNewTokens, op2, args.outCapacity);',
    '        const h = M.HEAPU8; let e = op2; while (e < op2 + args.outCapacity && h[e] !== 0) e++;',
    '        const text = new TextDecoder().decode(h.subarray(op2, e));',
    '        result = { rc, text, error: rc < 0 ? (text || readCString(M._cactus_last_error())) : null };',
    '      } finally { M._free(ip); M._free(op2); }',
    '    } else if (op === "reset") { M._cactus_reset(); result = { ok: true }; }',
    '    else if (op === "lastError") { result = { error: readCString(M._cactus_last_error()) }; }',
    '    else throw new Error("unknown op " + op);',
    '    self.postMessage({ id, ok: true, result });',
    '  } catch (err) { self.postMessage({ id, ok: false, error: String((err && err.stack) || err) }); }',
    '};',
  ].join('\n');

  let worker = null;
  let nextId = 0;
  const pending = new Map();
  const sessions = new Map();
  let nextHandle = 1;
  let initialized = false;
  let lastInit = null;

  function call(op, args) {
    // REFINE-01 (R-16): after terminate() the worker is gone; fail with a clear
    // message instead of a TypeError so the adapter can surface recovery.
    if (!worker) return Promise.reject(new Error('needle engine is terminated (worker gone); re-initialize before calling'));
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, op, args });
    });
  }

  async function initialize(opts, progressRef) {
    if (initialized) {
      return { ok: true, bootMs: 0, loadMs: 0, cached: true, provenanceJson: lastInit ? JSON.stringify(lastInit) : JSON.stringify({ cached: true }), error: null };
    }
    const allowRemote = !opts || opts.allowRemote !== false;
    const t0 = performance.now();
    try {
      const js = await fetchVerified(urls.js, PINS.js, allowRemote, 'engine-js', progressRef);
      const wasm = await fetchVerified(urls.wasm, PINS.wasm, allowRemote, 'engine-wasm', progressRef);
      const model = await fetchVerified(urls.model, PINS.model, allowRemote, 'model', progressRef);
      const cacheMs = Math.round((performance.now() - t0) * 100) / 100;
      worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' })));
      worker.onerror = (ev) => {
        // A crashed worker (for example an out-of-memory abort) would otherwise leave
        // every pending call unresolved forever. Fail them with a clear message.
        const message = `needle worker error: ${ev.message || 'unknown'}`;
        initialized = false;
        for (const pendingCall of pending.values()) pendingCall.reject(new Error(message));
        pending.clear();
      };
      worker.onmessageerror = () => {
        initialized = false;
        for (const pendingCall of pending.values()) pendingCall.reject(new Error('needle worker message error'));
        pending.clear();
      };
      worker.onmessage = (ev) => {
        const { id, ok, result, error } = ev.data;
        const p = pending.get(id);
        if (!p) return;
        pending.delete(id);
        if (ok) p.resolve(result); else p.reject(new Error(error));
      };
      await call('boot', { glueText: new TextDecoder().decode(js.bytes), wasmBinary: wasm.bytes.buffer });
      const t1 = performance.now();
      const load = await call('load', { bytes: model.bytes });
      const loadMs = Math.round((performance.now() - t1) * 100) / 100;
      if (load.rc < 0) throw new Error(`cactus_load rc=${load.rc}: ${load.error}`);
      initialized = true;
      lastInit = {
        engine: { name: 'Cactus', version: PINS.engineVersion, repository: 'Cactus-Compute/cactus', revision: PINS.engineRevision, license: 'Apache-2.0', js: { source: js.source, size: js.size, sha256: js.sha256, cached: js.cached }, wasm: { source: wasm.source, size: wasm.size, sha256: wasm.sha256, cached: wasm.cached } },
        model: { name: 'needle3.cact', repository: 'Cactus-Compute/needle3', revision: PINS.modelRevision, license: 'Apache-2.0', source: model.source, size: model.size, sha256: model.sha256, cached: model.cached },
        verifiedAgainst: 'CactusNeedleSharp 0.3.0 pins (commit a6be373): size + SHA-256 match',
        cache: { name: CACHE_NAME, allCached: js.cached && wasm.cached && model.cached },
      };
      return { ok: true, bootMs: cacheMs, loadMs, cached: js.cached && wasm.cached && model.cached, provenanceJson: JSON.stringify(lastInit), error: null };
    } catch (e) {
      return { ok: false, bootMs: 0, loadMs: 0, cached: null, provenanceJson: null, error: String((e && e.message) || e) };
    }
  }

  async function createSession(systemFacts, toolsJson) {
    if (!initialized) throw new Error('engine not initialized');
    await call('reset', {});
    const t0 = performance.now();
    const r = await call('init', { systemFacts: systemFacts ?? null, toolsJson });
    const ms = Math.round((performance.now() - t0) * 100) / 100;
    if (r.rc < 0) return { ok: false, handle: 0, ms, error: `cactus_init rc=${r.rc}: ${r.error}` };
    const handle = nextHandle++;
    sessions.set(handle, { createdMs: ms });
    return { ok: true, handle, ms, error: null };
  }

  // REFINE-01 (R-06/R-06b): rc = tokens generated (rc < 0 = engine error). The
  // truncated flag is set when rc hits the budget exactly or the envelope
  // reports error_code "truncated" (prompt- or output-side truncation).
  async function complete(handle, input, maxNewTokens, outCapacity) {
    if (!sessions.has(handle)) return { ok: false, rc: -1, raw: null, ms: 0, error: 'unknown session handle', truncated: false, maxNewTokens: maxNewTokens || 1024 };
    const budget = maxNewTokens || 1024;
    const t0 = performance.now();
    const r = await call('complete', { input, maxNewTokens: budget, outCapacity: outCapacity || 65536 });
    const ms = Math.round((performance.now() - t0) * 100) / 100;
    let envelopeError = null;
    if (r.rc >= 0 && r.text) { try { envelopeError = JSON.parse(r.text).error_code ?? null; } catch { /* non-JSON */ } }
    const truncated = r.rc >= 0 && (r.rc >= budget || envelopeError === 'truncated');
    if (r.rc < 0) return { ok: false, rc: r.rc, raw: r.text || null, ms, error: r.error, truncated, maxNewTokens: budget };
    return { ok: true, rc: r.rc, raw: r.text, ms, error: null, truncated, maxNewTokens: budget };
  }

  async function reset(handle) {
    if (!sessions.has(handle)) return { ok: false, error: 'unknown session handle' };
    await call('reset', {});
    return { ok: true, error: null };
  }

  async function destroySession(handle) {
    sessions.delete(handle);
    await call('reset', {});
    return { ok: true, error: null };
  }

  async function resetEngine() {
    // Engine-global cactus_reset without a session handle (recovery path, R-05/R-16).
    await call('reset', {});
    sessions.clear();
    return { ok: true, error: null };
  }

  function isInitialized() { return initialized; }

  async function cachedArtifacts() {
    const cache = await openCache();
    if (!cache) return [];
    const keys = await cache.keys();
    const wanted = [absolute(urls.js.local), absolute(urls.wasm.local), absolute(urls.model.local), absolute(urls.js.remote), absolute(urls.wasm.remote), absolute(urls.model.remote)];
    return keys.map((r) => r.url).filter((u) => wanted.includes(u));
  }

  function terminate() { if (worker) { worker.terminate(); worker = null; } initialized = false; sessions.clear(); }

  return { initialize, createSession, complete, reset, destroySession, resetEngine, isInitialized, cachedArtifacts, terminate };
})();
