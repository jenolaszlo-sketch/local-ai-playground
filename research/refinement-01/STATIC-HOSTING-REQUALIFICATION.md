# STATIC-HOSTING-REQUALIFICATION — R-18 (D-12 hosting)

Date: 2026-12-04. Re-qualified the **refined** app (after the REFINE-01 adapter/UI changes)
on ordinary static hosting, no privileged headers, no Pages deploy.

Setup: `dotnet publish src/LocalAIPlayground -c Release` →
`D:\temp\LOCAL-AI-PLAYGROUND-REFINE-01\publish\wwwroot`, served by
`verification/serve.mjs` on `http://127.0.0.1:8323/local-ai-playground/` (plain static
files, `Cache-Control: no-store`, no COOP/COEP; `/artifacts/*` mounted from outside the
repo so weights never enter version control). Driver: `verification/r18-blazor-static.mjs`
(fresh CDP target, browser cache disabled). Raw: `r18-blazor-subpath-static-refined-*.json`.

## Results

- Blazor boots under the subpath: `<base href="/local-ai-playground/">` honored,
  `location.href = http://127.0.0.1:8323/local-ai-playground/#/`, secure context true,
  nav has 6 links (incl. new Scenarios).
- New interop functions present: `laiChrome.availability` = function,
  `laiNeedle.resetEngine` = function; `laiChrome.probe()` availability `available`;
  Home shows the "Known limitations" card.
- Network: 52 requests, **only non-200 is `/favicon.ico` 404** (same as FEAS-01 E-11);
  artifacts all 200 with correct MIME (`cactus.js` text/javascript, `cactus.wasm`
  application/wasm, `needle3.cact` application/octet-stream).
- `/scenarios` ran stages through the UI: A chrome-free 4444 ms
  (```json countries [HU,AT,PH] unit celsius```), B chrome-schema 4386 ms with
  context 187/9216 and "valid against the supplied schema", D chrome-text→needle
  outcome Suppressed conf 0.2838 rc 54/1024 (intermediate-text loss visible live, R-14).
- `/needle` through the UI: engine "ready", compile → `Outcome: LowConfidence
  (policy 0.80) — confidence 0.3942 — rc=62/1024 — envelope error_code: none`, accepted
  call `find_hotel({city:Budapest, guests:2, nights:3})` (same conf 0.394 as FEAS-01 E-11 —
  reproducible), peak RAM shown as sanitized null.

Conclusion: the refined app is static-hosting qualified under a project-site subpath with
no privileged headers and no deployment automation; the importmap placeholder in
index.html keeps working (SDK fills fingerprints at publish).
