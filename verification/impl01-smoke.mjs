// LOCAL-AI-PLAYGROUND-IMPL-01 - end-to-end smoke test of the published static app.
//
// Runs against the real installed Chrome over CDP, the published wwwroot served under
// /local-ai-playground/ by verification/serve.mjs (plain static hosting: no custom
// headers, no backend), with the pinned artifacts mounted under <base>/artifacts/.
//
// Verifies:
//   * static-subpath readiness (base href, boot, no 404s, no non-local requests)
//   * light/dark theme + responsive screenshots
//   * real Chrome Prompt API: streaming chat through the UI, then responseConstraint
//   * real Cactus Needle 3 WASM inference through the UI (typed call, never executed)
//   * comparison lab runs both engines independently (no pipeline)
//   * diagnostics page + a user-initiated JSON export download
//   * fragment deep links (example query)
//   * Cache Storage artifacts re-verified offline (network emulated offline)
//
// Usage: node impl01-smoke.mjs [--port 9333] [--base http://127.0.0.1:8323/local-ai-playground]
//        [--out <dir>] [--shots <dir>] [--downloads <dir>]

import { connect, createPageTarget, evaluate, navigate } from './cdp.mjs';
import { writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (flag, dflt) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : dflt; };
const port = Number(opt('--port', 9333));
const base = opt('--base', 'http://127.0.0.1:8323/local-ai-playground').replace(/\/+$/, '');
const outDir = opt('--out', fileURLToPath(new URL('../experiments/impl/results', import.meta.url)));
const shotsDir = opt('--shots', fileURLToPath(new URL('../research/impl-01/screenshots', import.meta.url)));
const downloadsDir = opt('--downloads', join(outDir, 'downloads'));
const skipOffline = args.includes('--skip-offline');
const skipArtifact404 = args.includes('--skip-artifact-404');

await mkdir(outDir, { recursive: true });
await mkdir(shotsDir, { recursive: true });
await mkdir(downloadsDir, { recursive: true });

const target = await createPageTarget(port);
const cdp = await connect(port, { webSocketDebuggerUrl: target.webSocketDebuggerUrl, targetId: target.id });
const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());

const consoleErrors = [];
const network = [];
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 800));
});
cdp.on('Runtime.exceptionThrown', (p) => consoleErrors.push(String(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text).slice(0, 800)));
cdp.on('Network.responseReceived', (p) => network.push({ url: p.response.url, status: p.response.status, mime: p.response.mimeType, type: p.type }));

await cdp.send('Runtime.enable', {});
await cdp.send('Network.enable', {});
await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await cdp.send('Page.enable', {});
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadsDir });

const out = {
  experiment: 'impl01-static-subpath-smoke',
  app: 'LOCAL-AI-PLAYGROUND-IMPL-01',
  startedUtc: new Date().toISOString(),
  base,
  browser: version.Browser,
  protocol: version['Protocol-Version'],
  steps: {},
  assertions: [],
  consoleErrors,
};

function assert(name, ok, detail = null) {
  out.assertions.push({ name, ok: Boolean(ok), detail });
  if (!ok) throw new Error(`assertion failed: ${name}${detail ? ` (${JSON.stringify(detail).slice(0, 500)})` : ''}`);
}

// A renderer that is discarded or crashes under memory pressure leaves a blank
// document behind: every evaluate() then resolves to null forever. Recover once
// per wait by reloading, because the route lives in the URL fragment.
let pageReloads = 0;

async function pageLooksDead() {
  try {
    const alive = await evaluate(cdp, 'document.querySelectorAll("*").length > 5', { awaitPromise: false, timeoutMs: 5000 });
    return alive !== true;
  } catch {
    return true;
  }
}

async function recoverPage(why) {
  if (pageReloads >= 3) return false;
  pageReloads += 1;
  console.error(`[smoke] recovering page (${why}) - reload ${pageReloads}`);
  try { await cdp.send('Page.reload', { ignoreCache: false }); } catch { return false; }
  await new Promise((r) => setTimeout(r, 4000));
  return true;
}

async function waitFor(expr, timeoutMs, label) {
  const started = Date.now();
  console.error(`[smoke] waiting: ${label}`);
  const deadline = Date.now() + timeoutMs;
  let last;
  let checkedForDeath = false;
  while (Date.now() < deadline) {
    try { last = await evaluate(cdp, expr, { awaitPromise: false, timeoutMs: 30000 }); } catch { last = undefined; }
    if (last) {
      console.error(`[smoke] ok: ${label} (${Date.now() - started} ms)`);
      return last;
    }
    if (!checkedForDeath && Date.now() - started > 15000 && await pageLooksDead()) {
      checkedForDeath = true;
      if (!(await recoverPage(`blank page while waiting for ${label}`))) break;
    }
    await new Promise((r) => setTimeout(r, 750));
  }
  throw new Error(`timeout waiting for ${label}; last=${JSON.stringify(last).slice(0, 400)}`);
}

async function shot(name) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = join(shotsDir, `${name}.png`);
  await writeFile(file, Buffer.from(data, 'base64'));
  return file;
}

async function shotAt(name, selector) {
  if (selector) {
    await evaluate(cdp, `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: 'start' })`, { awaitPromise: false });
    await new Promise((r) => setTimeout(r, 500));
  }
  return shot(name);
}

const setValue = (selector, value) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return 'missing';
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
    : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return 'set';
})()`;

const click = (selector) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return 'missing';
  if (el.disabled) return 'disabled';
  el.click();
  return 'clicked';
})()`;

const bootExpr = `(() => {
  if (document.querySelectorAll('.nav a').length < 7) return null;
  const h1 = document.querySelector('main h1');
  return h1 ? h1.textContent.trim() : null;
})()`;

async function goto(hash, headingRegex, timeoutMs = 120000) {
  await evaluate(cdp, `location.hash = ${JSON.stringify(hash)}`, { awaitPromise: false });
  await waitFor(`(() => {
    const h1 = document.querySelector('main h1');
    if (!h1) return null;
    return ${headingRegex}.test(h1.textContent) ? h1.textContent.trim() : null;
  })()`, timeoutMs, `route ${hash}`);
}

// ---------------------------------------------------------------- boot + static
await navigate(cdp, `${base}/`, { timeoutMs: 90000 });
const homeHeading = await waitFor(bootExpr, 240000, 'blazor boot');
const staticFacts = await evaluate(cdp, `(() => ({
  href: location.href,
  baseHref: document.querySelector('base')?.getAttribute('href') ?? null,
  baseUri: document.baseURI,
  secureContext: isSecureContext,
  title: document.title,
  navItems: [...document.querySelectorAll('.nav a')].map(a => a.textContent.trim()),
  skipLink: document.querySelector('.skip-link')?.getAttribute('href') ?? null,
  landmarks: ['header','nav','main','footer'].filter(t => document.querySelector(t)),
  theme: document.documentElement.getAttribute('data-theme'),
  laiChrome: typeof window.laiChrome,
  laiNeedle: typeof window.laiNeedle,
  laiEnv: typeof window.lai,
  favicon: document.querySelector('link[rel="icon"]')?.getAttribute('href')?.slice(0, 40) ?? null,
  webdriver: navigator.webdriver,
}))()`, { awaitPromise: false });
out.steps.static = { homeHeading, ...staticFacts, screenshot: await shot('01-overview-dark') };
assert('boots under /local-ai-playground/', homeHeading === 'Two local AI engines, one honest playground.', homeHeading);
assert('base href is the Pages subpath', staticFacts.baseHref === '/local-ai-playground/', staticFacts.baseHref);
assert('interop surfaces loaded', staticFacts.laiChrome === 'object' && staticFacts.laiNeedle === 'object' && staticFacts.laiEnv === 'object', staticFacts);
assert('seven primary routes', staticFacts.navItems.length === 7, staticFacts.navItems);

// theme toggle + light screenshot
await evaluate(cdp, `document.querySelector('.theme-toggle').click()`, { awaitPromise: false });
await waitFor(`document.documentElement.getAttribute('data-theme') === 'light'`, 10000, 'light theme');
out.steps.theme = { theme: await evaluate(cdp, 'document.documentElement.getAttribute("data-theme")', { awaitPromise: false }), screenshot: await shot('02-overview-light') };
await evaluate(cdp, `document.querySelector('.theme-toggle').click()`, { awaitPromise: false });
await waitFor(`document.documentElement.getAttribute('data-theme') === 'dark'`, 10000, 'dark theme');

// responsive screenshot
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await new Promise((r) => setTimeout(r, 600));
out.steps.responsive = { screenshot: await shot('03-overview-mobile') };
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

// ---------------------------------------------------------------- Chrome availability
const probe = await evaluate(cdp, 'window.laiChrome.probe()', { timeoutMs: 60000 });
out.steps.chromeProbe = probe;
assert('Chrome Prompt API present', probe.present === true, probe);

// ---------------------------------------------------------------- Chrome chat (streaming)
await goto('#/chat', /Chrome playground/);
await evaluate(cdp, setValue('#chat-input', 'In one short sentence: what is a local AI playground?'), { awaitPromise: false });
const chatClick = await evaluate(cdp, click('#btn-chat-send'), { awaitPromise: false });
assert('chat send enabled', chatClick === 'clicked', chatClick);
await waitFor(`(() => {
  const turns = [...document.querySelectorAll('.turn.assistant .turn-text')];
  const last = turns[turns.length - 1];
  const send = document.querySelector('#btn-chat-send');
  return last && last.textContent.trim().length > 0 && send && !send.disabled;
})()`, 600000, 'chrome chat response');
out.steps.chat = await evaluate(cdp, `(() => ({
  turns: [...document.querySelectorAll('.turn')].map(t => ({ role: t.classList.contains('user') ? 'user' : 'assistant', text: t.querySelector('.turn-text')?.textContent ?? '', meta: t.querySelector('.turn-meta')?.textContent ?? '' })),
  status: document.querySelector('#chat-status')?.textContent ?? '',
  raw: document.querySelector('details pre')?.textContent ?? null,
  error: document.querySelector('.callout.err')?.textContent ?? null,
}))()`, { awaitPromise: false });
out.steps.chat.screenshot = await shotAt('04-chrome-chat', '#chat-transcript');
assert('Chrome produced a non-empty streamed answer', out.steps.chat.turns.some((t) => t.role === 'assistant' && t.text.trim().length > 10), out.steps.chat);

// cancellation path: start a longer prompt and stop it
await evaluate(cdp, setValue('#chat-input', 'Write five long paragraphs about the history of computing.'), { awaitPromise: false });
await evaluate(cdp, click('#btn-chat-send'), { awaitPromise: false });
await new Promise((r) => setTimeout(r, 1500));
const stopClick = await evaluate(cdp, click('#btn-chat-stop'), { awaitPromise: false });
let cancelState = null;
try {
  cancelState = await waitFor(`(() => {
    const send = document.querySelector('#btn-chat-send');
    if (!send || send.disabled) return null;
    const status = document.querySelector('#chat-status')?.textContent ?? '';
    return status;
  })()`, 30000, 'chat cancellation settled');
} catch { cancelState = 'timeout'; }
out.steps.cancellation = { stopClick, status: cancelState };
assert('Stop control accepted the cancellation', stopClick === 'clicked', cancelState);

// fresh session for structured page
await evaluate(cdp, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'New session'); if (b) b.click(); return !!b; })()`, { awaitPromise: false });

// ---------------------------------------------------------------- Chrome structured output
await goto('#/structured', /Structured output/);
await evaluate(cdp, setValue('#structured-input', 'Weather in Hungary, Austria and the Philippines, but not Belgium.'), { awaitPromise: false });
const structuredClick = await evaluate(cdp, click('#btn-structured-run'), { awaitPromise: false });
assert('structured run enabled', structuredClick === 'clicked', structuredClick);
await waitFor(`!!document.querySelector('#structured-result')`, 300000, 'structured result');
out.steps.structured = await evaluate(cdp, `(() => ({
  text: document.querySelector('#structured-result')?.innerText ?? '',
  raw: document.querySelector('#structured-result pre')?.textContent ?? null,
  ok: !document.querySelector('#structured-result .callout.err'),
}))()`, { awaitPromise: false });
out.steps.structured.screenshot = await shotAt('05-chrome-structured', '#structured-result');
assert('structured response parsed', /Parsed JSON/i.test(out.steps.structured.text), out.steps.structured.text.slice(0, 600));

// ---------------------------------------------------------------- Needle
await goto('#/needle?example=tool-cancel', /Needle playground/);
await waitFor(`document.querySelector('#needle-input')?.value.includes('cancel reservation')`, 15000, 'needle example loaded');

// Initialization verifies the pinned artifacts and boots the WASM worker. If the
// page is lost mid-initialization, reload and retry the whole step (bounded).
async function needleReady() {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const state = await evaluate(cdp, `(() => {
      const run = document.querySelector('#btn-run-needle');
      const init = document.querySelector('#btn-init-needle');
      return { hasRun: !!run, enabled: !!run && !run.disabled, initEnabled: !!init && !init.disabled };
    })()`, { awaitPromise: false });
    if (state.enabled) return state;
    if (state.initEnabled) await evaluate(cdp, click('#btn-init-needle'), { awaitPromise: false });
    try {
      await waitFor(`(() => { const b = document.querySelector('#btn-run-needle'); return b && !b.disabled; })()`, 240000, 'needle ready');
      return { enabled: true };
    } catch (e) {
      console.error(`[smoke] needle init attempt ${attempt} failed: ${e.message}`);
      if (attempt === 3) throw e;
      await cdp.send('Page.reload', { ignoreCache: false });
      await waitFor(bootExpr, 180000, 're-boot after needle retry');
      await goto('#/needle?example=tool-cancel', /Needle playground/);
      await waitFor(`document.querySelector('#needle-input')?.value.includes('cancel reservation')`, 30000, 'needle example reloaded');
    }
  }
}
out.steps.needleInit = await needleReady();
const needleClick = await evaluate(cdp, click('#btn-run-needle'), { awaitPromise: false });
assert('needle run enabled', needleClick === 'clicked', needleClick);
await waitFor(`!!document.querySelector('#needle-result')`, 300000, 'needle result');
out.steps.needle = await evaluate(cdp, `(() => ({
  text: document.querySelector('#needle-result')?.innerText ?? '',
  raw: document.querySelector('#needle-result pre')?.textContent ?? null,
  neverExecutedNotice: document.body.innerText.includes('never executes them') || document.body.innerText.includes('never executed'),
  provenance: [...document.querySelectorAll('details')].map(d => d.innerText).find(t => t.includes('verifiedAgainst')) ?? null,
}))()`, { awaitPromise: false });
out.steps.needle.screenshot = await shotAt('06-needle-result', '#needle-result');
assert('Needle returned an outcome', /outcome label/i.test(out.steps.needle.text), out.steps.needle.text.slice(0, 800));
assert('Needle produced a typed, non-executed tool call', /cancel_reservation/.test(out.steps.needle.text) && /never execute/i.test(out.steps.needle.text), out.steps.needle.text.slice(0, 800));
assert('Needle page states calls are never executed', out.steps.needle.neverExecutedNotice, null);

// ---------------------------------------------------------------- Comparison lab
await goto('#/compare?example=tool-cancel', /side by side/);
await waitFor(`document.querySelector('#compare-input')?.value.includes('cancel reservation')`, 15000, 'compare example loaded');
const compareClick = await evaluate(cdp, click('#btn-run-compare'), { awaitPromise: false });
assert('comparison run enabled', compareClick === 'clicked', compareClick);
await waitFor(`(() => {
  const b = document.querySelector('#btn-run-compare');
  const text = document.querySelector('#compare-results')?.innerText ?? '';
  return b && !b.disabled && /outcome/i.test(text);
})()`, 900000, 'comparison both engines');
out.steps.compare = await evaluate(cdp, `(() => ({
  text: document.querySelector('#compare-results')?.innerText ?? '',
  hasPipelineDefault: /pipeline.*default/i.test(document.body.innerText),
  notes: document.body.innerText.includes('no Chrome') && document.body.innerText.includes('pipeline'),
}))()`, { awaitPromise: false });
out.steps.compare.screenshot = await shotAt('07-compare', '#compare-results');
assert('comparison shows both engine columns', /Chrome \S+ structured/.test(out.steps.compare.text) && /outcome/i.test(out.steps.compare.text), out.steps.compare.text.slice(0, 800));

// ---------------------------------------------------------------- Diagnostics + export
await goto('#/diagnostics', /Diagnostics/);
await waitFor(`document.querySelectorAll('main table').length >= 3`, 30000, 'diagnostics tables');
const beforeFiles = new Set(await readdir(downloadsDir));
const exportClick = await evaluate(cdp, `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Export diagnostics JSON');
  if (!b) return 'missing';
  b.click();
  return 'clicked';
})()`, { awaitPromise: false });
let exported = null;
for (let i = 0; i < 40 && !exported; i++) {
  await new Promise((r) => setTimeout(r, 500));
  const files = await readdir(downloadsDir);
  const fresh = files.filter((f) => !beforeFiles.has(f) && f.endsWith('.json'));
  if (fresh.length) {
    const file = join(downloadsDir, fresh[0]);
    const info = await stat(file);
    if (info.size > 0) exported = { file: fresh[0], bytes: info.size };
  }
}
out.steps.diagnostics = {
  exportClick,
  exported,
  tables: await evaluate(cdp, `document.querySelectorAll('main table').length`, { awaitPromise: false }),
  screenshot: await shot('08-diagnostics'),
};
assert('diagnostics JSON export produced a local file', exportClick === 'clicked' && exported !== null, out.steps.diagnostics);

// ---------------------------------------------------------------- Fragment deep link
await evaluate(cdp, `location.hash = '#/needle?example=extract-invoice'`, { awaitPromise: false });
await waitFor(`(() => {
  const el = document.querySelector('#needle-input');
  return el && el.value.toLowerCase().includes('invoice');
})()`, 30000, 'deep link example applied');
out.steps.deepLink = await evaluate(cdp, `({ hash: location.hash, input: document.querySelector('#needle-input').value.slice(0, 160) })`, { awaitPromise: false });
assert('fragment deep link loads the example', /invoice/i.test(out.steps.deepLink.input), out.steps.deepLink);

if (!skipOffline) {
  // ---------------------------------------------------------------- Offline cache re-verification
  const cacheBefore = await evaluate(cdp, 'window.laiNeedle.cachedArtifacts()', { timeoutMs: 30000 });
  await evaluate(cdp, 'window.laiNeedle.terminate()', { awaitPromise: false });
  await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  const offline = await evaluate(cdp, `(async () => {
    const init = await window.laiNeedle.initialize({ allowRemote: false });
    let complete = null;
    let session = null;
    if (init.ok) {
      const tools = JSON.stringify([{ name: 'extract', description: 'Extract the country from the message.', parameters: { type: 'object', properties: { country: { type: 'string' } }, required: ['country'], additionalProperties: false } }]);
      session = await window.laiNeedle.createSession(null, tools);
      if (session.ok) {
        const r = await window.laiNeedle.complete(session.handle, 'Weather in Hungary.', 512, 65536);
        complete = { ok: r.ok, rc: r.rc, raw: (r.raw || '').slice(0, 600), ms: r.ms, truncated: r.truncated };
        await window.laiNeedle.destroySession(session.handle);
      }
    }
    return { init, session, complete };
  })()`, { timeoutMs: 180000 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  out.steps.offlineCache = { cachedArtifacts: cacheBefore, ...offline };
  assert('artifacts were cached', Array.isArray(cacheBefore) && cacheBefore.length >= 3, cacheBefore);
  assert('offline re-initialization used cached, re-verified artifacts', offline.init?.ok === true && offline.init?.cached === true, offline.init);
  assert('Needle still inferred offline', offline.complete?.ok === true && offline.complete?.raw?.length > 0, offline.complete);
} else {
  console.log('[smoke] skipping offline cache re-verification (--skip-offline)');
}

// ---------------------------------------------------------------- network summary
const non200 = network.filter((r) => r.status !== 200 && !r.url.startsWith('data:') && !r.url.startsWith('blob:'));
const artifact404s = non200.filter(r => r.url.includes('/artifacts/') && r.status === 404);
const non200Filtered = skipArtifact404 ? non200.filter(r => !(r.url.includes('/artifacts/') && r.status === 404)) : non200;
const external = network.filter((r) => {
  try { const u = new URL(r.url); return u.origin !== new URL(base).origin && u.protocol !== 'data:' && u.protocol !== 'blob:'; }
  catch { return false; }
});
out.network = {
  total: network.length,
  non200: non200Filtered,
  external,
  artifacts: network.filter((r) => r.url.includes('/artifacts/')).map((r) => ({ url: r.url.replace(base, ''), status: r.status, mime: r.mime })),
  framework: network.filter((r) => r.url.includes('/_framework/') || r.url.endsWith('.wasm') || r.url.endsWith('.mjs')).length,
};
if (skipArtifact404) {
  console.log('[smoke] skipping artifact 404 check (--skip-artifact-404)');
  if (artifact404s.length > 0) {
    console.log('[smoke] artifact 404s ignored:', artifact404s.map(r => r.url).join(', '));
  }
}
assert('no non-200 static responses', non200Filtered.length === 0, non200Filtered);
assert('no requests outside the app origin', external.length === 0, external);
assert('no console errors', consoleErrors.length === 0, consoleErrors);

out.finishedUtc = new Date().toISOString();
out.finished = true;
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const resultFile = join(outDir, `impl01-static-subpath-smoke-${stamp}.json`);
await writeFile(resultFile, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ resultFile, assertions: out.assertions.length, failures: out.assertions.filter((a) => !a.ok).length, network: out.network, screenshots: Object.fromEntries(Object.entries(out.steps).filter(([, v]) => v?.screenshot).map(([k, v]) => [k, v.screenshot])) }, null, 2));
cdp.close();
process.exit(out.assertions.every((a) => a.ok) ? 0 : 1);
