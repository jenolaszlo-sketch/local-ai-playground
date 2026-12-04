// R-07 — native-vs-WASM config comparability (D-04). Replays the exact E-07
// native configuration through the pinned WASM engine in the browser:
// same systemFacts (tools_system_facts), same tools, same maxNewTokens=1024,
// and the same prompt construction as E-07 (weather_user with ONLY __INPUT__
// replaced — the literal __CATALOGUE__ placeholder is left in, as in E-07).
// Also runs the corrected template (catalogue filled) for contrast.
// Genuine inference on both sides (E-07 native results are read offline).
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';
import { captureEnvironment, loadCorpus } from '/harness/lib/common.js';

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const { corpus, countries, tools } = await loadCorpus();
  const catalogue = countries.countries.map((c) => `${c.iso} = ${c.names.join(', ')}`).join('; ');
  const maxNewTokens = Number(params.maxtokens ?? 1024);
  const out = { experiment: 'r07-native-comparability', env, maxNewTokens, e07Config: { systemFacts: corpus.prompts.tools_system_facts, maxNewTokens, promptNote: 'weather_user with only __INPUT__ replaced (literal __CATALOGUE__ kept, as E-07)' }, variants: {} };

  const engine = new NeedleWasmEngine();
  await engine.initialize({});
  out.provenance = engine.provenance;

  const session = await engine.initSession(corpus.prompts.tools_system_facts, tools.tools);
  out.session = { ok: session.ok, rc: session.rc, ms: session.ms };
  if (!session.ok) { out.fatal = session.error; engine.terminate(); await report(out); return out; }

  async function runVariant(name, makePrompt) {
    const items = [];
    for (const item of corpus.items) {
      await engine.reset();
      const prompt = makePrompt(item);
      const r = await engine.complete(prompt, { maxNewTokens });
      items.push({
        id: item.id, scenario: item.scenario, category: item.category, input: item.input,
        prompt, ok: r.ok, rc: r.rc ?? null, ms: r.ms, raw: r.raw ?? null,
        envelope: r.envelope ? { confidence: r.envelope.confidence ?? null, error_code: r.envelope.error_code ?? null, prefill_tps: r.envelope.prefill_tps ?? null, decode_tps: r.envelope.decode_tps ?? null, peak_ram_mb: r.envelope.peak_ram_mb ?? null, type: r.envelope.type ?? null, success: r.envelope.success ?? null, error: r.envelope.error ?? null } : null,
        expected: item.expected ?? null,
      });
      await report({ stage: 'item', variant: name, id: item.id, rc: r.rc ?? null, ok: r.ok, ms: r.ms });
    }
    return items;
  }

  // Variant 1: byte-identical prompt construction to E-07 native
  out.variants.e07LiteralCatalogue = await runVariant('e07LiteralCatalogue', (item) => corpus.prompts.weather_user.replaceAll('__INPUT__', item.input));
  // Variant 2: corrected — catalogue filled into the user prompt
  out.variants.catalogueFilled = await runVariant('catalogueFilled', (item) =>
    corpus.prompts.weather_user
      .replaceAll('__CATALOGUE__', catalogue)
      .replaceAll('__INPUT__', item.input));

  engine.terminate();
  await report(out);
  return out;
}
