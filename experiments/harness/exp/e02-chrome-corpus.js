// E-01/E-03/E-04 (raw JS portion): run the shared corpus through Chrome AI in
// configuration A (free text) and B (schema-constrained via responseConstraint),
// with a fresh session per item to avoid conversation-history contamination.
// Captures raw text, latency, context usage and errors. Also attempts bounded
// reproduction of the owner-observed kErrorUnknown under schema constraints by
// repeating structured prompts on one long-lived session.
import { probe, createSession } from '../lib/chrome-ai.js';
import { captureEnvironment, loadCorpus, fillTemplate, postResult } from '../lib/common.js';

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const { corpus, countries } = await loadCorpus();
  const repetitions = Number(params.reps ?? 1);
  const out = { experiment: 'e02-chrome-corpus', env, probe: await probe(), configs: {} };

  const system = fillTemplate(corpus.prompts.weather_system, '', countries);
  const schema = corpus.weatherSchema;

  async function runConfig(config, optionFor) {
    const items = [];
    for (const item of corpus.items) {
      for (let rep = 0; rep < repetitions; rep++) {
        const created = await createSession({
          temperature: 0,
          topK: 1,
          initialPrompts: [{ role: 'system', content: system }],
        });
        if (!created.ok) {
          items.push({ id: item.id, rep, ok: false, error: created.error });
          continue;
        }
        const user = fillTemplate(corpus.prompts.weather_user, item.input, countries);
        const opts = optionFor(item);
        const r = await created.session.prompt(user, opts);
        let parsed = null, schemaValid = null, parseError = null;
        if (r.ok && config === 'B') {
          try {
            parsed = JSON.parse(r.text);
            schemaValid = typeof parsed === 'object' && parsed !== null &&
              Array.isArray(parsed.countries) &&
              (parsed.unit === 'celsius' || parsed.unit === 'fahrenheit');
          } catch (err) {
            parseError = String(err);
            schemaValid = false;
          }
        }
        items.push({
          id: item.id, rep, scenario: item.scenario, category: item.category,
          input: item.input, prompt: user, config,
          ok: r.ok, error: r.error ?? null, ms: r.ms, text: r.text ?? null,
          parsed, schemaValid, parseError,
          context: created.session.context(),
          expected: item.expected,
        });
        await report({ stage: 'item', config, id: item.id, rep, ms: r.ms, ok: r.ok });
        await created.session.destroy();
      }
    }
    return items;
  }

  out.configs.A = await runConfig('A', () => ({}));
  out.configs.B = await runConfig('B', () => ({ responseConstraint: schema }));

  // E-04: long-lived session under schema constraints, bounded attempts at
  // reproducing the owner-observed kErrorUnknown (no root cause claimed).
  const longLived = await createSession({
    temperature: 0, topK: 1,
    initialPrompts: [{ role: 'system', content: system }],
  });
  const kErrorRuns = [];
  if (longLived.ok) {
    const s = longLived.session;
    for (let i = 0; i < 12; i++) {
      const item = corpus.items[i % corpus.items.length];
      const user = fillTemplate(corpus.prompts.weather_user, item.input, countries);
      const r = await s.prompt(user, { responseConstraint: schema });
      kErrorRuns.push({ i, id: item.id, ok: r.ok, error: r.error ?? null, ms: r.ms, text: r.text?.slice(0, 200) ?? null });
      if (r.error && /kErrorUnknown|UnknownError/i.test(r.error)) {
        kErrorRuns[kErrorRuns.length - 1].kErrorUnknown = true;
      }
      await report({ stage: 'kerror-probe', i, ok: r.ok, error: r.error ?? null });
    }
    out.lifecycle = { longLivedContext: s.context(), kErrorRuns, kErrorUnknownSeen: kErrorRuns.some((x) => x.kErrorUnknown) };
    await s.destroy();
  } else {
    out.lifecycle = { error: longLived.error };
  }

  await report(out);
  return out;
}
