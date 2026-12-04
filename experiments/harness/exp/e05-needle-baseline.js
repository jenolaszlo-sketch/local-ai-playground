// E-05: genuine Needle 3 inference in the browser via the pinned upstream
// Cactus 4.1.4 WASM engine (Alternative A). Loads the SHA-256-verified
// needle3.cact, initializes with the shared tool set, and runs the shared
// corpus through cactus_complete. Captures raw envelopes, confidence,
// validation metadata and per-call latency. Session state is reset between
// items (cactus_reset) to avoid cross-test contamination.
import { NeedleWasmEngine } from '../lib/needle-wasm.js';
import { captureEnvironment, loadCorpus, fillTemplate, postResult } from '../lib/common.js';

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const { corpus, countries, tools } = await loadCorpus();
  const maxNewTokens = Number(params.maxtokens ?? 256);
  const out = { experiment: 'e05-needle-baseline', maxNewTokens, env, items: [] };

  const engine = new NeedleWasmEngine();
  const init = await engine.initialize({});
  out.provenance = engine.provenance;
  out.init = init;
  await report({ stage: 'initialized', init });

  const systemFacts = corpus.prompts.tools_system_facts;
  const session = await engine.initSession(systemFacts, tools.tools);
  out.session = session;
  if (!session.ok) {
    out.fatal = session.error;
    await report(out);
    return out;
  }

  const weatherTool = tools.tools.find((t) => t.name === 'get_weather');
  const weatherItems = corpus.items.filter((i) => i.scenario === 'weather');
  const toolItems = corpus.items.filter((i) => i.scenario === 'tools');
  let selected = [...weatherItems, ...toolItems];
  if (params.only) {
    const ids = params.only.split(',');
    selected = selected.filter((i) => ids.includes(i.id));
  }

  for (const item of selected) {
    await engine.reset();
    const userPrompt = fillTemplate(corpus.prompts.weather_user, item.input, countries);
    const r = await engine.complete(userPrompt, { maxNewTokens });
    out.items.push({
      id: item.id,
      category: item.category,
      input: item.input,
      prompt: userPrompt,
      maxNewTokens,
      ok: r.ok,
      ms: r.ms,
      raw: r.raw,
      envelope: r.envelope,
      parseError: r.parseError ?? null,
      expected: item.expected,
    });
    await report({ stage: 'item', id: item.id, ms: r.ms, ok: r.ok, raw: r.raw });
  }

  // Lifecycle: reset reuse, second init on same engine, error path.
  await engine.reset();
  const again = await engine.complete(fillTemplate(corpus.prompts.weather_user, 'Weather in Hungary.', countries));
  out.lifecycle = {
    afterResetPrompt: { ok: again.ok, ms: again.ms, raw: again.raw },
    models: await engine.models(),
  };
  const bad = await engine.complete('');
  out.lifecycle.emptyInput = { ok: bad.ok, rc: bad.rc, raw: bad.raw ?? null, error: bad.error ?? null };

  engine.terminate();
  await report(out);
  return out;
}
