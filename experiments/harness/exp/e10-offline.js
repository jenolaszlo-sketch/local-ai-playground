// E-10: persistence + offline. Two phases, orchestrated by verification/e10-offline.mjs:
//   prime()       — online: fetch + SHA-256-verify the pinned artifacts from the local
//                   static server and store them in Cache Storage (lai-e10-artifacts).
//   offlinePhase()— after the driver sets CDP Network.emulateNetworkConditions offline:
//                   (1) confirm the network is really down (fetch must fail),
//                   (2) Chrome Prompt API: availability + one prompt with the model
//                       persisted in the profile (no network),
//                   (3) Needle: boot the WASM engine purely from Cache Storage
//                       (allowRemote=false, cache-first) and run one compilation.
// The runner arms window.__e10 and returns immediately; the driver then invokes phases.
import { probe, createSession } from '../lib/chrome-ai.js';
import { NeedleWasmEngine } from '../lib/needle-wasm.js';
import { PINS, fetchVerifiedArtifact } from '../lib/pins.js';
import { captureEnvironment, loadCorpus, fillTemplate } from '../lib/common.js';

const CACHE = 'lai-e10-artifacts';

async function prime() {
  const specs = [
    ['engine.js', PINS.engine.wasm.js],
    ['engine.wasm', PINS.engine.wasm.wasm],
    ['model', PINS.model],
  ];
  const cache = await caches.open(CACHE);
  const stored = [];
  for (const [key, spec] of specs) {
    const art = await fetchVerifiedArtifact(spec, { allowRemote: false }); // local server only
    await cache.put(spec.local, new Response(art.bytes, { headers: { 'Content-Type': 'application/octet-stream' } }));
    stored.push({ key, url: spec.local, size: art.size, sha256: art.sha256, source: art.source });
  }
  const keys = (await cache.keys()).map((r) => r.url);
  return { cache: CACHE, stored, cacheKeys: keys };
}

async function offlinePhase() {
  const env = await captureEnvironment();
  const out = { experiment: 'e10-offline', env, navigatorOnLine: navigator.onLine };

  // (1) network really down?
  out.networkCheck = await fetch('/corpus/corpus.json')
    .then((r) => `unexpected: HTTP ${r.status}`)
    .catch((e) => `fetch failed as expected under offline emulation: ${e.message}`);
  out.cachesAvailable = typeof caches !== 'undefined';

  // (2) Chrome Prompt API offline (model persisted in the experimental profile)
  const { corpus, countries } = await loadCorpus().catch(async () => {
    // corpus fetch itself is offline-blocked; fall back to the primed copy via cache? No:
    // use embedded minimal prompts to keep the phase self-contained offline.
    return { corpus: null, countries: null };
  });
  out.chrome = { probe: await probe() };
  const created = await createSession({
    temperature: 0, topK: 1,
    initialPrompts: [{ role: 'system', content: 'You are a precise weather-request extraction engine. Normalize country names to ISO alpha-2 codes. Default unit: celsius. If no country can be determined, say so.' }],
  });
  if (created.ok) {
    const r = await created.session.prompt('User request: "Tell me the weather in Hungary."');
    out.chrome.prompt = { ok: r.ok, error: r.error ?? null, ms: r.ms, text: r.text?.slice(0, 500) ?? null, context: created.session.context() };
    await created.session.destroy();
  } else {
    out.chrome.createError = created.error;
  }

  // (3) Needle fully offline from Cache Storage
  const engine = new NeedleWasmEngine();
  try {
    const init = await engine.initialize({ allowRemote: false, cacheName: CACHE });
    out.needle = { provenance: engine.provenance, init };
    const tools = [
      {
        name: 'get_weather',
        description: 'Report the weather for one or more countries. countries are ISO 3166-1 alpha-2 codes; leave empty when the request names no country. unit defaults to celsius unless stated otherwise.',
        parameters: {
          type: 'object',
          properties: {
            countries: { type: 'array', items: { type: 'string', pattern: '^[A-Z]{2}$' } },
            unit: { type: 'string', enum: ['celsius', 'fahrenheit'] },
          },
          required: ['countries', 'unit'],
          additionalProperties: false,
        },
      },
      {
        name: 'find_hotel',
        description: 'Search hotels in a city for a number of guests for a number of nights.',
        parameters: {
          type: 'object',
          properties: {
            city: { type: 'string' },
            guests: { type: 'integer', minimum: 1 },
            nights: { type: 'integer', minimum: 1 },
          },
          required: ['city', 'guests', 'nights'],
          additionalProperties: false,
        },
      },
    ];
    const session = await engine.initSession('Current date: 2026-12-03. Locale: en-US.', tools);
    out.needle.session = { ok: session.ok, ms: session.ms, error: session.error ?? null };
    await engine.reset();
    const r = await engine.complete('User request: "Find a hotel in Budapest for two adults for three nights"', { maxNewTokens: 1024 });
    out.needle.compilation = { ok: r.ok, ms: r.ms, raw: r.raw, envelope: r.envelope, parseError: r.parseError ?? null };
    engine.terminate();
  } catch (err) {
    out.needle = { error: String(err && err.message || err) };
  }
  return out;
}

export default async function run() {
  window.__e10 = { prime, offlinePhase, CACHE };
  return { phase: 'armed', cache: CACHE };
}
