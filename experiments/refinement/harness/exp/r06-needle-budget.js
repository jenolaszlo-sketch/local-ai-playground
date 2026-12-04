// R-06 — Needle (pinned Cactus 4.1.4 WASM + needle3.cact) token-budget and
// termination matrix (D-03). cactus_complete(input, 0, 0, maxNewTokens, out,
// outCapacity) returns rc = tokens generated (rc < 0 = error). This probe maps
// how rc relates to maxNewTokens and outCapacity, and how prefill/decode
// throughput scales with prompt length and thread count. Genuine inference.
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';
import { captureEnvironment, loadCorpus, fillTemplate } from '/harness/lib/common.js';

const budgets = [32, 64, 128, 256, 512, 1024, 2048, 4096, 8192];

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  env.jsHeapMB = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  const { corpus, countries, tools } = await loadCorpus();
  const out = { experiment: 'r06-needle-budget', env, budgets, matrix: [], capacity: [], promptLength: [], threads: [] };

  const engine = new NeedleWasmEngine();
  const init = await engine.initialize({});
  out.provenance = engine.provenance;
  out.boot = init;
  await report({ stage: 'booted', init });

  const session = await engine.initSession(corpus.prompts.tools_system_facts, tools.tools);
  out.session = { ok: session.ok, rc: session.rc, ms: session.ms, error: session.error ?? null };
  if (!session.ok) { out.fatal = session.error; engine.terminate(); await report(out); return out; }
  out.models = await engine.models();

  const hotelItem = corpus.items.find((i) => i.id === 't-hotel') ?? corpus.items.find((i) => i.scenario === 'tools');
  const input = fillTemplate(corpus.prompts.weather_user, hotelItem.input, countries);
  out.probeInput = { id: hotelItem.id, input: hotelItem.input, promptChars: input.length };

  // --- budget matrix at fixed capacity
  for (const maxNewTokens of budgets) {
    await engine.reset();
    const r = await engine.complete(input, { maxNewTokens, outCapacity: 65536 });
    const rec = {
      maxNewTokens,
      ok: r.ok, rc: r.rc ?? null, error: r.error ?? null, ms: r.ms,
      rawLen: r.raw ? r.raw.length : null,
      rcEqualsBudget: r.ok && r.rc === maxNewTokens,
      envelope: r.envelope ? {
        confidence: r.envelope.confidence ?? null,
        prefill_tps: r.envelope.prefill_tps ?? null,
        decode_tps: r.envelope.decode_tps ?? null,
        peak_ram_mb: r.envelope.peak_ram_mb ?? null,
        error_code: r.envelope.error_code ?? null,
        keys: Object.keys(r.envelope),
      } : null,
      rawHead: r.raw ? r.raw.slice(0, 160) : null,
      rawTail: r.raw ? r.raw.slice(-160) : null,
    };
    out.matrix.push(rec);
    await report({ stage: 'budget', maxNewTokens, rc: rec.rc, ok: r.ok, ms: r.ms });
  }

  // --- output-capacity sensitivity at max budget
  for (const outCapacity of [256, 1024, 8192, 65536]) {
    await engine.reset();
    const r = await engine.complete(input, { maxNewTokens: 8192, outCapacity });
    out.capacity.push({
      outCapacity, ok: r.ok, rc: r.rc ?? null, rawLen: r.raw ? r.raw.length : null,
      error: r.error ?? null, ms: r.ms,
      envelopeError: r.envelope?.error_code ?? null,
      rawTail: r.raw ? r.raw.slice(-120) : null,
    });
    await report({ stage: 'capacity', outCapacity, rc: r.rc ?? null, ok: r.ok });
  }

  // --- prompt-length sensitivity: short system vs catalogue-heavy system
  await engine.reset();
  const shortInit = await engine.initSession('', tools.tools);
  const rShort = await engine.complete(input, { maxNewTokens: 1024 });
  out.promptLength.push({ variant: 'empty-system', initRc: shortInit.rc, ok: rShort.ok, rc: rShort.rc, ms: rShort.ms, prefill_tps: rShort.envelope?.prefill_tps ?? null, decode_tps: rShort.envelope?.decode_tps ?? null, conf: rShort.envelope?.confidence ?? null });

  const cat = countries.countries.map((c) => `${c.iso} = ${c.names.join(', ')}`).join('; ');
  const longSystem = corpus.prompts.weather_system.replace('__CATALOGUE__', cat);
  await engine.reset();
  const longInit = await engine.initSession(longSystem, tools.tools);
  const rLong = await engine.complete(input, { maxNewTokens: 1024 });
  out.promptLength.push({ variant: 'catalogue-system', systemChars: longSystem.length, initRc: longInit.rc, ok: rLong.ok, rc: rLong.rc, ms: rLong.ms, prefill_tps: rLong.envelope?.prefill_tps ?? null, decode_tps: rLong.envelope?.decode_tps ?? null, conf: rLong.envelope?.confidence ?? null });

  // --- thread-count sensitivity
  for (const n of [1, 2, 4]) {
    await engine.reset();
    await engine.setThreads(n);
    const r = await engine.complete(input, { maxNewTokens: 512 });
    out.threads.push({ threads: n, ok: r.ok, rc: r.rc, ms: r.ms, prefill_tps: r.envelope?.prefill_tps ?? null, decode_tps: r.envelope?.decode_tps ?? null, peak_ram_mb: r.envelope?.peak_ram_mb ?? null });
    await report({ stage: 'threads', n, ms: r.ms });
  }

  // --- degenerate input paths
  await engine.reset();
  const empty = await engine.complete('', { maxNewTokens: 256 });
  out.emptyInput = { ok: empty.ok, rc: empty.rc ?? null, raw: empty.raw ?? null, error: empty.error ?? null };
  const huge = await engine.complete('x'.repeat(200000), { maxNewTokens: 64 });
  out.hugeInput = { ok: huge.ok, rc: huge.rc ?? null, error: huge.error ?? null, rawLen: huge.raw ? huge.raw.length : null, envelopeError: huge.envelope?.error_code ?? null };

  engine.terminate();
  await report(out);
  return out;
}
