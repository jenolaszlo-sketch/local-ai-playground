// R-12 — tool-selection / abstention behavior (group B of the refined corpus
// plus the FEAS-01 tool items), on Chrome (schema toolDecision) and Needle
// (refined tools), including a maxNewTokens sweep on items that truncated at
// 1024 in R-11 (r-b5). Abstention = empty function_calls; correct tool =
// first call name matches expected.
import { createSession } from '/harness/lib/chrome-ai.js';
import { captureEnvironment } from '/harness/lib/common.js';
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';
import { validate } from '../lib/schema.js';

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const [corpus, tools, countries, feasCorpus] = await Promise.all([
    fetch('/refinement/corpus/refined-corpus.json').then((r) => r.json()),
    fetch('/refinement/corpus/refined-tools.json').then((r) => r.json()),
    fetch('/corpus/countries.json').then((r) => r.json()),
    fetch('/corpus/corpus.json').then((r) => r.json()),
  ]);
  const catalogue = countries.countries.map((c) => `${c.iso} = ${c.names.join(', ')}`).join('; ');
  const out = { experiment: 'r12-tool-abstention', env };

  const groupB = corpus.items.filter((i) => i.group === 'B');
  const feasToolIds = ['t-hotel', 't-knowledge', 't-hotel-missing', 't-cancel-hesitant', 't-currency', 't-flights', 't-weather-tool'];
  const feasTools = feasCorpus.items.filter((i) => feasToolIds.includes(i.id));

  // --- Chrome R-B with toolDecision schema on refined group B
  const chromeItems = [];
  for (const item of groupB) {
    const created = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: corpus.prompts.system }] });
    const r = await created.session.prompt(corpus.prompts.user.replaceAll('__INPUT__', item.input), { responseConstraint: corpus.schemas.toolDecision });
    const rec = { id: item.id, engine: 'chrome-R-B', input: item.input, ok: r.ok, error: r.error ?? null, ms: r.ms, text: r.text ?? null, expected: item.expected };
    try { rec.parsed = JSON.parse(r.text); rec.validation = validate(corpus.schemas.toolDecision, rec.parsed); } catch (e) { rec.parseError = String(e); }
    chromeItems.push(rec);
    await created.session.destroy();
    await report({ stage: 'chrome', id: item.id, ok: r.ok });
  }
  out.chrome = chromeItems;

  // --- Needle: tools-only session for non-weather, catalogue session for r-b5
  const engine = new NeedleWasmEngine();
  await engine.initialize({});
  out.provenance = engine.provenance;

  const needle = [];
  async function needleRun(label, item, systemFacts, maxNewTokens) {
    await engine.reset();
    const s = await engine.initSession(systemFacts, tools.tools);
    const r = await engine.complete(corpus.prompts.user.replaceAll('__INPUT__', item.input), { maxNewTokens });
    needle.push({
      id: item.id, engine: label, maxNewTokens, initRc: s.rc, ok: r.ok, rc: r.rc ?? null, ms: r.ms,
      raw: r.raw ?? null, error: r.error ?? null,
      envelope: r.envelope ? { confidence: r.envelope.confidence ?? null, error_code: r.envelope.error_code ?? null, success: r.envelope.success ?? null, decode_tps: r.envelope.decode_tps ?? null } : null,
      expected: item.expected,
    });
    await report({ stage: 'needle', id: item.id, label, maxNewTokens, rc: r.rc ?? null, ok: r.ok });
  }

  const facts = corpus.prompts.tools_system_facts;
  const catSystem = corpus.prompts.catalogue_system.replaceAll('__CATALOGUE__', catalogue);
  for (const item of groupB) {
    const sys = item.scenario === 'weather' ? catSystem : facts;
    await needleRun('needle-1024', item, sys, 1024);
  }
  for (const item of feasTools) {
    await needleRun('needle-1024-feas', item, facts, 1024);
  }
  // budget sweep on the two previously-truncated / low-conf items
  const sweepIds = ['r-b5', 'r-c1', 't-weather-tool'];
  for (const id of sweepIds) {
    const item = corpus.items.find((i) => i.id === id) ?? feasCorpus.items.find((i) => i.id === id);
    const sys = item.scenario === 'weather' ? catSystem : facts;
    for (const b of [256, 2048, 4096]) await needleRun(`needle-${b}`, item, sys, b);
  }
  out.needle = needle;
  engine.terminate();

  await report(out);
  return out;
}
