// Drives one harness experiment inside the experimental Chrome instance via CDP.
// Usage: node run-exp.mjs <expName> [--port 9333] [--url http://127.0.0.1:8321/harness/runner.html]
//        [--timeout 600000] [--save] [--query "a=b&c=d"]
import { connect, evaluate, navigate } from './cdp.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const args = process.argv.slice(2);
const expName = args[0];
if (!expName) {
  console.error('usage: node run-exp.mjs <expName> [--port N] [--base URL] [--timeout MS] [--query Q] [--save]');
  process.exit(2);
}
const opt = (flag, dflt) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : dflt;
};
const port = Number(opt('--port', 9333));
const base = opt('--base', 'http://127.0.0.1:8321');
const timeoutMs = Number(opt('--timeout', 600000));
const query = opt('--query', '');
const save = args.includes('--save');

const cdp = await connect(port);
const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());
const url = `${base}/harness/runner.html?exp=${encodeURIComponent(expName)}${query ? '&' + query : ''}`;
console.error(`# navigating to ${url}`);
await navigate(cdp, url);

const deadline = Date.now() + timeoutMs;
let done = false;
while (Date.now() < deadline) {
  done = await evaluate(cdp, 'window.__done === true', { awaitPromise: false });
  if (done) break;
  await new Promise((r) => setTimeout(r, 1000));
}
if (!done) {
  console.error(`# TIMEOUT after ${timeoutMs} ms`);
}
const result = await evaluate(cdp, 'window.__result', { awaitPromise: false });
const error = await evaluate(cdp, 'window.__error', { awaitPromise: false });
const out = { experiment: expName, url, browser: version.Browser, finished: done, result, error };
console.log(JSON.stringify(out, null, 2));
if (save) {
  const dir = fileURLToPath(new URL('../experiments/results', import.meta.url));
  await mkdir(dir, { recursive: true });
  const file = join(dir, `${expName}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  await writeFile(file, JSON.stringify(out, null, 2));
  console.error(`# saved ${file}`);
}
cdp.close();
process.exit(error ? 1 : 0);
