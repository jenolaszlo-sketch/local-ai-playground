// laiChrome — JS interop surface for Chrome's built-in Prompt API (LanguageModel).
// Browser-specific only; called from C# via IJSRuntime. Session objects live in a
// handle map and are released through destroy(), so no JS session leaks.
// Each in-flight prompt owns an AbortController: abort(handle) rejects it with
// AbortError (FEAS-01 E-01 observed), and the session stays usable.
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
      sessions.set(handle, { session, controller: null });
      return { ok: true, handle, createMs: round(performance.now() - t0), error: null };
    } catch (e) {
      return { ok: false, handle: 0, createMs: round(performance.now() - t0), error: `${e.name}: ${e.message}` };
    }
  }

  function round(ms) { return Math.round(ms * 100) / 100; }

  async function prompt(handle, input, options) {
    const entry = sessions.get(handle);
    if (!entry) return { ok: false, text: null, ms: 0, chunks: 0, error: 'unknown session handle' };
    const t0 = performance.now();
    const controller = new AbortController();
    entry.controller = controller;
    try {
      const text = await entry.session.prompt(input, { ...(options ?? {}), signal: controller.signal });
      return { ok: true, text, ms: round(performance.now() - t0), chunks: 0, error: null };
    } catch (e) {
      return { ok: false, text: null, ms: round(performance.now() - t0), chunks: 0, error: `${e.name}: ${e.message}` };
    } finally {
      if (entry.controller === controller) entry.controller = null;
    }
  }

  async function promptStream(handle, input, options, callback) {
    const entry = sessions.get(handle);
    if (!entry) return { ok: false, text: null, ms: 0, chunks: 0, error: 'unknown session handle' };
    const t0 = performance.now();
    const controller = new AbortController();
    entry.controller = controller;
    try {
      const stream = entry.session.promptStreaming(input, { ...(options ?? {}), signal: controller.signal });
      let text = '';
      let chunks = 0;
      for await (const chunk of stream) {
        chunks++;
        text += chunk;
        await callback.invokeMethodAsync('OnChunk', chunk);
      }
      return { ok: true, text, ms: round(performance.now() - t0), chunks, error: null };
    } catch (e) {
      return { ok: false, text: null, ms: round(performance.now() - t0), chunks: 0, error: `${e.name}: ${e.message}` };
    } finally {
      if (entry.controller === controller) entry.controller = null;
    }
  }

  // User-initiated cancellation of the in-flight prompt of this session.
  function abort(handle) {
    const entry = sessions.get(handle);
    if (entry && entry.controller) {
      try { entry.controller.abort(); } catch { /* already aborted */ }
    }
  }

  function context(handle) {
    const entry = sessions.get(handle);
    if (!entry) return { contextUsage: null, contextWindow: null };
    return { contextUsage: entry.session.contextUsage ?? null, contextWindow: entry.session.contextWindow ?? null };
  }

  async function measureContextUsage(handle, input, options) {
    const entry = sessions.get(handle);
    if (!entry || typeof entry.session.measureContextUsage !== 'function') return null;
    // REFINE-01 (R-02): the constraint option is accepted here too; on Chrome 158
    // the measured usage did not include the schema, so callers should not rely on it.
    return await entry.session.measureContextUsage(input, options ?? undefined);
  }

  async function clone(handle) {
    const entry = sessions.get(handle);
    if (!entry) return { ok: false, handle: 0, error: 'unknown session handle' };
    try {
      const c = await entry.session.clone();
      const h = nextHandle++;
      sessions.set(h, { session: c, controller: null });
      return { ok: true, handle: h, error: null };
    } catch (e) {
      return { ok: false, handle: 0, error: `${e.name}: ${e.message}` };
    }
  }

  function destroy(handle) {
    const entry = sessions.get(handle);
    if (entry) {
      if (entry.controller) { try { entry.controller.abort(); } catch { /* ignore */ } }
      try { entry.session.destroy(); } catch { /* already destroyed */ }
      sessions.delete(handle);
    }
  }

  return { probe, availability, create, prompt, promptStream, abort, context, measureContextUsage, clone, destroy };
})();
