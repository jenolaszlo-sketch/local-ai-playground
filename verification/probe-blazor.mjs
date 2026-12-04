// Quick probe: navigate to the Blazor app, capture console + page state.
import { connect, evaluate, navigate } from './cdp.mjs';
const port = Number(process.argv[2] ?? 9333);
const url = process.argv[3] ?? 'http://127.0.0.1:8322/local-ai-playground/';
const cdp = await connect(port);
const logs = [];
cdp.on('Runtime.consoleAPICalled', (p) => logs.push(`console.${p.type}: ` + p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 500)));
cdp.on('Runtime.exceptionThrown', (p) => logs.push('EXC: ' + (p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? '').slice(0, 800)));
cdp.on('Log.entryAdded', (p) => logs.push(`log.${p.entry.level}: ${p.entry.text} ${p.entry.url ?? ''}`.slice(0, 500)));
await cdp.send('Runtime.enable', {});
await cdp.send('Log.enable', {});
await navigate(cdp, url, { timeoutMs: 60000 });
for (let i = 0; i < 24; i++) {
  await new Promise((r) => setTimeout(r, 5000));
  const state = await evaluate(cdp, `JSON.stringify({ appChildren: document.querySelector('#app')?.children.length, appText: document.querySelector('#app')?.innerText?.slice(0,200), navLinks: document.querySelectorAll('#app nav a').length, blazor: typeof window.Blazor, scripts: [...document.scripts].map(s=>s.src.split('/').pop()) })`, { awaitPromise: false });
  console.error(`t=${(i + 1) * 5}s ${state}`);
  if (JSON.parse(state).navLinks >= 5) break;
}
console.log('--- console/log entries ---');
for (const l of logs.slice(0, 60)) console.log(l);
cdp.close();
