// R-02 — Chrome Prompt API structured-output contract (D-01 reconciliation).
// Empirically determines, on Chrome 158 via CDP, which option actually enforces
// a JSON Schema: responseConstraint vs responseJSONSchema, at prompt() time
// and create() time, plus streaming, omitResponseConstraintInput, unknown
// options and invalid schema values. Real LanguageModel only; no mocking.
import { probe, createSession } from '/harness/lib/chrome-ai.js';
import { captureEnvironment } from '/harness/lib/common.js';
import { validate } from '../lib/schema.js';

const boolSchema = {
  type: 'object',
  properties: { answer: { type: 'boolean' }, detail: { type: 'string' } },
  required: ['answer'],
  additionalProperties: false,
};
const stringSchema = { type: 'string' };

// Prompt deliberately asks for prose so enforcement is visible in the output.
const contradictBool = 'Explain in one full sentence whether the sky is blue on a clear day.';

function summarize(r, schema) {
  const out = { ok: r.ok, error: r.error ?? null, ms: r.ms, chunks: r.chunks ?? null };
  if (r.ok) {
    out.text = r.text;
    out.startsWithJson = /^\s*[[{"\d tfn-]/.test(r.text);
    try {
      out.parsed = JSON.parse(r.text);
      out.jsonParses = true;
    } catch (err) {
      out.jsonParses = false;
      out.parseError = String(err);
    }
    if (schema && out.jsonParses) out.validation = validate(schema, out.parsed);
  }
  return out;
}

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const out = { experiment: 'r02-chrome-contract', env, surface: await probe(), perCall: [], createTime: [] };

  const s1 = await createSession({ temperature: 0, topK: 1 });
  if (!s1.ok) { out.fatal = `session create failed: ${s1.error}`; await report(out); return out; }
  out.sessionCreateMs = s1.createMs;
  const sess = s1.session;

  const perCall = [
    ['baseline-no-options', 'Reply with exactly: pong', {}, null],
    ['responseConstraint-bool-vs-sentence', contradictBool, { responseConstraint: boolSchema }, boolSchema],
    ['responseJSONSchema-bool-vs-sentence', contradictBool, { responseJSONSchema: boolSchema }, boolSchema],
    ['both-options-same-schema', contradictBool, { responseConstraint: boolSchema, responseJSONSchema: boolSchema }, boolSchema],
    ['responseConstraint-string-vs-number', 'Reply with the bare number 42 and nothing else.', { responseConstraint: stringSchema }, stringSchema],
    ['responseConstraint-omitInput', contradictBool, { responseConstraint: boolSchema, omitResponseConstraintInput: true }, boolSchema],
    ['unknown-option', 'Reply with exactly: pong', { bogusOption: 123 }, null],
    ['invalid-constraint-string', 'Reply pong', { responseConstraint: 'nope' }, null],
    ['invalid-constraint-bool-true', 'Reply pong', { responseConstraint: true }, null],
    ['invalid-constraint-type-wat', 'Reply pong', { responseConstraint: { type: 'wat' } }, null],
    ['empty-schema-object', 'Reply pong', { responseConstraint: {} }, null],
    ['circular-schema', 'Reply pong', (() => { const s = {}; s.self = s; return { responseConstraint: s }; })(), null],
  ];
  const safeOpts = (o) => {
    try { return JSON.parse(JSON.stringify(o)); } catch { return '<unserializable opts>'; }
  };
  for (const [label, input, opts, schema] of perCall) {
    const r = await sess.prompt(input, opts);
    out.perCall.push({ label, input, opts: safeOpts(opts), ...summarize(r, schema), context: sess.context() });
    await report({ stage: 'perCall', label, ok: r.ok, error: r.error ?? null, ms: r.ms });
  }

  const streamR = await sess.promptStreaming(contradictBool, { responseConstraint: boolSchema });
  out.perCall.push({ label: 'streaming-responseConstraint', input: contradictBool, opts: { responseConstraint: '<boolSchema>' }, ...summarize(streamR, boolSchema), context: sess.context() });
  await report({ stage: 'perCall', label: 'streaming-responseConstraint', ok: streamR.ok });
  const streamJs = await sess.promptStreaming(contradictBool, { responseJSONSchema: boolSchema });
  out.perCall.push({ label: 'streaming-responseJSONSchema', input: contradictBool, opts: { responseJSONSchema: '<boolSchema>' }, ...summarize(streamJs, boolSchema), context: sess.context() });
  await report({ stage: 'perCall', label: 'streaming-responseJSONSchema', ok: streamJs.ok });
  await sess.destroy();

  const createCases = [
    ['create-responseConstraint', { responseConstraint: boolSchema, temperature: 0, topK: 1 }, boolSchema],
    ['create-responseJSONSchema', { responseJSONSchema: boolSchema, temperature: 0, topK: 1 }, boolSchema],
    ['create-samplingMode-web', { samplingMode: 'most-predictable' }, null],
  ];
  for (const [label, createOpts, schema] of createCases) {
    const c = await createSession(createOpts);
    if (!c.ok) {
      out.createTime.push({ label, createOpts: safeOpts(createOpts), createError: c.error });
      await report({ stage: 'createTime', label, createError: c.error });
      continue;
    }
    const r = await c.session.prompt(contradictBool, {});
    out.createTime.push({ label, createOpts: safeOpts(createOpts), createMs: c.createMs, ...summarize(r, schema), context: c.session.context() });
    await report({ stage: 'createTime', label, ok: r.ok });
    await c.session.destroy();
  }

  // measureContextUsage with and without the constraint (doc: constraint counts
  // against the context window unless omitResponseConstraintInput is set).
  const s2 = await createSession({ temperature: 0, topK: 1 });
  if (s2.ok) {
    const m1 = await s2.session.measureContextUsage(contradictBool);
    const m2 = await s2.session.measureContextUsage(contradictBool); // second call to see accumulation semantics
    let mSchema = null;
    try {
      mSchema = { ok: true, usage: await s2.session.raw.measureContextUsage(contradictBool, { responseConstraint: boolSchema }) };
    } catch (err) {
      mSchema = { ok: false, error: `${err.name}: ${err.message}` };
    }
    let mOmit = null;
    try {
      mOmit = { ok: true, usage: await s2.session.raw.measureContextUsage(contradictBool, { responseConstraint: boolSchema, omitResponseConstraintInput: true }) };
    } catch (err) {
      mOmit = { ok: false, error: `${err.name}: ${err.message}` };
    }
    out.measureContextUsage = { plain: m1, plainAgain: m2, withConstraint: mSchema, withConstraintOmitted: mOmit };
    await s2.session.destroy();
  }

  await report(out);
  return out;
}
