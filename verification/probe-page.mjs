// Dump current page state + console errors.
import { connect, evaluate, navigate } from './cdp.mjs';
const port = Number(process.argv[2] ?? 9333);
const url = process.argv[3];
const cdp = await connect(port);
const logs = [];
cdp.on('Runtime.consoleAPICalled', (p) => logs.push(`console.${p.type}: ` + p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400)));
cdp.on('Runtime.exceptionThrown', (p) => logs.push('EXC: ' + (p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? '').slice(0, 600)));
cdp.on('Log.entryAdded', (p) => logs.push(`log.${p.entry.level}: ${p.entry.text}`.slice(0, 300)));
await cdp.send('Runtime.enable', {});
await cdp.send('Log.enable', {});
if (url) { await navigate(cdp, url, { timeoutMs: 60000 }); await new Promise((r) => setTimeout(r, 12000)); }
console.log('URL:', await evaluate(cdp, 'location.href', { awaitPromise: false }));
console.log('BODY:', (await evaluate(cdp, 'document.body.innerText.slice(0, 2500)', { awaitPromise: false })));
console.log('--- console ---');
for (const l of logs.slice(-40)) console.log(l);
cdp.close();
