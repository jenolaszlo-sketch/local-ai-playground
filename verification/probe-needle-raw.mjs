// Capture the raw cactus envelope for the t-hotel input via window.laiNeedle directly.
import { connect, evaluate, navigate } from './cdp.mjs';
const cdp = await connect(9333);
await navigate(cdp, 'http://127.0.0.1:8322/local-ai-playground/#/needle', { timeoutMs: 60000 });
await new Promise((r) => setTimeout(r, 15000)); // wait for Blazor boot
const raw = await evaluate(cdp, `(async () => {
  const init = await window.laiNeedle.initialize({});
  if (!init.ok) return { error: init.error };
  const tools = [{ name: 'get_weather', description: 'weather', parameters: { type: 'object', properties: { countries: { type: 'array', items: { type: 'string' } }, unit: { type: 'string', enum: ['celsius','fahrenheit'] } }, required: ['countries','unit'] } },
                 { name: 'find_hotel', description: 'hotels', parameters: { type: 'object', properties: { city: { type: 'string' }, guests: { type: 'integer' }, nights: { type: 'integer' } }, required: ['city','guests','nights'] } }];
  const s = await window.laiNeedle.createSession('Current date: 2026-12-03. Locale: en-US.', JSON.stringify(tools));
  if (!s.ok) return { error: s.error };
  const r = await window.laiNeedle.complete(s.handle, 'Find a hotel in Budapest for two adults for three nights', 1024);
  return { ok: r.ok, rc: r.rc, ms: r.ms, error: r.error, raw: r.raw };
})()`, { timeoutMs: 300000 });
console.log(JSON.stringify(raw, null, 2));
cdp.close();
