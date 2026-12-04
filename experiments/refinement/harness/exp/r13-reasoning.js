// R-13 — reasoning-assisted vs direct comparison on refined group C.
// Chrome: schema with an added free "reasoning" property + step-by-step
// instruction (R-BR) vs the plain R-B results from R-11 (re-run here for a
// self-contained record). Needle: plain prompt vs step-by-step prompt, at
// budgets 1024 and 4096, catalogue system for weather items.
import { createSession } from '/harness/lib/chrome-ai.js';
import { captureEnvironment } from '/harness/lib/common.js';
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';
import { validate } from '../lib/schema.js';

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const [corpus, tools, countries] = await Promise.all([
    fetch('/refinement/corpus/refined-corpus.json').then((r) => r.json()),
    fetch('/refinement/corpus/refined-tools.json').then((r) => r.json()),
    fetch('/corpus/countries.json').then((r) => r.json()),
  ]);
  const catalogue = countries.countries.map((c) => `${c.iso} = ${c.names.join(', ')}`).join('; ');
  const out = { experiment: 'r13-reasoning', env };
  const groupC = corpus.items.filter((i) => i.group === 'C');

  // --- Chrome R-BR (schema + reasoning property, step-by-step prompt)
  const chrome = [];
  for (const item of groupC) {
    const schema = JSON.parse(JSON.stringify(corpus.schemas[item.schema]));
    schema.properties.reasoning = { type: 'string' };
    const sys = item.schema === 'weather' ? corpus.prompts.catalogue_system.replaceAll('__CATALOGUE__', catalogue) : corpus.prompts.system;
    const prompt = `Think step by step about the question (geography, math, currency codes), put the chain of reasoning in the "reasoning" field, then reply with the JSON object only.\n\n${corpus.prompts.user.replaceAll('__INPUT__', item.input)}`;
    const created = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: sys }] });
    const r = await created.session.prompt(prompt, { responseConstraint: schema });
    const rec = { id: item.id, engine: 'chrome-R-BR', input: item.input, prompt, ok: r.ok, error: r.error ?? null, ms: r.ms, text: r.text ?? null, expected: item.expected };
    try { rec.parsed = JSON.parse(r.text); rec.validation = validate(schema, rec.parsed); } catch (e) { rec.parseError = String(e); }
    chrome.push(rec);
    await created.session.destroy();
    await report({ stage: 'chrome', id: item.id, ok: r.ok, ms: r.ms });
  }
  out.chromeBR = chrome;

  // --- Needle: plain vs step-by-step, budgets 1024/4096
  const engine = new NeedleWasmEngine();
  await engine.initialize({});
  out.provenance = engine.provenance;
  const needle = [];
  const catSystem = corpus.prompts.catalogue_system.replaceAll('__CATALOGUE__', catalogue);
  for (const item of groupC) {
    const sys = item.schema === 'weather' ? catSystem : corpus.prompts.tools_system_facts;
    for (const style of ['plain', 'step-by-step']) {
      const prompt = style === 'plain'
        ? corpus.prompts.user.replaceAll('__INPUT__', item.input)
        : `Let's think step by step about: ${item.input}\nThen make the tool call.\n\nUser request: "${item.input}"`;
      for (const b of [1024, 4096]) {
        await engine.reset();
        const s = await engine.initSession(sys, tools.tools);
        const r = await engine.complete(prompt, { maxNewTokens: b });
        needle.push({
          id: item.id, engine: `needle-${style}-${b}`, promptStyle: style, maxNewTokens: b, initRc: s.rc,
          ok: r.ok, rc: r.rc ?? null, ms: r.ms, raw: r.raw ?? null, error: r.error ?? null,
          envelope: r.envelope ? { confidence: r.envelope.confidence ?? null, error_code: r.envelope.error_code ?? null } : null,
          expected: item.expected,
        });
        await report({ stage: 'needle', id: item.id, style, b, rc: r.rc ?? null, ok: r.ok });
      }
    }
  }
  out.needle = needle;
  engine.terminate();

  await report(out);
  return out;
}
