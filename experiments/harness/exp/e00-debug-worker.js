// Debug: load the pinned cactus.js glue inside a classic worker.
export default async function run() {
  const js = await (await fetch('/artifacts/wasm-4.1.4/cactus.js')).text();
  const wasm = new Uint8Array(await (await fetch('/artifacts/wasm-4.1.4/cactus.wasm')).arrayBuffer());
  const glueUrl = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }));
  const src = [
    'self.onmessage = async (e) => {',
    '  try {',
    '    importScripts(e.data.glueUrl);',
    '    if (typeof createCactus !== "function") throw new Error("no createCactus global, typeof=" + typeof createCactus);',
    '    const M = await createCactus({ wasmBinary: e.data.wasm });',
    '    self.postMessage({ ok: true, cactusExports: Object.keys(M).filter((k) => k.indexOf("_cactus") === 0) });',
    '  } catch (err) {',
    '    self.postMessage({ ok: false, error: String((err && err.stack) || err) });',
    '  }',
    '};',
  ].join('\n');
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  const res = await new Promise((resolve) => {
    w.onmessage = (ev) => resolve(ev.data);
    w.onerror = (ev) => resolve({ ok: false, error: 'workererror: ' + ev.message });
    w.postMessage({ glueUrl, wasm: wasm.buffer });
  });
  return { jsHead: js.slice(0, 80), jsLen: js.length, wasmLen: wasm.length, worker: res };
}
