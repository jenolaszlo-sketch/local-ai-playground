// R-14 — Chrome -> Needle intermediate info loss (group D pipeline).
// Step 1: Chrome R-B structured extraction of the messy input (schema per item).
// Step 2: Needle direct on the raw input (refined tools).
// Step 3: Needle on the pipeline prompt: upstream JSON + original request.
// Compares the resulting tool calls (analysis offline); records everything raw.
import { createSession } from '/harness/lib/chrome-ai.js';
import { captureEnvironment } from '/harness/lib/common.js';
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';

export default async function run({ params, report }) {
  const budget = Number(params.maxtokens ?? 2048);
  const env = await captureEnvironment();
  const [corpus, tools, countries] = await Promise.all([
    fetch('/refinement/corpus/refined-corpus.json').then((r) => r.json()),
    fetch('/refinement/corpus/refined-tools.json').then((r) => r.json()),
    fetch('/corpus/countries.json').then((r) => r.json()),
  ]);
  const catalogue = countries.countries.map((c) => `${c.iso} = ${c.names.join(', ')}`).join('; ');
  const out = { experiment: 'r14-pipeline', env, budget };
  const groupD = corpus.items.filter((i) => i.group === 'D');
  out.items = [];

  const engine = new NeedleWasmEngine();
  await engine.initialize({});
  out.provenance = engine.provenance;

  for (const item of groupD) {
    const rec = { id: item.id, input: item.input, schema: item.schema, expected: item.expected };
    const sys = item.schema === 'weather' ? corpus.prompts.catalogue_system.replaceAll('__CATALOGUE__', catalogue) : corpus.prompts.system;

    // Step 1: Chrome extraction
    const created = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: sys }] });
    const userPrompt = (item.group === 'A' ? corpus.prompts.extract_user : corpus.prompts.user).replaceAll('__INPUT__', item.input);
    const cr = await created.session.prompt(userPrompt, { responseConstraint: corpus.schemas[item.schema] });
    rec.chrome = { ok: cr.ok, error: cr.error ?? null, ms: cr.ms, text: cr.text ?? null };
    try { rec.chromeExtracted = JSON.parse(cr.text); } catch { rec.chromeExtracted = null; rec.chromeParseError = 'not JSON'; }
    await created.session.destroy();
    await report({ stage: 'chrome', id: item.id, ok: cr.ok });

    // Step 2: Needle direct
    await engine.reset();
    await engine.initSession(item.schema === 'weather' ? corpus.prompts.catalogue_system.replaceAll('__CATALOGUE__', catalogue) : corpus.prompts.tools_system_facts, tools.tools);
    const direct = await engine.complete(userPrompt, { maxNewTokens: budget });
    rec.needleDirect = { ok: direct.ok, rc: direct.rc ?? null, ms: direct.ms, raw: direct.raw ?? null, conf: direct.envelope?.confidence ?? null, err: direct.envelope?.error_code ?? null };

    // Step 3: Needle piped (upstream JSON + original request)
    await engine.reset();
    await engine.initSession(corpus.prompts.tools_system_facts, tools.tools);
    const pipePrompt = `An upstream model extracted this JSON from the user's request: ${JSON.stringify(rec.chromeExtracted)}\nOriginal user request: "${item.input}"\nBased on both, make the tool call.`;
    const piped = await engine.complete(pipePrompt, { maxNewTokens: budget });
    rec.needlePiped = { ok: piped.ok, rc: piped.rc ?? null, ms: piped.ms, raw: piped.raw ?? null, conf: piped.envelope?.confidence ?? null, err: piped.envelope?.error_code ?? null, pipePromptChars: pipePrompt.length };

    out.items.push(rec);
    await report({ stage: 'needle', id: item.id, directRc: direct.rc ?? null, pipedRc: piped.rc ?? null });
  }

  engine.terminate();
  await report(out);
  return out;
}
