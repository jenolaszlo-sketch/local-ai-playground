// REFINE-01 experiment runner (new file; FEAS-01 harness under /harness is
// reused read-only). Dynamically imports /refinement/harness/exp/<name>.js and
// runs its default export with { params, report }. Driven by
// verification/run-refine-exp.mjs, which waits for window.__done and reads
// window.__result / window.__error.

const q = new URLSearchParams(location.search);
const name = q.get('exp');
if (!name || !/^[a-z0-9-]+$/.test(name)) {
  window.__done = true;
  window.__error = 'missing or invalid ?exp= parameter';
} else {
  window.__done = false;
  window.__result = null;
  window.__error = null;
  (async () => {
    try {
      const mod = await import(`/refinement/harness/exp/${name}.js`);
      const ctx = {
        params: Object.fromEntries(q.entries()),
        report: (payload) => window.__report(name, payload),
      };
      window.__result = await mod.default(ctx);
    } catch (err) {
      window.__error = String((err && err.stack) || err);
    } finally {
      window.__done = true;
    }
  })();
}
