// Thin wrapper over Chrome's built-in Prompt API (LanguageModel), capturing the
// experimentally verified surface on the target browser (Chrome 158) rather
// than assuming the documented one. Every call records latency and errors; no
// mocking anywhere: if the API is missing the experiment reports that.

export function apiSurface() {
  const lm = globalThis.LanguageModel;
  if (!lm) return { present: false };
  return {
    present: true,
    availability: undefined, // filled by probe()
    staticMembers: Object.getOwnPropertyNames(lm),
    prototypeMembers: Object.getOwnPropertyNames(lm.prototype ?? {}),
    sessionMembers: lm.prototype ? Object.getOwnPropertyNames(lm.prototype) : [],
  };
}

export async function probe() {
  const surface = apiSurface();
  if (!surface.present) return { ...surface, availability: null };
  let availability;
  try {
    availability = await LanguageModel.availability();
  } catch (err) {
    availability = `error: ${err.name}: ${err.message}`;
  }
  let params = null;
  try {
    if (typeof LanguageModel.params === 'function') params = await LanguageModel.params();
  } catch (err) {
    params = `error: ${err.name}: ${err.message}`;
  }
  return { ...surface, availability, params };
}

export function wrapSession(session, label = 'session') {
  return {
    label,
    raw: session,
    async prompt(input, options = {}) {
      const start = performance.now();
      try {
        const text = await session.prompt(input, options);
        return { ok: true, text, ms: Math.round((performance.now() - start) * 100) / 100 };
      } catch (err) {
        return { ok: false, error: `${err.name}: ${err.message}`, ms: Math.round((performance.now() - start) * 100) / 100 };
      }
    },
    async promptStreaming(input, options = {}) {
      const start = performance.now();
      try {
        const stream = session.promptStreaming(input, options);
        let text = '';
        let chunks = 0;
        for await (const chunk of stream) {
          chunks++;
          text += chunk; // chunks are incremental on Chrome 158
        }
        return { ok: true, text, chunks, ms: Math.round((performance.now() - start) * 100) / 100 };
      } catch (err) {
        return { ok: false, error: `${err.name}: ${err.message}`, ms: Math.round((performance.now() - start) * 100) / 100 };
      }
    },
    async clone(options = {}) {
      try {
        const cloned = await session.clone(options);
        return { ok: true, session: wrapSession(cloned, label + '.clone') };
      } catch (err) {
        return { ok: false, error: `${err.name}: ${err.message}` };
      }
    },
    async destroy() {
      try {
        session.destroy();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: `${err.name}: ${err.message}` };
      }
    },
    context() {
      // Chrome 158 exposes contextUsage/contextWindow (not inputUsage/inputQuota).
      return {
        contextUsage: session.contextUsage,
        contextWindow: session.contextWindow,
        hasMeasureContextUsage: typeof session.measureContextUsage === 'function',
        hasAppend: typeof session.append === 'function',
        hasOnContextOverflow: 'oncontextoverflow' in session,
      };
    },
    async measureContextUsage(input) {
      try {
        return { ok: true, usage: await session.measureContextUsage(input) };
      } catch (err) {
        return { ok: false, error: `${err.name}: ${err.message}` };
      }
    },
  };
}

export async function createSession(options = {}, { label = 'session', onDownloadProgress } = {}) {
  const start = performance.now();
  const createOptions = { ...options };
  if (onDownloadProgress) {
    createOptions.monitor = (m) => {
      m.addEventListener('downloadprogress', (e) => onDownloadProgress(e.loaded, e.total));
    };
  }
  try {
    const session = await LanguageModel.create(createOptions);
    return {
      ok: true,
      session: wrapSession(session, label),
      createMs: Math.round((performance.now() - start) * 100) / 100,
    };
  } catch (err) {
    return { ok: false, error: `${err.name}: ${err.message}`, createMs: Math.round((performance.now() - start) * 100) / 100 };
  }
}
