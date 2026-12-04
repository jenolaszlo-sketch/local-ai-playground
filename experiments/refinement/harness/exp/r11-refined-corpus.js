// R-11 — refined direct extraction / corpus run (R-10..R-14 base run).
// Runs experiments/refinement/corpus/refined-corpus.json through:
//   R-A: Chrome free text (no schema)          — fresh session per item
//   R-B: Chrome responseConstraint per item    — fresh session per item
//   R-C: Needle WASM tool calls (refined tools), budget 1024, reset per item
// r-e5 is additionally run in a long variant (input sentence repeated 200x).
import { probe, createSession } from '/harness/lib/chrome-ai.js';
import { captureEnvironment } from '/harness/lib/common.js';
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';
import { validate } from '../lib/schema.js';

async function loadRefined() {
  const [corpus, tools, countries] = await Promise.all([
    fetch('/refinement/corpus/refined-corpus.json').then((r) => r.json()),
    fetch('/refinement/corpus/refined-tools.json').then((r) => r.json()),
    fetch('/corpus/countries.json').then((r) => r.json()),
  ]);
  return { corpus, tools, countries };
}

export default async function run({ params, report }) {
  const maxNewTokens = Number(params.maxtokens ?? 1024);
  const env = await captureEnvironment();
  const { corpus, tools, countries } = await loadRefined();
  const catalogue = countries.countries.map((c) => `${c.iso} = ${c.names.join(', ')}`).join('; ');
  const out = { experiment: 'r11-refined-corpus', env, surface: await probe(), maxNewTokens, configs: {} };

  const inputFor = (item) => (item.id === 'r-e5' && params.long !== '0' ? item.input.repeat(200) : item.input);
  const promptFor = (item, input) => {
    const tpl = item.group === 'A' ? corpus.prompts.extract_user : corpus.prompts.user;
    return tpl.replaceAll('__INPUT__', input);
  };
  const systemFor = (item) =>
    item.schema === 'weather' ? corpus.prompts.catalogue_system.replaceAll('__CATALOGUE__', catalogue) : corpus.prompts.system;

  // --- Chrome configs
  for (const config of ['R-A', 'R-B']) {
    const items = [];
    for (const item of corpus.items) {
      const input = inputFor(item);
      const created = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: systemFor(item) }] });
      if (!created.ok) { items.push({ id: item.id, ok: false, error: created.error }); continue; }
      const opts = config === 'R-B' ? { responseConstraint: corpus.schemas[item.schema] } : {};
      const r = await created.session.prompt(promptFor(item, input), opts);
      const rec = { id: item.id, group: item.group, scenario: item.scenario, category: item.input.slice(0, 0), schema: item.schema, input, config, ok: r.ok, error: r.error ?? null, ms: r.ms, text: r.text ?? null, context: created.session.context(), expected: item.expected };
      if (r.ok && config === 'R-B') {
        try { rec.parsed = JSON.parse(r.text); rec.jsonParses = true; rec.validation = validate(corpus.schemas[item.schema], rec.parsed); }
        catch (e) { rec.jsonParses = false; rec.parseError = String(e); }
      }
      items.push(rec);
      await report({ stage: config, id: item.id, ok: r.ok, ms: r.ms });
      await created.session.destroy();
    }
    out.configs[config] = items;
  }

  // --- Needle config R-C
  const engine = new NeedleWasmEngine();
  const boot = await engine.initialize({});
  out.provenance = engine.provenance;
  out.boot = boot;
  const session = await engine.initSession(corpus.prompts.tools_system_facts, tools.tools);
  out.needleSession = { ok: session.ok, rc: session.rc, ms: session.ms, error: session.error ?? null };
  const nItems = [];
  if (session.ok) {
    for (const item of corpus.items) {
      await engine.reset();
      const input = inputFor(item);
      const r = await engine.complete(promptFor(item, input), { maxNewTokens });
      nItems.push({
        id: item.id, group: item.group, scenario: item.scenario, schema: item.schema, input, config: 'R-C',
        ok: r.ok, rc: r.rc ?? null, error: r.error ?? null, ms: r.ms, raw: r.raw ?? null,
        envelope: r.envelope ? { confidence: r.envelope.confidence ?? null, error_code: r.envelope.error_code ?? null, prefill_tps: r.envelope.prefill_tps ?? null, decode_tps: r.envelope.decode_tps ?? null, peak_ram_mb: r.envelope.peak_ram_mb ?? null, type: r.envelope.type ?? null, success: r.envelope.success ?? null } : null,
        expected: item.expected,
      });
      await report({ stage: 'R-C', id: item.id, ok: r.ok, rc: r.rc ?? null, ms: r.ms });
    }
  }
  out.configs['R-C'] = nItems;
  engine.terminate();

  await report(out);
  return out;
}
