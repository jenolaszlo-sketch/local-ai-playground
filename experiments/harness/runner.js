// Generic experiment runner: /harness/runner.html?exp=<name>&...=...
// dynamically imports /harness/exp/<name>.js and runs its default export with
// a context { params, report }. The driver (verification/run-exp.mjs) waits
// for window.__done and reads window.__result / window.__error.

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
      const mod = await import(`/harness/exp/${name}.js`);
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
