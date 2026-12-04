// R-05 — Chrome Prompt API session lifecycle + bounded kErrorUnknown recovery.
// Covers: create cost, context growth via append(), oncontextoverflow,
// measureContextUsage on oversized input, clone(), destroy() and
// use-after-destroy errors, and a bounded hunt for the owner-observed
// kErrorUnknown on one long-lived schema-constrained session, with recovery
// probes (same-session retry, then fresh session). Real LanguageModel only.
import { probe, createSession } from '/harness/lib/chrome-ai.js';
import { captureEnvironment, loadCorpus, fillTemplate } from '/harness/lib/common.js';

const FILLER = 'The quick brown fox jumps over the lazy dog near the riverbank. '.repeat(150);

export default async function run({ params, report }) {
  const longPrompts = Number(params.longPrompts ?? 20);
  const env = await captureEnvironment();
  const out = { experiment: 'r05-chrome-lifecycle', env, surface: await probe() };

  // --- lifecycle on one session: create, append growth, overflow, clone, destroy
  const created = await createSession({ temperature: 0, topK: 1 });
  if (!created.ok) { out.fatal = created.error; await report(out); return out; }
  out.createMs = created.createMs;
  const s = created.session;
  const overflowEvents = [];
  try { s.raw.oncontextoverflow = () => overflowEvents.push({ at: new Date().toISOString(), usage: s.raw.contextUsage }); } catch (err) { out.oncontextoverflowSetError = String(err); }

  out.appendGrowth = [];
  for (let i = 0; i < 8; i++) {
    let appendErr = null;
    try { await s.raw.append([{ role: 'user', content: FILLER }]); } catch (err) { appendErr = `${err.name}: ${err.message}`; }
    const ctx = s.context();
    out.appendGrowth.push({ i, appendError: appendErr, contextUsage: ctx.contextUsage, contextWindow: ctx.contextWindow, overflowEvents: overflowEvents.length });
    await report({ stage: 'append', i, usage: ctx.contextUsage, err: appendErr });
    if (appendErr || overflowEvents.length) break;
  }
  out.overflowEvents = overflowEvents;

  const overSized = await s.measureContextUsage(FILLER.repeat(200)); // far beyond 9216
  out.measureOversized = overSized;

  const p1 = await s.prompt('Reply with exactly: ok', {});
  out.promptAfterGrowth = { ok: p1.ok, error: p1.error ?? null, ms: p1.ms, text: p1.text ?? null, context: s.context() };

  const cl = await s.clone();
  out.clone = cl.ok ? { ok: true, cloneContext: cl.session.context() } : { ok: false, error: cl.error };
  if (cl.ok) {
    const cp = await cl.session.prompt('Reply with exactly: ok', {});
    out.clone.prompt = { ok: cp.ok, error: cp.error ?? null, text: cp.text ?? null };
    await cl.session.destroy();
  }

  await s.destroy();
  const afterDestroy = await s.prompt('Reply with exactly: ok', {});
  out.useAfterDestroy = { ok: afterDestroy.ok, error: afterDestroy.error ?? null };
  let destroyAgain = null;
  try { s.raw.destroy(); destroyAgain = { ok: true }; } catch (err) { destroyAgain = { ok: false, error: `${err.name}: ${err.message}` }; }
  out.destroyTwice = destroyAgain;

  // --- bounded kErrorUnknown hunt on one long-lived structured session
  const { corpus, countries } = await loadCorpus();
  const system = fillTemplate(corpus.prompts.weather_system, '', countries);
  const schema = corpus.weatherSchema;
  const long = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: system }] });
  out.kError = { createError: long.ok ? null : long.error, runs: [], kErrorUnknownSeen: false, recovery: null };
  if (long.ok) {
    const ls = long.session;
    for (let i = 0; i < longPrompts; i++) {
      const item = corpus.items[i % corpus.items.length];
      const user = fillTemplate(corpus.prompts.weather_user, item.input, countries);
      const r = await ls.prompt(user, { responseConstraint: schema });
      const rec = { i, id: item.id, ok: r.ok, error: r.error ?? null, ms: r.ms, len: r.text ? r.text.length : null };
      if (r.error && /kErrorUnknown|UnknownError/i.test(r.error)) { rec.kErrorUnknown = true; out.kError.kErrorUnknownSeen = true; }
      out.kError.runs.push(rec);
      await report({ stage: 'kerror', i, ok: r.ok, error: r.error ?? null });
      if (rec.kErrorUnknown) {
        // bounded recovery probes
        const retry = await ls.prompt(user, { responseConstraint: schema });
        out.kError.recovery = {
          sameSessionRetry: { ok: retry.ok, error: retry.error ?? null, ms: retry.ms },
          contextAtFailure: ls.context(),
        };
        const fresh = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: system }] });
        if (fresh.ok) {
          const fr = await fresh.session.prompt(user, { responseConstraint: schema });
          out.kError.recovery.freshSession = { ok: fr.ok, error: fr.error ?? null, ms: fr.ms, len: fr.text ? fr.text.length : null };
          await fresh.session.destroy();
        } else {
          out.kError.recovery.freshSession = { ok: false, error: fresh.error };
        }
        break;
      }
    }
    out.kError.finalContext = ls.context();
    await ls.destroy();
  }

  await report(out);
  return out;
}
