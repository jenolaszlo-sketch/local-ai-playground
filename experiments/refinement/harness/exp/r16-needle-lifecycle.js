// R-16 — independent init / resource lifecycle of the Needle WASM engine:
// boot -> init -> complete -> reset -> complete (post-reset semantics) ->
// re-init without reset -> complete -> init with empty tool list -> complete
// -> terminate -> call-after-terminate -> full re-boot -> init -> complete.
// Records rc/ms/error at every step so adapter lifecycle code can rely on it.
import { NeedleWasmEngine } from '/harness/lib/needle-wasm.js';
import { captureEnvironment } from '/harness/lib/common.js';

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const [tools, corpus] = await Promise.all([
    fetch('/refinement/corpus/refined-tools.json').then((r) => r.json()),
    fetch('/refinement/corpus/refined-corpus.json').then((r) => r.json()),
  ]);
  const out = { experiment: 'r16-needle-lifecycle', env, steps: [] };
  const input = corpus.prompts.user.replaceAll('__INPUT__', 'Find a hotel in Budapest for two adults for three nights');
  const note = (label, extra) => { const s = { label, ...extra }; out.steps.push(s); report({ stage: label, ...extra }); return s; };

  const engine = new NeedleWasmEngine();
  const boot1 = await engine.initialize({});
  out.boot1 = boot1;
  note('boot-1', { bootMs: boot1.bootMs, loadMs: boot1.loadMs, loadRc: boot1.load.rc });

  const s1 = await engine.initSession(corpus.prompts.tools_system_facts, tools.tools);
  note('init-1', { rc: s1.rc, ms: s1.ms, ok: s1.ok, error: s1.error ?? null });

  const c1 = await engine.complete(input, { maxNewTokens: 256 });
  note('complete-1', { rc: c1.rc, ms: c1.ms, ok: c1.ok, conf: c1.envelope?.confidence ?? null });

  await engine.reset();
  const c2 = await engine.complete(input, { maxNewTokens: 256 });
  note('complete-after-reset', { rc: c2.rc, ms: c2.ms, ok: c2.ok, conf: c2.envelope?.confidence ?? null, sameAsFirst: c1.raw === c2.raw });

  // re-init without reset: does state carry over?
  const s2 = await engine.initSession('Different facts: year 2030.', tools.tools);
  note('reinit-without-reset', { rc: s2.rc, ok: s2.ok, error: s2.error ?? null, ms: s2.ms });
  const c3 = await engine.complete(input, { maxNewTokens: 256 });
  note('complete-after-reinit', { rc: c3.rc, ms: c3.ms, ok: c3.ok, conf: c3.envelope?.confidence ?? null, sameAsFirst: c1.raw === c3.raw });

  // empty tool list
  await engine.reset();
  const s3 = await engine.initSession(corpus.prompts.tools_system_facts, []);
  note('init-empty-tools', { rc: s3.rc, ok: s3.ok, error: s3.error ?? null });
  const c4 = await engine.complete(input, { maxNewTokens: 256 });
  note('complete-empty-tools', { rc: c4.rc, ms: c4.ms, ok: c4.ok, raw: c4.raw ?? null, conf: c4.envelope?.confidence ?? null });

  // bad tools json
  await engine.reset();
  try {
    const r = await engine.initSession(null, [{ name: 42 }]);
    note('init-bad-tools', { rc: r.rc, ok: r.ok, error: r.error ?? null });
  } catch (err) {
    note('init-bad-tools-threw', { error: String(err).slice(0, 200) });
  }

  engine.terminate();
  let afterTerm = null;
  try { afterTerm = await engine.complete(input, { maxNewTokens: 64 }); }
  catch (err) { afterTerm = { threw: String(err).slice(0, 200) }; }
  note('complete-after-terminate', { result: afterTerm && afterTerm.threw ? afterTerm.threw : `ok=${afterTerm.ok} rc=${afterTerm.rc}` });

  // full re-boot in the same page
  const engine2 = new NeedleWasmEngine();
  const boot2 = await engine2.initialize({});
  out.boot2 = boot2;
  note('boot-2', { bootMs: boot2.bootMs, loadMs: boot2.loadMs, loadRc: boot2.load.rc });
  const s4 = await engine2.initSession(corpus.prompts.tools_system_facts, tools.tools);
  const c5 = await engine2.complete(input, { maxNewTokens: 256 });
  note('complete-after-reboot', { initRc: s4.rc, rc: c5.rc, ms: c5.ms, ok: c5.ok, conf: c5.envelope?.confidence ?? null, sameAsFirst: c1.raw === c5.raw });
  engine2.terminate();

  await report(out);
  return out;
}
