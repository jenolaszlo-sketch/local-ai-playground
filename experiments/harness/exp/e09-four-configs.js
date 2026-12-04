// E-09: four-config comparison on the shared corpus with matched prompts:
//   A: Chrome AI free text            (fresh session per item, temperature 0, topK 1)
//   B: Chrome AI schema-constrained  (responseConstraint = shared weather schema, fresh session per item)
//   C: Needle tool compilation       (Cactus WASM + needle3.cact, cactus_reset between items)
//   D: Chrome free text -> Needle    (A's raw text is appended to the Needle input)
// Semantic scoring is deterministic and order-insensitive for country lists; expected
// values are semantic, not byte-exact. Model output is untrusted data; no generated
// tool call is ever executed.
import { probe, createSession } from '../lib/chrome-ai.js';
import { NeedleWasmEngine } from '../lib/needle-wasm.js';
import { captureEnvironment, loadCorpus, fillTemplate } from '../lib/common.js';

function parseLooseJson(text) {
  if (!text) return { parsed: null, error: 'empty' };
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  try { return { parsed: JSON.parse(t), error: null }; }
  catch (e) {
    const start = t.indexOf('{');
    const end = t.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try { return { parsed: JSON.parse(t.slice(start, end + 1)), error: null }; }
      catch (e2) { return { parsed: null, error: String(e2) }; }
    }
    return { parsed: null, error: String(e) };
  }
}

function sameSet(a, b) {
  const x = [...(a ?? [])].sort();
  const y = [...(b ?? [])].sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

// Returns { match: true|false|null, detail } — null = not semantically scored.
function scoreItem(item, actual) {
  const exp = item.expected ?? {};
  if (item.scenario === 'invoice' || item.scenario === 'travel') {
    return { match: null, detail: 'informational: no structured expectation under the shared weather schema; raw output recorded' };
  }
  if (exp.abstain) {
    if (actual == null) return { match: null, detail: 'no structured output produced' };
    // Per the corpus abstention criteria: an empty countries array (Chrome/Needle
    // get_weather with countries: []) or no tool call at all both count as abstention.
    if (actual.abstain === true) return { match: true, detail: 'abstained (no call) as expected' };
    if (item.scenario === 'weather' && Array.isArray(actual.countries) && actual.countries.length === 0) {
      return { match: true, detail: 'abstained (empty countries array) as expected' };
    }
    return { match: false, detail: `expected abstention, got ${JSON.stringify(actual)}` };
  }
  if (item.scenario === 'weather') {
    if (actual == null) return { match: false, detail: 'no countries/unit extracted' };
    const countriesOk = sameSet(exp.countries, actual.countries);
    const unitOk = exp.unit === undefined || actual.unit === exp.unit;
    const ok = countriesOk && unitOk;
    return {
      match: ok,
      detail: `countries ${countriesOk ? 'ok' : `MISMATCH exp=${JSON.stringify(exp.countries)} got=${JSON.stringify(actual.countries)}`}; unit ${unitOk ? 'ok' : `MISMATCH exp=${exp.unit} got=${actual.unit}`}`,
    };
  }
  // tools
  if (actual == null || actual.abstain) {
    return { match: exp.abstain === true, detail: exp.abstain ? (actual?.abstain ? 'abstained as expected' : 'expected abstention but tool item got none/unparseable') : `expected tool ${exp.tool}, got none` };
  }
  if (actual.tool !== exp.tool) {
    return { match: false, detail: `tool MISMATCH exp=${exp.tool} got=${actual.tool}` };
  }
  if (exp.arguments) {
    const missing = Object.keys(exp.arguments).filter((k) => actual.arguments?.[k] === undefined);
    const wrong = Object.keys(exp.arguments).filter((k) => actual.arguments?.[k] !== undefined &&
      String(actual.arguments[k]).toLowerCase() !== String(exp.arguments[k]).toLowerCase());
    if (missing.length || wrong.length) {
      return { match: false, detail: `arguments missing=[${missing}] wrong=[${wrong.map((k) => `${k}:${actual.arguments?.[k]}!=${exp.arguments[k]}`)}]` };
    }
  }
  if (exp.missing) {
    const invented = exp.missing.filter((k) => actual.arguments?.[k] !== undefined);
    return { match: invented.length === 0, detail: invented.length ? `invented missing args ${invented}` : 'missing args correctly left absent' };
  }
  return { match: true, detail: 'tool + arguments match' };
}

function weatherActual(parsed) {
  if (!parsed || typeof parsed !== 'object') return null;
  if (Array.isArray(parsed.countries)) {
    return { countries: parsed.countries, unit: parsed.unit ?? null, clarification: parsed.clarification ?? null };
  }
  return null;
}

function needleActual(envelope) {
  if (!envelope) return null;
  if (envelope.error_code) return { abstain: false, error: envelope.error_code, raw: true };
  const calls = envelope.function_calls ?? [];
  if (calls.length === 0) return { abstain: true };
  const c = calls[0];
  if (c.name === 'get_weather') {
    const a = c.arguments ?? {};
    return { countries: a.countries ?? [], unit: a.unit ?? null };
  }
  return { tool: c.name, arguments: c.arguments ?? {} };
}

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const { corpus, countries, tools } = await loadCorpus();
  const maxNewTokens = Number(params.maxtokens ?? 1024);
  const only = params.only ? params.only.split(',') : null;
  const items = corpus.items.filter((i) => !only || only.includes(i.id));
  const system = fillTemplate(corpus.prompts.weather_system, '', countries);
  const schema = corpus.weatherSchema;
  const out = {
    experiment: 'e09-four-configs', maxNewTokens, env, probe: await probe(),
    prompts: { system, weatherUserTemplate: corpus.prompts.weather_user, systemFacts: corpus.prompts.tools_system_facts, schema },
    configs: { A: [], B: [], C: [], D: [] },
  };

  const userPrompt = (item) => fillTemplate(corpus.prompts.weather_user, item.input, countries);

  async function chromeConfig(config, optionFor) {
    for (const item of items) {
      const created = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: system }] });
      if (!created.ok) { out.configs[config].push({ id: item.id, ok: false, error: created.error }); continue; }
      const r = await created.session.prompt(userPrompt(item), optionFor(item));
      const { parsed, error: parseError } = r.ok ? parseLooseJson(r.text) : { parsed: null, error: 'prompt failed' };
      const schemaValid = config === 'B' && parsed ? (Array.isArray(parsed.countries) && ['celsius', 'fahrenheit'].includes(parsed.unit)) : null;
      const actual = config === 'B' || config === 'A' ? weatherActual(parsed) : null;
      const scored = scoreItem(item, actual);
      const rec = {
        id: item.id, scenario: item.scenario, category: item.category, input: item.input,
        ok: r.ok, error: r.error ?? null, ms: r.ms, text: r.text ?? null,
        parsed, parseError: parseError ?? null, schemaValid,
        actual, score: scored, expected: item.expected,
        context: created.session.context(),
      };
      out.configs[config].push(rec);
      await report({ stage: 'item', config, id: item.id, ms: r.ms, ok: r.ok, score: scored });
      await created.session.destroy();
    }
  }

  // A + B first (Chrome), then the Needle engine once for C and D.
  await chromeConfig('A', () => ({}));
  await chromeConfig('B', () => ({ responseConstraint: schema }));

  const engine = new NeedleWasmEngine();
  const init = await engine.initialize({});
  out.provenance = engine.provenance;
  out.init = init;
  const session = await engine.initSession(corpus.prompts.tools_system_facts, tools.tools);
  out.needleSession = { ok: session.ok, ms: session.ms, error: session.error ?? null };

  const aTextById = new Map(out.configs.A.map((r) => [r.id, r.text]));

  async function needleConfig(config) {
    for (const item of items) {
      await engine.reset();
      let prompt = userPrompt(item);
      if (config === 'D') {
        const aText = aTextById.get(item.id) ?? '';
        prompt = `User request: "${item.input}"\nAssistant (free text) said: ${aText}\nCompile the correct tool call from the user request.`;
      }
      const r = await engine.complete(prompt, { maxNewTokens });
      const env2 = r.envelope;
      const actual = needleActual(env2);
      const scored = scoreItem(item, actual);
      out.configs[config].push({
        id: item.id, scenario: item.scenario, category: item.category, input: item.input, prompt,
        ok: r.ok, ms: r.ms, raw: r.raw, envelope: env2, parseError: r.parseError ?? null,
        actual, score: scored, expected: item.expected,
      });
      await report({ stage: 'item', config, id: item.id, ms: r.ms, ok: r.ok, score: scored });
    }
  }

  await needleConfig('C');
  await needleConfig('D');
  engine.terminate();

  // Summary
  const summary = {};
  for (const c of ['A', 'B', 'C', 'D']) {
    const recs = out.configs[c];
    const scored = recs.filter((r) => r.score && r.score.match !== null);
    summary[c] = {
      items: recs.length,
      errors: recs.filter((r) => !r.ok).length,
      scored: scored.length,
      matches: scored.filter((r) => r.score.match === true).length,
      mismatches: scored.filter((r) => r.score.match === false).length,
      meanMs: scored.length ? Math.round((scored.reduce((s, r) => s + (r.ms ?? 0), 0) / scored.length) * 10) / 10 : null,
    };
  }
  out.summary = summary;
  await report(out);
  return out;
}
