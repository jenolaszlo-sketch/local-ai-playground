# local-ai-playground — LOCAL-AI-PLAYGROUND-FEAS-01

Evidence-driven feasibility investigation of **browser-native AI** for this workspace's
playground scope:

- **Chrome Prompt API** (`LanguageModel`) in the installed Chrome build,
- **CactusNeedleSharp / Needle 3** running in **WASM** in the browser
  (upstream Cactus 4.1.4 `releases/4.1.4/wasm` engine + `needle3.cact` weights),
- a **Blazor WebAssembly** prototype on **.NET 10**,
- deployment as a **static site on GitHub Pages** (project-site subpath).

Everything ran locally on this workstation. No production system was changed, nothing
was published or deployed, no remote repository was created, and **no generated tool
call was ever executed** (model output is treated as untrusted data throughout).

## Headline result

All four building blocks were demonstrated end-to-end with real artifacts and real
inference in the real installed Chrome 158.0.8127.88:

| Block | Result |
|---|---|
| Chrome Prompt API | `availability() = "available"` with the on-device model already in the profile (no redownload); schema-constrained output works via `responseConstraint` |
| Needle 3 in WASM | pinned upstream `cactus.js`/`cactus.wasm` + `needle3.cact` (SHA-256 verified) boot in a Web Worker and produce genuine Needle envelopes (calls, confidence, validation, suppressions) |
| Blazor WASM (.NET 10) | prototype app builds, publishes and runs from a static host under `/local-ai-playground/`; both engines driven through C# adapters that reuse vendored CactusNeedleSharp managed contracts |
| Static GitHub Pages hosting | verified locally by serving the published `wwwroot` under the same subpath; no COOP/COEP headers needed (single-threaded WASM), fragment routing for deep links |

Terminal disposition: **B** — feasible for the commissioned scope with recorded
limitations; see `research/TERMINAL-REPORT.md`.

## Repository layout

```
README.md                         this file
research/                         commission deliverables (see research/EXPERIMENT-PLAN.md)
  UPSTREAM.md                     canonical repos + upstream artifact pins + licenses
  CHROME-AI.md                    Prompt API evidence (E-01/E-02/E-06)
  NEEDLE-WASM.md                  Needle-in-WASM evidence (E-05/E-07/E-08)
  ARCHITECTURE-DECISION.md        Alternative A vs B for shipping the engine
  STATIC-HOSTING.md               GitHub Pages constraints + E-11
  RESOURCE.md                     sizes, RAM, CPU, timings
  EXPERIMENT-PLAN.md              E-01..E-11 + methodology
  EXPERIMENT-RESULTS.md           measured results per experiment
  EXPERIMENT-LEDGER.md            append-only ledger of runs
  KNOWN-LIMITATIONS.md            what does not work / is unreliable
  NEXT-COMMISSION.md              proposed follow-up scope
  TERMINAL-REPORT.md              terminal report + disposition
  EVIDENCE-MANIFEST.sha256        SHA-256 seal of all evidence files
  licenses/                       upstream license texts (Apache-2.0)
experiments/
  corpus/                         shared corpus (weather primary + tools/invoice/travel)
  harness/                        browser harness (runner + libs + exp modules)
  results/                        saved machine-readable results (JSON + JSONL streams)
src/
  ExperimentalAdapters/           C# adapters + verbatim vendored CactusNeedleSharp files
  LocalAIPlayground/              Blazor WASM prototype (net10.0)
verification/                     CDP drivers + static server used to run the evidence
```

## How the evidence was produced

- `verification/serve.mjs` serves `experiments/` on `http://127.0.0.1:8321` (secure
  context) with the pinned artifacts mounted at `/artifacts/*`, plus a second instance
  serving the published Blazor `wwwroot` under `/local-ai-playground/` on port 8322.
- A second, experimental Chrome instance was launched with
  `--remote-debugging-port=9333 --user-data-dir=D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\chrome-profile`
  (the on-device model was copied from the owner's real profile; no redownload).
- `verification/run-exp.mjs` / `e10-offline.mjs` / `e11-blazor.mjs` drive that Chrome
  over CDP (zero-dependency WebSocket client in `verification/cdp.mjs`).
- The native baseline (E-07) is a console app in the disposable workspace
  `D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\e07-native` referencing the published NuGet
  package `CactusNeedleSharp` 0.3.0.

## Reproduce (local only)

```powershell
# 1. serve the harness (artifacts dir must point at the verified downloads)
$env:ARTIFACTS_DIR = 'D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\artifacts'
node verification\serve.mjs experiments 8321 /
# 2. launch experimental Chrome (see header of verification/run-exp.mjs)
# 3. run an experiment
node verification\run-exp.mjs e05-needle-baseline --save --timeout 900000
# 4. build + publish the Blazor prototype, serve it under the Pages subpath
 dotnet publish src\LocalAIPlayground -c Release -o <out>
node verification\serve.mjs <out>\wwwroot 8322 /local-ai-playground
node verification\e11-blazor.mjs --save
```

Model weights are **never committed**: they live under the disposable
`D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\artifacts` tree and are recoverable from the
pinned Hugging Face URLs in `research/UPSTREAM.md` (`.gitignore` excludes `artifacts/`
and `*.cact`).

## Canonical repositories (untouched)

- `C:\Users\Laszlos\source\repos\CactusNeedleSharp` @ `a6be373` (main, clean)
- `C:\Users\Laszlos\source\repos\policy-playground` @ `442a131`

Both were verified unchanged at seal time; see `research/TERMINAL-REPORT.md`.
