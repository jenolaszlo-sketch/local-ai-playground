// R-17 driver: primes the artifact cache online, flips CDP offline emulation,
// runs the offline phase in the already-loaded page (reload would be blocked),
// then restores online state. Saves under experiments/refinement/results/.
// Usage: node r17-offline.mjs [--port 9333] [--base http://127.0.0.1:8321] [--save]
import { connect, evaluate, navigate } from './cdp.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (flag, dflt) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : dflt; };
const port = Number(opt('--port', 9333));
const base = opt('--base', 'http://127.0.0.1:8321');
const save = args.includes('--save');

const cdp = await connect(port);
const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());
await cdp.send('Network.enable', {});

await navigate(cdp, `${base}/refinement/harness/runner.html?exp=r17-offline`, { timeoutMs: 60000 });
await new Promise((r) => setTimeout(r, 1500));
const armed = await evaluate(cdp, 'window.__result', { awaitPromise: false });
console.error('# armed:', JSON.stringify(armed));

const prime = await evaluate(cdp, 'window.__r17.prime()', { timeoutMs: 300000 });
console.error('# prime:', JSON.stringify(prime).slice(0, 500));

await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
const offline = await evaluate(cdp, 'window.__r17.offlinePhase()', { timeoutMs: 600000 });
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

const out = { experiment: 'r17-offline-cache-reverify', browser: version.Browser, url: `${base}/refinement/harness/runner.html?exp=r17-offline`, prime, offline };
console.log(JSON.stringify(out, null, 2));
if (save) {
  const dir = fileURLToPath(new URL('../experiments/refinement/results', import.meta.url));
  await mkdir(dir, { recursive: true });
  const file = join(dir, `r17-offline-cache-reverify-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  await writeFile(file, JSON.stringify(out, null, 2));
  console.error(`# saved ${file}`);
}
cdp.close();
process.exit(0);
