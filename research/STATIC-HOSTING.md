# STATIC-HOSTING — GitHub Pages constraints and the E-11 verification

## Constraints (from the canonical policy-playground deployment, confirmed here)

- Pages serves a **project site** under `/<repo>/`, so the app uses an **absolute
  base href** `/local-ai-playground/`.
- Pages returns a **bare 404 for every unmatched path** (the shipped `404.html` is not
  used as a fallback), so **path-based deep links cannot be served**: routes are
  carried in the URL **fragment** (`#/needle`), exactly like policy-playground's
  `HashRouting`. The prototype mirrors this (`Services/HashRouting.cs`,
  `Components/HashNavLink.razor`, `wwwroot/js/lai-routing.js`).
- **No COOP/COEP headers** on Pages → the engine must not require cross-origin
  isolation → Alternative A's single-threaded WASM qualifies (verified
  `crossOriginIsolated=false` in the running app).
- Static hosts serve pre-compressed `.gz`/`.br` when present; publish emits both.
- `.nojekyll` + `404.html` are the standard companions (policy-playground pattern).

## E-11 — published Blazor app served as a static site under the subpath

Setup: `dotnet publish src/LocalAIPlayground -c Release`, then
`verification/serve.mjs <publish>/wwwroot 8322 /local-ai-playground` (root =
published `wwwroot`, subpath = `/local-ai-playground/`, artifacts mounted under the
subpath). Driven via CDP in real Chrome 158. Result:
`experiments/results/e11-blazor-subpath-static-2026-12-04T05-16-10-757Z.json`.

Measured facts from the sealed run:

- App **boots** from the static origin (`href …/local-ai-playground/#/`), nav renders,
  `window.laiChrome` / `window.laiNeedle` interop surfaces present.
- `/structured` page: Chrome schema-constrained prompt through the Blazor UI returned
  schema-valid JSON `{"countries":["HU","AT","PH"],"unit":"celsius",…}` in **4.42 s**,
  validated deterministically by the vendored `NeedleArgumentSchema`.
- `/needle` page: engine + model fetched from `<base>/artifacts/…` (all HTTP 200,
  SHA-256 verified), engine ready, and the page compiled
  `find_hotel({"city":"Budapest","guests":2,"nights":3})` — outcome `LowConfidence`
  (confidence 0.394 < 0.80 policy), 2.33 s, full vendored parse path.
- Network: 52 requests, **zero non-200** except `favicon.ico` (cosmetic; add one to
  the Pages site to silence it).

### Two .NET 10 packaging findings (fixed in the prototype)

1. The published `index.html` must keep the **empty `<script type="importmap"></script>`**
   placeholder: the SDK fills it with fingerprint mappings
   (`./_framework/dotnet.js → dotnet.<hash>.js`) that `blazor.webassembly.js` relies on.
   Without it the app 404s on `_framework/dotnet.js` and never boots.
2. Deep links need fragment routing (above); a path route such as `/structured`
   returns the host's bare 404.

## What a Pages deployment still must not do

- Ship model weights in the repo (`artifacts/` and `*.cact` are git-ignored); the app
  fetches them from the pinned HF URLs with hash verification, or from an
  operator-hosted mount (as in the local verification).
- Rely on `SharedArrayBuffer`/multi-threaded WASM without adding COOP/COEP — Pages
  does not send them.
