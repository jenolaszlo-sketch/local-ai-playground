// R-15 — controlled latency: fixed prompts, N repetitions, fresh Chrome
// session per rep (Chrome free + Chrome schema) and Needle resets (budgets
// 256 and 2048). Reports per-rep ms so the analysis can compute mean/min/max.
import { createSession } from '/harness/lib/chrome-ai.js';
import { captureEnvironment } from '/harness/lib/common.js';
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';

export default async function run({ params, report }) {
  const reps = Number(params.reps ?? 5);
  const env = await captureEnvironment();
  const [corpus, tools, countries] = await Promise.all([
    fetch('/refinement/corpus/refined-corpus.json').then((r) => r.json()),
    fetch('/refinement/corpus/refined-tools.json').then((r) => r.json()),
    fetch('/corpus/countries.json').then((r) => r.json()),
  ]);
  const catalogue = countries.countries.map((c) => `${c.iso} = ${c.names.join(', ')}`).join('; ');
  const out = { experiment: 'r15-latency', env, reps, runs: [] };

  const weatherInput = corpus.prompts.user.replaceAll('__INPUT__', 'Weather in Hungary in fahrenheit.');
  const weatherSys = corpus.prompts.catalogue_system.replaceAll('__CATALOGUE__', catalogue);
  const hotelInput = corpus.prompts.user.replaceAll('__INPUT__', 'Find a hotel in Budapest for two adults for three nights');

  async function chromeRun(label, prompt, schema) {
    for (let i = 0; i < reps; i++) {
      const created = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: weatherSys }] });
      const t0 = performance.now();
      const r = await created.session.prompt(prompt, schema ? { responseConstraint: schema } : {});
      out.runs.push({ engine: label, rep: i, createMs: created.createMs, ms: r.ms, wallMs: Math.round((performance.now() - t0) * 100) / 100, ok: r.ok, error: r.error ?? null, len: r.text ? r.text.length : null });
      await created.session.destroy();
      await report({ stage: label, rep: i, ms: r.ms });
    }
  }

  await chromeRun('chrome-free', weatherInput, null);
  await chromeRun('chrome-schema', weatherInput, corpus.schemas.weather);

  const engine = new NeedleWasmEngine();
  const boot = await engine.initialize({});
  out.provenance = engine.provenance;
  out.bootMs = boot.bootMs + boot.loadMs;
  await engine.initSession(corpus.prompts.tools_system_facts, tools.tools);

  for (const b of [256, 2048]) {
    for (let i = 0; i < reps; i++) {
      await engine.reset();
      const t0 = performance.now();
      const r = await engine.complete(hotelInput, { maxNewTokens: b });
      out.runs.push({ engine: `needle-${b}`, rep: i, ms: r.ms, wallMs: Math.round((performance.now() - t0) * 100) / 100, ok: r.ok, rc: r.rc ?? null, conf: r.envelope?.confidence ?? null, decode_tps: r.envelope?.decode_tps ?? null, prefill_tps: r.envelope?.prefill_tps ?? null });
      await report({ stage: `needle-${b}`, rep: i, ms: r.ms });
    }
  }
  engine.terminate();

  await report(out);
  return out;
}
