// Shared helpers for harness experiments: environment capture, timing,
// machine-readable reporting. Results are also POSTed to /__result.

export async function captureEnvironment(cdpVersion) {
  return {
    at: new Date().toISOString(),
    url: location.href,
    origin: location.origin,
    secureContext: window.isSecureContext,
    userAgent: navigator.userAgent,
    language: navigator.language,
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemoryGB: navigator.deviceMemory ?? null,
    platform: navigator.platform,
    webAssembly: typeof WebAssembly !== 'undefined',
    sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
    crossOriginIsolated: window.crossOriginIsolated,
    indexedDB: typeof indexedDB !== 'undefined',
    caches: typeof caches !== 'undefined',
    opfs: !!(navigator.storage && navigator.storage.getDirectory),
    cdpBrowser: cdpVersion ?? null,
  };
}

export function nowMs() {
  return performance.now();
}

export async function timed(fn) {
  const start = performance.now();
  const value = await fn();
  return { value, ms: Math.round((performance.now() - start) * 100) / 100 };
}

export function postResult(experiment, payload) {
  return fetch('/__result', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ experiment, at: new Date().toISOString(), url: location.href, ...payload }),
  }).catch(() => {});
}

// Loads the shared corpus and catalogue served next to the harness.
export async function loadCorpus() {
  const [corpus, countries, tools] = await Promise.all([
    fetch('/corpus/corpus.json').then((r) => r.json()),
    fetch('/corpus/countries.json').then((r) => r.json()),
    fetch('/corpus/tools.json').then((r) => r.json()),
  ]);
  return { corpus, countries, tools };
}

export function catalogueText(countries) {
  return countries.countries
    .map((c) => `${c.iso} = ${c.names.join(', ')}`)
    .join('; ');
}

export function fillTemplate(template, input, countries) {
  return template
    .replaceAll('__CATALOGUE__', catalogueText(countries))
    .replaceAll('__INPUT__', input);
}
