# Local AI Playground

Two **real local AI engines** in one browser tab — compared side by side, never
chained:

| Engine | What it is | How it runs |
|---|---|---|
| **Chrome Prompt API** (Gemini Nano) | Chrome's built-in on-device language model | inside the browser, no server, no API key |
| **Cactus Needle 3** (Cactus 4.1.4 WASM) | pinned upstream engine + `needle3.cact` weights | WebAssembly in a Web Worker, SHA-256 verified |

Everything is local. The app has **no backend, no telemetry and no uploads**, and a
generated tool call is **never executed** — model output is treated as untrusted data
throughout.

> Status: implementation complete (LOCAL-AI-PLAYGROUND-IMPL-01). The app is built,
> tested and verified end-to-end against the real installed Chrome; it is **not
> deployed** (deployment was explicitly out of scope).

## What you can do

| Route | What it does |
|---|---|
| `#/` | overview: what each engine can and cannot do, with measured facts |
| `#/examples` | the editable example catalogue — 21 curated cases across 14 categories |
| `#/chat` | Chrome conversation: system prompt, streaming, stop, reset |
| `#/structured` | Chrome structured output with an **editable schema**: raw + parsed, local validation, timings |
| `#/needle` | Needle playground: initialise the engine, edit input/schema/tools, see the typed call, outcome and diagnostics |
| `#/compare` | comparison lab: one shared input, two independent engines, side by side, with the expected result compared semantically |
| `#/diagnostics` | lifecycle history, engine facts, capability matrix, diagnostics log, run history and a local JSON export |

Every example can be deep-linked, e.g. `#/compare?example=tool-cancel`.

### Things the UI refuses to fake

- **No cancellation for Needle.** The build exposes none, so the app shows no stop
  button instead of a decorative one.
- **No pipeline.** REFINE-01 measured that feeding Chrome's text into Needle loses
  information; the comparison lab therefore runs both engines independently.
- **No invented progress.** Chrome exposes no model-download progress, so none is
  shown; Needle does expose byte progress, so it is shown.
- **Schema validity is not correctness.** A grammar-constrained answer can still be
  wrong; the UI says so next to the result.
- **Confidence is advisory.** It is the model's own estimate, not a guarantee.

## Run it locally

```powershell
# 1. build and publish (Release)
dotnet publish src/LocalAIPlayground/LocalAIPlayground.csproj -c Release -o out\impl01

# 2. serve the published wwwroot under the GitHub Pages project subpath
#    (ARTIFACTS_DIR is optional: it mounts the pinned Needle artifacts locally)
$env:ARTIFACTS_DIR = 'D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\artifacts'
node verification\serve.mjs out\impl01\wwwroot 8327 /local-ai-playground

# 3. open http://127.0.0.1:8327/local-ai-playground/ in Chrome
```

Requirements:

- **Chrome 158+** for the Prompt API engine (the Chrome page reports `Unavailable`
  elsewhere).
- The **Needle artifacts** (`cactus.js`, `cactus.wasm`, `needle3.cact`, ~35 MB) are
  fetched on first use and cached; they are never committed to this repository.

## Repository layout

```
README.md                         this file
src/
  PlaygroundCore/                 UI-independent core: catalogue, lifecycle, run guard,
                                  capability matrix, diagnostics, export model, comparer
  ExperimentalAdapters/           C# adapters (Chrome Prompt API, Needle WASM) + the
                                  verbatim vendored CactusNeedleSharp managed contracts
  LocalAIPlayground/              the Blazor WebAssembly app (.NET 10)
tests/
  AdapterContractTests/           pre-existing adapter contract suite (35 checks)
  PlaygroundCoreTests/            new core suite (88 checks)
verification/
  serve.mjs                       plain static host used for the subpath verification
  cdp.mjs                         dependency-free Chrome DevTools Protocol client
  impl01-smoke.mjs                end-to-end smoke test of the published app
research/
  impl-01/                       this commission's evidence (D-IMPL-01..12)
  refinement-01/                 the accepted prototype and its measurements
  ...                             FEAS-01 feasibility evidence
experiments/
  impl/results/                   machine-readable results (e.g. the smoke JSON)
```

## Build, test, publish

```powershell
dotnet build src/LocalAIPlayground -c Release
dotnet run --project tests/PlaygroundCoreTests  -c Release   # 88 checks
dotnet run --project tests/AdapterContractTests -c Release   # 35 checks
```

Both suites are offline and deterministic; they never call a model.

## Verification

The published app was driven end-to-end against the **real installed Chrome**
(158.0.8127.108) over CDP on a plain static host under `/local-ai-playground/`:
boot, light/dark theme, responsive layout, streamed chat, cancellation,
schema-constrained structured output, a real Needle 3 tool call, the comparison lab,
the diagnostics export, fragment deep links and an offline re-initialisation from the
verified artifact cache — **24 assertions, 0 failures, 0 non-200 responses, 0 requests
outside the app origin**.

Evidence, hashes and the governance record: [`research/impl-01/`](research/impl-01/),
starting with
[`IMPLEMENTATION-VERIFICATION.md`](research/impl-01/IMPLEMENTATION-VERIFICATION.md)
(D-IMPL-01 … D-IMPL-12) and
[`TERMINAL-REPORT.md`](research/impl-01/TERMINAL-REPORT.md).

## Licences and attribution

- The vendored managed contracts come from
  [CactusNeedleSharp](https://github.com/jenolaszlo-sketch/cactus-needle-sharp) 0.3.0
  (Apache-2.0); the exact file list and the three documented mechanical modifications
  are in
  [`src/ExperimentalAdapters/Vendored/PROVENANCE.md`](src/ExperimentalAdapters/Vendored/PROVENANCE.md).
- The Needle 3 weights and the Cactus 4.1.4 WASM build are Apache-2.0; their licence
  texts are in [`research/licenses/`](research/licenses/) and their pinned digests in
  [`research/impl-01/STATIC-SUBPATH-READINESS.md`](research/impl-01/STATIC-SUBPATH-READINESS.md).
- Model weights are not redistributed here: they are fetched from the pinned upstream
  locations and verified locally.
