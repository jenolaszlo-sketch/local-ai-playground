// R-17 — offline / cached re-verification. This module does not auto-run; it
// exposes window.__r17 = { prime, offlinePhase } and the driver
// (verification/r17-offline.mjs) flips CDP network emulation between phases.
// prime():  online boot with cacheName -> Cache Storage holds hash-verified artifacts.
// offlinePhase(): allowRemote=false + cacheName -> must boot purely from cache,
//                 then run one real Needle completion. Any hash mismatch must fail.
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';
import { captureEnvironment } from '/harness/lib/common.js';
import { PINS, fetchVerifiedArtifact } from '/harness/lib/pins.js';

const CACHE = 'refine-r17-cache';

// Loaded once at page load (page itself is served online); the offline phase
// must not fetch anything, including same-origin corpus files.
const CORPUS_PROMISE = Promise.all([
  fetch('/refinement/corpus/refined-tools.json').then((r) => r.json()),
  fetch('/refinement/corpus/refined-corpus.json').then((r) => r.json()),
]);

// Populates Cache Storage with the hash-verified artifacts (fetchVerifiedArtifact
// only reads the cache; priming must write it explicitly, as in E-10).
async function primeCache() {
  const specs = [PINS.engine.wasm.js, PINS.engine.wasm.wasm, PINS.model];
  const cache = await caches.open(CACHE);
  const written = [];
  for (const spec of specs) {
    const art = await fetchVerifiedArtifact(spec, { allowRemote: true, cacheName: null });
    await cache.put(spec.local, new Response(art.bytes, { headers: { 'Content-Type': 'application/octet-stream' } }));
    written.push({ url: spec.local, size: art.size, sha256: art.sha256, verified: art.verified, source: art.source });
  }
  return written;
}

async function makeEngineAndRun(allowRemote) {
  const engine = new NeedleWasmEngine();
  const env = await captureEnvironment();
  const boot = await engine.initialize({ allowRemote, cacheName: CACHE });
  const [tools, corpus] = await CORPUS_PROMISE;
  const session = await engine.initSession(corpus.prompts.tools_system_facts, tools.tools);
  const input = corpus.prompts.user.replaceAll('__INPUT__', 'Please cancel reservation ABC-123.');
  const r = await engine.complete(input, { maxNewTokens: 256 });
  engine.terminate();
  return {
    env, allowRemote, boot: { bootMs: boot.bootMs, loadMs: boot.loadMs, loadRc: boot.load.rc },
    sources: {
      js: boot && engine.provenance ? engine.provenance.engine.js.source : null,
      wasm: engine.provenance ? engine.provenance.engine.wasm.source : null,
      model: engine.provenance ? engine.provenance.model.source : null,
    },
    verified: {
      js: engine.provenance?.engine.js.sha256 ?? null,
      wasm: engine.provenance?.engine.wasm.sha256 ?? null,
      model: engine.provenance?.model.sha256 ?? null,
    },
    session: { ok: session.ok, rc: session.rc, ms: session.ms },
    completion: { ok: r.ok, rc: r.rc ?? null, ms: r.ms, conf: r.envelope?.confidence ?? null, rawHead: (r.raw ?? '').slice(0, 200) },
  };
}

window.__r17 = {
  prime: async () => {
    try {
      const written = await primeCache();
      const run = await makeEngineAndRun(true);
      return { phase: 'prime', cacheWritten: written, ...run };
    }
    catch (err) { return { phase: 'prime', error: String(err && err.stack || err) }; }
  },
  offlinePhase: async () => {
    try { return { phase: 'offline', ...(await makeEngineAndRun(false)) }; }
    catch (err) { return { phase: 'offline', error: String(err && err.stack || err) }; }
  },
};

export default async function run() {
  return { armed: true, note: 'window.__r17.prime() / window.__r17.offlinePhase() driven by verification/r17-offline.mjs' };
}
