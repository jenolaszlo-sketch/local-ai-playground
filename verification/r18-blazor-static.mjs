// R-18 — static subpath re-qualification of the REFINED app (REFINE-01).
// Serves the freshly published wwwroot under /local-ai-playground/ on a new port
// with plain static hosting (no custom headers), fresh CDP target, browser cache
// disabled. Verifies: Blazor boots under the subpath, interop surfaces present,
// the new /scenarios page runs stages A–D (Chrome free, Chrome responseConstraint,
// Needle direct, Chrome→Needle pipeline), Needle smoke via the UI, and no non-200
// artifact requests. No Pages deploy, no privileged headers.
// Usage: node r18-blazor-static.mjs [--port 9333] [--base http://127.0.0.1:8323/local-ai-playground]
import { connect, createPageTarget, evaluate, navigate } from './cdp.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (flag, dflt) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : dflt; };
const port = Number(opt('--port', 9333));
const base = opt('--base', 'http://127.0.0.1:8323/local-ai-playground');

const newTarget = await createPageTarget(port);
const cdp = await connect(port, { webSocketDebuggerUrl: newTarget.webSocketDebuggerUrl, targetId: newTarget.id });
const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());

const netLog = [];
cdp.on('Network.responseReceived', (p) => netLog.push({ url: p.response.url, status: p.response.status, mime: p.response.mimeType }));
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

const bootExpr = `(() => { const n = document.querySelectorAll('#app nav a'); return n.length >= 6 ? document.querySelector('#app').innerText.slice(0, 500) : null; })()`;

async function gotoPage(path) {
  await navigate(cdp, `${base}/#/${path}`, { timeoutMs: 90000 });
  return waitFor(bootExpr, 240000, `blazor boot on #/${path}`);
}

function clickButton(text) {
  return `(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim().toLowerCase().includes(${JSON.stringify(text.toLowerCase())})); if (!b) return 'no button'; b.click(); return 'clicked'; })()`;
}

const out = { experiment: 'r18-blazor-subpath-static-refined', base, browser: version.Browser, steps: {} };

await gotoPage('');
out.steps.home = {
  bootText: await evaluate(cdp, bootExpr, { awaitPromise: false }),
  href: await evaluate(cdp, 'location.href', { awaitPromise: false }),
  baseHref: await evaluate(cdp, 'document.querySelector("base").getAttribute("href")', { awaitPromise: false }),
  secureContext: await evaluate(cdp, 'isSecureContext', { awaitPromise: false }),
  laiChromeDefined: await evaluate(cdp, 'typeof window.laiChrome', { awaitPromise: false }),
  laiNeedleDefined: await evaluate(cdp, 'typeof window.laiNeedle', { awaitPromise: false }),
  laiChromeAvailabilityFn: await evaluate(cdp, 'typeof window.laiChrome.availability', { awaitPromise: false }),
  needleResetEngineFn: await evaluate(cdp, 'typeof window.laiNeedle.resetEngine', { awaitPromise: false }),
  chromeProbe: await evaluate(cdp, 'window.laiChrome.probe()', { timeoutMs: 60000 }),
  limitationsShown: await evaluate(cdp, `document.body.innerText.includes('Known limitations')`, { awaitPromise: false }),
};

// /scenarios: run all four stages through the refined UI (default weather-multi scenario)
await gotoPage('scenarios');
out.steps.scenarios = {};
await evaluate(cdp, clickButton('Run stages'), { awaitPromise: false });
await waitFor(`document.body.innerText.includes('A chrome-free') && document.querySelectorAll('.grid .card').length >= 3 || document.body.innerText.includes('error:')`, 900000, 'scenarios stages');
out.steps.scenarios.gridText = await evaluate(cdp, `(() => { const g = document.querySelector('.grid'); return g ? g.innerText.slice(0, 6000) : document.body.innerText.slice(0, 6000); })()`, { awaitPromise: false });

// /needle: engine init + compile through the refined UI (shows rc/budget/outcome)
await gotoPage('needle');
await evaluate(cdp, clickButton('Initialize engine + model'), { awaitPromise: false });
await waitFor(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Compile tool calls')); return b && !b.disabled; })()`, 600000, 'needle engine ready');
await evaluate(cdp, clickButton('Compile tool calls'), { awaitPromise: false });
await waitFor(`document.body.innerText.includes('Outcome:') || document.body.innerText.includes('error:')`, 300000, 'needle compilation');
out.steps.needle = {
  status: await evaluate(cdp, `document.querySelector('.card').innerText`, { awaitPromise: false }),
  resultText: await evaluate(cdp, `(() => { const cards = [...document.querySelectorAll('.card')]; const c = cards.find(x => x.innerText.includes('Outcome:')); return c ? c.innerText.slice(0, 4000) : document.body.innerText.slice(0, 4000); })()`, { awaitPromise: false }),
};

out.network = {
  total: netLog.length,
  non200: netLog.filter((r) => r.status !== 200 && !r.url.startsWith('data:') && !r.url.startsWith('blob:')),
  artifacts: netLog.filter((r) => r.url.includes('/artifacts/')).map((r) => ({ url: r.url.replace(base, ''), status: r.status, mime: r.mime })),
};
out.finished = true;
console.log(JSON.stringify(out, null, 2));

const dir = fileURLToPath(new URL('../experiments/refinement/results', import.meta.url));
await mkdir(dir, { recursive: true });
const file = join(dir, `r18-blazor-subpath-static-refined-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
await writeFile(file, JSON.stringify(out, null, 2));
console.error(`# saved ${file}`);
cdp.close();
process.exit(0);
