// laiChrome — JS interop surface for Chrome's built-in Prompt API (LanguageModel).
// Browser-specific only; called from C# via IJSRuntime. Session objects live in a
// handle map and are released through destroy(), so no JS session leaks.
window.laiChrome = (() => {
  const sessions = new Map();
  let nextHandle = 1;

  async function probe() {
    const lm = globalThis.LanguageModel;
    if (!lm) return { present: false, availability: null, staticMembers: null, prototypeMembers: null, error: 'LanguageModel is not defined (not Chrome, or API unavailable)' };
    let availability = null;
    try { availability = await lm.availability(); } catch (e) { availability = `${e.name}: ${e.message}`; }
    return {
      present: true,
      availability,
      staticMembers: Object.getOwnPropertyNames(lm),
      prototypeMembers: Object.getOwnPropertyNames(lm.prototype ?? {}),
      error: null,
    };
  }

  // REFINE-01 (R-02): availability() accepts the same options used for prompting;
  // exposed separately so the UI can show availability for the exact configuration.
  async function availability(options) {
    const lm = globalThis.LanguageModel;
    if (!lm) return 'unavailable: LanguageModel is not defined';
    try { return await lm.availability(options ?? {}); }
    catch (e) { return `${e.name}: ${e.message}`; }
  }

  async function create(opts) {
    const t0 = performance.now();
    try {
      const options = {};
      if (opts && opts.temperature !== null && opts.temperature !== undefined) options.temperature = opts.temperature;
      if (opts && opts.topK !== null && opts.topK !== undefined) options.topK = opts.topK;
      if (opts && opts.systemPrompt) options.initialPrompts = [{ role: 'system', content: opts.systemPrompt }];
      const session = await LanguageModel.create(options);
      const handle = nextHandle++;
      sessions.set(handle, session);
      return { ok: true, handle, createMs: Math.round((performance.now() - t0) * 100) / 100, error: null };
    } catch (e) {
      return { ok: false, handle: 0, createMs: Math.round((performance.now() - t0) * 100) / 100, error: `${e.name}: ${e.message}` };
    }
  }

  async function prompt(handle, input, options) {
    const s = sessions.get(handle);
    if (!s) return { ok: false, text: null, ms: 0, chunks: 0, error: 'unknown session handle' };
    const t0 = performance.now();
    try {
      const text = await s.prompt(input, options ?? {});
      return { ok: true, text, ms: Math.round((performance.now() - t0) * 100) / 100, chunks: 0, error: null };
    } catch (e) {
      return { ok: false, text: null, ms: Math.round((performance.now() - t0) * 100) / 100, chunks: 0, error: `${e.name}: ${e.message}` };
    }
  }

  async function promptStream(handle, input, options, callback) {
    const s = sessions.get(handle);
    if (!s) return { ok: false, text: null, ms: 0, chunks: 0, error: 'unknown session handle' };
    const t0 = performance.now();
    try {
      const stream = s.promptStreaming(input, options ?? {});
      let text = '';
      let chunks = 0;
      for await (const chunk of stream) {
        chunks++;
        text += chunk;
        await callback.invokeMethodAsync('OnChunk', chunk);
      }
      return { ok: true, text, ms: Math.round((performance.now() - t0) * 100) / 100, chunks, error: null };
    } catch (e) {
      return { ok: false, text: null, ms: Math.round((performance.now() - t0) * 100) / 100, chunks, error: `${e.name}: ${e.message}` };
    }
  }

  function context(handle) {
    const s = sessions.get(handle);
    if (!s) return { contextUsage: null, contextWindow: null };
    return { contextUsage: s.contextUsage ?? null, contextWindow: s.contextWindow ?? null };
  }

  async function measureContextUsage(handle, input, options) {
    const s = sessions.get(handle);
    if (!s || typeof s.measureContextUsage !== 'function') return null;
    // REFINE-01 (R-02): the constraint option is accepted here too; on Chrome 158
    // the measured usage did not include the schema, so callers should not rely on it.
    return await s.measureContextUsage(input, options ?? undefined);
  }

  async function clone(handle) {
    const s = sessions.get(handle);
    if (!s) return { ok: false, handle: 0, error: 'unknown session handle' };
    try {
      const c = await s.clone();
      const h = nextHandle++;
      sessions.set(h, c);
      return { ok: true, handle: h, error: null };
    } catch (e) {
      return { ok: false, handle: 0, error: `${e.name}: ${e.message}` };
    }
  }

  function destroy(handle) {
    const s = sessions.get(handle);
    if (s) { try { s.destroy(); } catch { /* already destroyed */ } sessions.delete(handle); }
  }

  return { probe, availability, create, prompt, promptStream, context, measureContextUsage, clone, destroy };
})();
