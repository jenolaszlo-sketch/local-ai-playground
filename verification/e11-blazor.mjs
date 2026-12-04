// E-11: drive the published Blazor WASM prototype served as a static site under the
// GitHub Pages project-site subpath /local-ai-playground/ (verification/serve.mjs on
// port 8322, root = published wwwroot). Exercises the real UI: /structured (Chrome
// Prompt API, schema-constrained) and /needle (Cactus WASM + needle3.cact).
// Usage: node e11-blazor.mjs [--port 9333] [--base http://127.0.0.1:8322/local-ai-playground]
import { connect, createPageTarget, evaluate, navigate } from './cdp.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (flag, dflt) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : dflt;
};
const port = Number(opt('--port', 9333));
const base = opt('--base', 'http://127.0.0.1:8322/local-ai-playground');

// Fresh page target: a previous experiment may have left network emulation on the
// default target, and cached _framework wasm would mask adapter changes.
const newTarget = await createPageTarget(port);
const cdp = await connect(port, { webSocketDebuggerUrl: newTarget.webSocketDebuggerUrl, targetId: newTarget.id });
const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());

const netLog = [];
cdp.on('Network.responseReceived', (p) => {
  netLog.push({ url: p.response.url, status: p.response.status, mime: p.response.mimeType });
});
await cdp.send('Network.enable', {});
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await cdp.send('Network.clearBrowserCache', {});

async function waitFor(expr, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const v = await evaluate(cdp, expr, { awaitPromise: false, timeoutMs: 30000 });
    if (v) return v;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`timeout waiting for ${label}`);
}

const bootExpr = `(() => { const n = document.querySelectorAll('#app nav a'); return n.length >= 5 ? document.querySelector('#app').innerText.slice(0, 400) : null; })()`;

async function gotoPage(path) {
  // Fragment routing: the static host only ever serves the site root; the route lives in
  // the fragment (#/structured), exactly as on GitHub Pages.
  await navigate(cdp, `${base}/#/${path}`, { timeoutMs: 90000 });
  return waitFor(bootExpr, 180000, `blazor boot on #/${path}`);
}

function clickButton(text) {
  return `(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim().toLowerCase().includes(${JSON.stringify(text.toLowerCase())})); if (!b) return 'no button'; b.click(); return 'clicked'; })()`;
}

const out = { experiment: 'e11-blazor-subpath-static', base, browser: version.Browser, steps: {} };

// --- environment facts on the app origin ---
await gotoPage('');
out.steps.home = {
  bootText: await evaluate(cdp, bootExpr, { awaitPromise: false }),
  href: await evaluate(cdp, 'location.href', { awaitPromise: false }),
  baseURI: await evaluate(cdp, 'document.baseURI', { awaitPromise: false }),
  baseHref: await evaluate(cdp, 'document.querySelector("base").getAttribute("href")', { awaitPromise: false }),
  crossOriginIsolated: await evaluate(cdp, 'crossOriginIsolated', { awaitPromise: false }),
  sharedArrayBuffer: await evaluate(cdp, 'typeof SharedArrayBuffer', { awaitPromise: false }),
  secureContext: await evaluate(cdp, 'isSecureContext', { awaitPromise: false }),
  userAgent: await evaluate(cdp, 'navigator.userAgent', { awaitPromise: false }),
  laiChromeDefined: await evaluate(cdp, 'typeof window.laiChrome', { awaitPromise: false }),
  laiNeedleDefined: await evaluate(cdp, 'typeof window.laiNeedle', { awaitPromise: false }),
  chromeProbe: await evaluate(cdp, 'window.laiChrome.probe()', { timeoutMs: 60000 }),
};

// --- /structured : Chrome Prompt API through the Blazor UI ---
out.steps.structured = {};
await gotoPage('structured');
await evaluate(cdp, clickButton('Run constrained'), { awaitPromise: false });
await waitFor(`document.body.innerText.includes('Raw response') || document.body.innerText.includes('error:')`, 300000, 'structured result');
out.steps.structured.resultText = await evaluate(cdp, `(() => { const cards = [...document.querySelectorAll('.card')]; const c = cards.find(x => x.innerText.includes('Raw response')); return c ? c.innerText.slice(0, 3000) : document.body.innerText.slice(0, 3000); })()`, { awaitPromise: false });

// --- /needle : Cactus WASM + needle3 through the Blazor UI ---
out.steps.needle = {};
await gotoPage('needle');
await evaluate(cdp, clickButton('Initialize engine + model'), { awaitPromise: false });
await waitFor(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Compile tool calls')); return b && !b.disabled; })()`, 600000, 'needle engine ready');
out.steps.needle.status = await evaluate(cdp, `document.querySelector('.card').innerText`, { awaitPromise: false });
await evaluate(cdp, clickButton('Compile tool calls'), { awaitPromise: false });
await waitFor(`document.body.innerText.includes('Outcome:') || document.body.innerText.includes('error:')`, 300000, 'needle compilation');
out.steps.needle.resultText = await evaluate(cdp, `(() => { const cards = [...document.querySelectorAll('.card')]; const c = cards.find(x => x.innerText.includes('Outcome:')); return c ? c.innerText.slice(0, 4000) : document.body.innerText.slice(0, 4000); })()`, { awaitPromise: false });

// --- network log: any non-200? ---
out.network = {
  total: netLog.length,
  non200: netLog.filter((r) => r.status !== 200 && !r.url.startsWith('data:') && !r.url.startsWith('blob:')),
  artifacts: netLog.filter((r) => r.url.includes('/artifacts/')).map((r) => ({ url: r.url.replace(base, ''), status: r.status, mime: r.mime })),
};
out.finished = true;
console.log(JSON.stringify(out, null, 2));

const dir = fileURLToPath(new URL('../experiments/results', import.meta.url));
await mkdir(dir, { recursive: true });
const file = join(dir, `e11-blazor-subpath-static-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
await writeFile(file, JSON.stringify(out, null, 2));
console.error(`# saved ${file}`);
cdp.close();
process.exit(0);
