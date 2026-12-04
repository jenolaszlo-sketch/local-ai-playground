// Debug: try loading the cactus glue in a classic worker from the page.
import { connect, evaluate, navigate } from './cdp.mjs';
const cdp = await connect(9333);
await navigate(cdp, 'http://127.0.0.1:8321/harness/runner.html?exp=noop');
const r = await evaluate(cdp, `(async () => {
  const out = {};
  const js = await (await fetch('/artifacts/wasm-4.1.4/cactus.js')).text();
  out.jsHead = js.slice(0, 80);
  out.jsLen = js.length;
  const wasm = new Uint8Array(await (await fetch('/artifacts/wasm-4.1.4/cactus.wasm')).arrayBuffer());
  const glueUrl = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }));
  const src = 'self.onmessage = async (e) => { try { importScripts(e.data.glueUrl); const M = await createCactus({ wasmBinary: e.data.wasm }); self.postMessage({ ok: true, keys: Object.keys(M).filter(k => k.startsWith('_cactus')) }); } catch (err) { self.postMessage({ ok: false, error: String(err && err.stack || err) }); } };';
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  const res = await new Promise((resolve) => {
    w.onmessage = (ev) => resolve(ev.data);
    w.postMessage({ glueUrl, wasm: wasm.buffer });
  });
  out.worker = res;
  return out;
})()`, { timeoutMs: 120000 });
console.log(JSON.stringify(r, null, 2));
cdp.close();
process.exit(0);
