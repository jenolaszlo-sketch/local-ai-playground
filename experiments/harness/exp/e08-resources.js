// E-08: resource accounting in the browser. JS heap (performance.memory) around a
// Chrome prompt and around Needle WASM engine init + one inference; artifact sizes;
// worker count. Needle peak_ram_mb is captured from the native envelope (known to be
// unreliable in WASM — recorded as unavailable if negative/nonsensical).
import { probe, createSession } from '../lib/chrome-ai.js';
import { NeedleWasmEngine } from '../lib/needle-wasm.js';
import { captureEnvironment, loadCorpus, fillTemplate } from '../lib/common.js';

function heap() {
  const m = performance.memory;
  return m ? { usedJSHeapSize: m.usedJSHeapSize, totalJSHeapSize: m.totalJSHeapSize, jsHeapSizeLimit: m.jsHeapSizeLimit } : null;
}

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const { corpus, countries, tools } = await loadCorpus();
  const system = fillTemplate(corpus.prompts.weather_system, '', countries);
  const out = { experiment: 'e08-resources', env, probe: await probe(), artifacts: {
    engineJsBytes: 62247, engineWasmBytes: 1274011, modelBytes: 35335380,
    note: 'pinned sizes from CactusNeedleSharp 0.3.0 manifest; model is NOT shipped in the repo',
  } };

  // Chrome prompt with heap around it
  const h0 = heap();
  const c = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: system }] });
  const input = fillTemplate(corpus.prompts.weather_user, 'Tell me the weather in Hungary.', countries);
  const r = await c.session.prompt(input);
  const h1 = heap();
  out.chrome = { promptOk: r.ok, ms: r.ms, heapBefore: h0, heapAfter: h1, context: c.session.context() };
  await c.session.destroy();

  // Needle engine with heap around init + one completion
  const engine = new NeedleWasmEngine();
  const h2 = heap();
  const init = await engine.initialize({});
  const h3 = heap();
  const session = await engine.initSession(corpus.prompts.tools_system_facts, tools.tools);
  await engine.reset();
  const rc = await engine.complete('User request: "Find a hotel in Budapest for two adults for three nights"', { maxNewTokens: 1024 });
  const h4 = heap();
  out.needle = {
    initMs: init.bootMs, loadMs: init.loadMs, sessionMs: session.ms,
    compileOk: rc.ok, compileMs: rc.ms,
    envelopeSummary: rc.envelope ? {
      success: rc.envelope.success, calls: rc.envelope.function_calls,
      confidence: rc.envelope.confidence, error_code: rc.envelope.error_code ?? null,
      prefill_tps: rc.envelope.prefill_tps, decode_tps: rc.envelope.decode_tps,
      peak_ram_mb: rc.envelope.peak_ram_mb,
      peak_ram_mb_note: (rc.envelope.peak_ram_mb ?? 0) <= 0 ? 'unavailable in WASM (negative/garbage value) — native baseline reports real peak RAM' : 'reported',
    } : null,
    heapBeforeInit: h2, heapAfterInit: h3, heapAfterCompile: h4,
    workerCount: 1,
  };
  engine.terminate();
  await report(out);
  return out;
}
