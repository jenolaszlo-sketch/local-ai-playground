// E-01 / D-01: establish the actual Prompt API surface on the target browser
// (Chrome 158.0.8127.88, Windows x64) and exercise session lifecycle.
// Genuine model execution only; every observation is recorded, including
// failures. Distinguishes documented vs experimentally verified behaviour.
import { probe, createSession } from '../lib/chrome-ai.js';
import { captureEnvironment, postResult, timed } from '../lib/common.js';

export default async function run({ report }) {
  const env = await captureEnvironment();
  const out = { experiment: 'e01-chrome-capabilities', env, probe: await probe(), lifecycle: {} };

  // --- availability / download lifecycle -------------------------------------
  out.probe.availabilityRecheck = await LanguageModel.availability();

  // --- session creation with parameter overrides -------------------------------
  const attempts = {};
  for (const opts of [
    {},
    { temperature: 0, topK: 1 },
    { initialPrompts: [{ role: 'system', content: 'You are terse.' }] },
  ]) {
    const key = JSON.stringify(opts);
    const r = await createSession(opts, { label: key });
    attempts[key] = r.ok
      ? { ok: true, createMs: r.createMs, context: r.session.context() }
      : { ok: false, error: r.error, createMs: r.createMs };
    if (r.ok) await r.session.destroy();
  }
  out.lifecycle.parameterAttempts = attempts;

  // --- genuine inference + context reporting -----------------------------------
  const created = await createSession({ initialPrompts: [{ role: 'system', content: 'You are terse. Answer in one short sentence.' }] });
  if (!created.ok) {
    out.lifecycle.error = created.error;
    await report(out);
    return out;
  }
  const s = created.session;
  const p1 = await s.prompt('What is the capital of Hungary?');
  out.lifecycle.firstPrompt = { ...p1, contextAfter: s.context() };
  const p2 = await s.prompt('And what is its population, approximately?');
  out.lifecycle.secondPrompt = { ...p2, contextAfter: s.context() };

  // --- streaming ---------------------------------------------------------------
  out.lifecycle.streaming = await s.promptStreaming('Count from 1 to 5, one number per line.');

  // --- cloning -------------------------------------------------------------------
  const clone = await s.clone();
  out.lifecycle.clone = clone.ok
    ? { ok: true, promptOnClone: await clone.session.prompt('Repeat the last thing you said, briefly.'), context: clone.session.context() }
    : clone;

  // --- structured output (schema-constrained) ------------------------------------
  const schema = {
    type: 'object',
    properties: {
      countries: { type: 'array', items: { type: 'string', pattern: '^[A-Z]{2}$' } },
      unit: { type: 'string', enum: ['celsius', 'fahrenheit'] },
    },
    required: ['countries', 'unit'],
    additionalProperties: false,
  };
  const structuredAttempts = {};
  for (const [key, opt] of [
    ['responseConstraint', { responseConstraint: schema }],
    ['responseJSONSchema', { responseJSONSchema: schema }],
  ]) {
    const fresh = await createSession({});
    if (!fresh.ok) { structuredAttempts[key] = fresh; continue; }
    const r = await fresh.session.prompt('Weather in Hungary and Austria.', opt);
    let parsed = null, valid = null;
    if (r.ok) {
      try {
        parsed = JSON.parse(r.text);
        valid = Array.isArray(parsed.countries) && ['celsius', 'fahrenheit'].includes(parsed.unit);
      } catch { valid = false; }
    }
    structuredAttempts[key] = { ok: r.ok, error: r.error ?? null, ms: r.ms, text: r.text ?? null, parsed, schemaValid: valid };
    await fresh.session.destroy();
  }
  out.lifecycle.structuredAttempts = structuredAttempts;

  // --- error recovery: prompt after destroy, invalid option ----------------------
  await s.destroy();
  out.lifecycle.promptAfterDestroy = await s.prompt('Are you still there?');
  const badOpt = await createSession({ temperature: 999 }).then(async (r) => {
    if (r.ok) { const x = await r.session.prompt('hi'); await r.session.destroy(); return { ok: true, prompt: x }; }
    return r;
  });
  out.lifecycle.outOfRangeTemperature = badOpt;

  // --- cancellation via AbortSignal ------------------------------------------------
  const c = await createSession({});
  const ac = new AbortController();
  const cancelPromise = c.session.raw.prompt('Write a very long essay about the history of computing, at least 2000 words.', { signal: ac.signal })
    .then((t) => ({ ok: true, text: t }))
    .catch((e) => ({ ok: false, error: `${e.name}: ${e.message}` }));
  setTimeout(() => ac.abort(), 300);
  out.lifecycle.cancellation = { ...(await cancelPromise), abortedAfterMs: 300 };
  await c.session.destroy();

  await report(out);
  return out;
}
