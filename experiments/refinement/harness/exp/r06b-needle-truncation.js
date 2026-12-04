// R-06b — Needle truncation semantics disambiguation (D-03/D-06).
// Distinguishes prompt-side vs output-side truncation via the envelope
// error_code and rc-vs-budget relationship:
//  - output-heavy request at small vs large budget (rc == budget? error_code?)
//  - prompt longer than the 8192 context (error_code, rc)
//  - budget exactly at the boundary
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';
import { captureEnvironment, loadCorpus, fillTemplate, catalogueText } from '/harness/lib/common.js';

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const { corpus, countries, tools } = await loadCorpus();
  const out = { experiment: 'r06b-needle-truncation', env };

  const engine = new NeedleWasmEngine();
  await engine.initialize({});
  out.provenance = engine.provenance;

  const cat = catalogueText(countries);
  const system = corpus.prompts.weather_system.replace('__CATALOGUE__', cat);
  const session = await engine.initSession(system, tools.tools);
  out.session = { ok: session.ok, rc: session.rc, ms: session.ms };
  if (!session.ok) { out.fatal = session.error; engine.terminate(); await report(out); return out; }

  const allCountries = countries.countries.map((c) => c.iso).join(', ');
  const heavyInput = fillTemplate(corpus.prompts.weather_user, `Weather for all of these countries: ${allCountries}.`, countries);
  out.heavyInputChars = heavyInput.length;

  out.cases = [];
  async function probe(label, input, maxNewTokens, systemOverride) {
    if (systemOverride !== undefined) {
      await engine.reset();
      const re = await engine.initSession(systemOverride, tools.tools);
      out[label + '.init'] = { rc: re.rc, ok: re.ok, error: re.error ?? null };
    } else {
      await engine.reset();
    }
    const r = await engine.complete(input, { maxNewTokens, outCapacity: 65536 });
    let parses = null, parseErr = null;
    if (r.ok && r.raw) { try { JSON.parse(r.raw); parses = true; } catch (e) { parses = false; parseErr = String(e).slice(0, 80); } }
    const rec = {
      label, maxNewTokens, ok: r.ok, rc: r.rc ?? null, rcEqualsBudget: r.ok && r.rc === maxNewTokens,
      rawLen: r.raw ? r.raw.length : null, error: r.error ?? null, ms: r.ms,
      envelopeError: r.envelope?.error_code ?? null,
      confidence: r.envelope?.confidence ?? null,
      jsonParses: parses, parseErr,
      rawTail: r.raw ? r.raw.slice(-100) : null,
    };
    out.cases.push(rec);
    await report({ stage: 'case', label, rc: rec.rc, err: rec.envelopeError, ms: r.ms });
    return rec;
  }

  // output-side: heavy multi-country request at small vs large budget
  await probe('heavy-budget-256', heavyInput, 256);
  await probe('heavy-budget-1024', heavyInput, 1024);
  await probe('heavy-budget-4096', heavyInput, 4096);
  // single-country control
  const single = fillTemplate(corpus.prompts.weather_user, 'Weather in Hungary.', countries);
  await probe('single-budget-256', single, 256);
  await probe('single-budget-64', single, 64);
  await probe('single-budget-62', single, 62);
  await probe('single-budget-61', single, 61);
  // prompt-side: system prompt far beyond 8192 tokens
  const bigSystem = system + '\n' + cat.repeat(30);
  await probe('huge-prompt-budget-256', single, 256, bigSystem);
  out.bigSystemChars = bigSystem.length;

  engine.terminate();
  await report(out);
  return out;
}
