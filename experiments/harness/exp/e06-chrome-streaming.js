// E-06: Chrome AI latency split + streaming behaviour + context accounting.
// Fresh sessions per measurement (methodology rule). Measures: session create,
// non-streaming prompt, streaming prompt with time-to-first-chunk and per-chunk
// deltas, measureContextUsage, append() growth, clone() context carry-over.
import { probe, createSession } from '../lib/chrome-ai.js';
import { captureEnvironment, loadCorpus, fillTemplate } from '../lib/common.js';

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const { corpus, countries } = await loadCorpus();
  const system = fillTemplate(corpus.prompts.weather_system, '', countries);
  const input = fillTemplate(corpus.prompts.weather_user, 'Weather in Hungary, Austria and the Philippines.', countries);
  const out = { experiment: 'e06-chrome-streaming', env, probe: await probe(), measurements: {} };

  // 1) create latency (first session includes any lazy init)
  const c1 = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: system }] });
  out.measurements.createFirstMs = c1.createMs;
  const c2 = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: system }] });
  out.measurements.createSecondMs = c2.createMs;

  // 2) non-streaming prompt
  const r1 = await c1.session.prompt(input);
  out.measurements.plainPrompt = { ok: r1.ok, ms: r1.ms, textLen: r1.text?.length ?? null, error: r1.error ?? null, context: c1.session.context() };

  // 3) measureContextUsage for the same input on a fresh session
  const c3 = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: system }] });
  const mu = await c3.session.measureContextUsage(input);
  out.measurements.measureContextUsage = mu;
  out.measurements.contextBeforePrompt = c3.session.context();

  // 4) streaming: TTFB + per-chunk deltas + total
  const c4 = await createSession({ temperature: 0, topK: 1, initialPrompts: [{ role: 'system', content: system }] });
  const t0 = performance.now();
  const stream = c4.session.raw.promptStreaming(input);
  const chunks = [];
  let firstChunkMs = null;
  let total = '';
  for await (const chunk of stream) {
    const t = performance.now() - t0;
    if (firstChunkMs === null) firstChunkMs = Math.round(t * 100) / 100;
    chunks.push({ atMs: Math.round(t * 100) / 100, len: chunk.length });
    total += chunk;
  }
  const totalMs = Math.round((performance.now() - t0) * 100) / 100;
  out.measurements.streaming = {
    ok: true, ttfbMs: firstChunkMs, totalMs, chunkCount: chunks.length,
    firstChunks: chunks.slice(0, 8), lastChunk: chunks[chunks.length - 1],
    textLen: total.length, context: c4.session.context(),
    matchesPlainText: total === r1.text,
  };

  // 5) append() grows context
  const longText = 'Remember the code phrase BLUE-17. '.repeat(500);
  const app = await c3.session.raw.append(longText).then(() => ({ ok: true })).catch((e) => ({ ok: false, error: `${e.name}: ${e.message}` }));
  out.measurements.append = { ...app, contextAfterAppend: c3.session.context() };

  // 6) clone carries context
  const cl = await c3.session.clone();
  out.measurements.clone = { ok: cl.ok, error: cl.error ?? null, contextAfterClone: cl.ok ? cl.session.context() : null };

  await c1.session.destroy(); await c2.session.destroy(); await c3.session.destroy(); await c4.session.destroy();
  await report(out);
  return out;
}
