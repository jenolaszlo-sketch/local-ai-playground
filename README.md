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

> **Live playground:** https://jenolaszlo-sketch.github.io/local-ai-playground/
>
> Status: independently qualified (LOCAL-AI-PLAYGROUND-QUAL-01, disposition A).
> The app is built, tested and verified end-to-end against the real installed Chrome.

## What you can do

| Route | What it does |
|---|---|
| `/` | overview: what each engine can and cannot do, with measured facts |
| `/examples` | the editable example catalogue — 21 curated cases across 14 categories |
| `/chat` | Chrome conversation: system prompt, streaming, stop, reset |
| `/structured` | Chrome structured output with an **editable schema**: raw + parsed, local validation, timings |
| `/needle` | Needle playground: initialise the engine, edit input/schema/tools, see the typed call, outcome and diagnostics |
| `/compare` | comparison lab: one shared input, two independent engines, side by side, with the expected result compared semantically |
| `/diagnostics` | lifecycle history, engine facts, capability matrix, diagnostics log, run history and a local JSON export |

Every example can be deep-linked, e.g. `/compare?example=tool-cancel`.

### Things the UI refuses to fake

- **No cancellation for Needle.** The build exposes none, so the app shows no stop
  button instead of a decorative one.
- **No pipeline.** REFINE-01 measured that feeding Chrome's text into Needle loses
  information; the comparison lab therefore runs both engines independently.
- **No invented progress.** Chrome exposes no model-download progress, so an
  indeterminate indicator is shown; Needle does expose byte progress, so it is shown.
- **Schema validity is not correctness.** A grammar-constrained answer can still be
  wrong; the UI says so next to the result.
- **Confidence is advisory.** It is the model's own estimate, not a guarantee.

## First-time visitor guide

This playground runs **two independent local AI engines** entirely in your browser:

| Engine | What to expect on first use |
|---|---|
| **Chrome Prompt API (Gemini Nano)** | Chrome downloads its on-device model (~4 GB) into your browser profile. This download can take several minutes depending on your connection and cannot be cancelled or controlled by this page. Once downloaded, the model stays in your profile for future visits. |
| **Cactus Needle 3 (WebAssembly)** | A pinned Cactus 4.1.4 WASM engine with Needle 3 weights (~35 MB total). Artifacts are fetched from a local mirror or pinned Hugging Face URLs, SHA-256 verified, and cached for offline reuse. First initialization typically completes in under a minute. |

**Key points:**
- Each engine initializes independently. You can try one engine without initializing the other.
- Cold-start times vary based on network speed, disk speed, and Chrome version. The reported ~8 minute cold-start for Chrome is an observation from our workstation; your experience may vary.
- You do **not** need to initialize both engines — each playground works independently.
- Click "Check availability" on the Chrome card to trigger the model download if needed.
- Click "Initialize engine + model" on the Needle card to fetch and verify artifacts (progress shown as bytes downloaded / total).
- Once an engine shows `Ready`, you can open its playground and start experimenting.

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
  QualificationTests/             independent qualification suite (101 checks)
  ChallengeCorpus/                independent challenge corpus (47 checks)
verification/
  serve.mjs                       plain static host used for the subpath verification
  cdp.mjs                         dependency-free Chrome DevTools Protocol client
  impl01-smoke.mjs                end-to-end smoke test of the published app
research/
  impl-01/                       implementation evidence (D-IMPL-01..12)
  qual-01/                       qualification evidence (D-QUAL-01..15)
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
dotnet run --project tests/QualificationTests -c Release     # 101 checks
dotnet run --project tests/ChallengeCorpus -c Release        # 47 checks
```

All suites are offline and deterministic; they never call a model.

## Verification

The published app was driven end-to-end against the **real installed Chrome**
(158.0.8127.108) over CDP on a plain static host under `/local-ai-playground/`:
boot, light/dark theme, responsive layout, streamed chat, cancellation,
schema-constrained structured output, a real Needle 3 tool call, the comparison lab,
the diagnostics export, fragment deep links and an offline re-initialisation from the
verified artifact cache — **24 assertions, 0 failures, 0 non-200 responses, 0 requests
outside the app origin**.

Independent qualification (LOCAL-AI-PLAYGROUND-QUAL-01, disposition A) added:
- 271 automated checks with zero failures
- 24/24 real browser smoke assertions
- 21 examples across 14 coverage categories
- 8 first-visitor scenarios tested
- 15 findings (0 critical, 0 major, 3 moderate, 4 minor, 8 observation)
- **No publication-blocking findings**

Evidence, hashes and the governance record:
[`research/impl-01/`](research/impl-01/) (D-IMPL-01…D-IMPL-12),
[`research/qual-01/`](research/qual-01/) (D-QUAL-01…D-QUAL-15).

## Architecture overview

- **PlaygroundCore** — UI-independent core: example catalogue (21 examples, 14 categories), engine lifecycle state machine (9 states, validated transitions), stale-response `RunGuard`, capability matrix, diagnostics log, versioned experiment-record export model, semantic expected comparer.
- **ExperimentalAdapters** — Chrome Prompt API adapter (per-handle `AbortController`, `AbortAsync`), Needle WASM adapter (byte-level progress, Cache Storage priming with SHA-256 re-verification, worker error handling).
- **LocalAIPlayground** — Blazor WebAssembly app (.NET 10) with 7 routes, light/dark theme, responsive layout, accessibility affordances.
- **No backend, no telemetry, no uploads** — all inference runs in the browser.

## Known limitations (honestly stated)

- Chrome only — `LanguageModel` exists in Chrome 158+; other browsers report `Unavailable`.
- Chrome model download (~4 GB/profile) on cold profile; no download progress API (indeterminate indicator shown).
- Chrome structured output is grammar-enforced, not semantically enforced (R-02/R-03/R-04).
- No native Chrome tool calling — emulated via `toolDecision` schema.
- Needle: no conversation, no streaming, no cancellation (build limitation).
- Needle init scales with tool set (~6 s for 5 tools, ~17 s for 9 tools).
- Token budget is hard cut-off (`rc >= budget` or `error_code: "truncated"` = exhausted).
- Confidence is advisory (max 0.675 observed on corpus; 0.80 policy conservative).
- Generated calls are **never executed** — no execution endpoint exists.
- No Chrome→Needle pipeline (R-14 information loss measured).
- App shell not cached for offline (only Needle artifacts in Cache Storage).
- English-first UI; single-user, single-tab design.

## Resource guidance

| Scenario | Minimum RAM | Recommended RAM | Disk (Chrome profile) | Disk (Needle cache) |
|---|---|---|---|---|
| Chrome only | 8 GiB | 12 GiB | 4 GiB | — |
| Needle only | 4 GiB | 6 GiB | — | 50 MB |
| Both engines | 12 GiB | 16 GiB | 4 GiB | 50 MB |

## Licences and attribution

- The vendored managed contracts come from
  [CactusNeedleSharp](https://github.com/jenolaszlo-sketch/cactus-needle-sharp) 0.3.0
  (Apache-2.0); the exact file list and the three documented mechanical modifications
  are in
  [`src/ExperimentalAdapters/Vendored/PROVENANCE.md`](src/ExperimentalAdapters/Vendored/PROVENANCE.md).
- The Needle 3 weights and the Cactus 4.1.4 WASM build are Apache-2.0; their licence
  texts are in [`research/licenses/`](research/licenses/) and their pinned digests in
  [`research/impl-01/STATIC-SUBPATH-READINESS.md`](research/impl-01/STATIC-SUBPATH-READINESS.md).
- Model weights are **not redistributed** here: they are fetched from the pinned upstream
  locations and verified locally.
- .NET 10 Blazor runtime is MIT (via SDK).
- No third-party JavaScript dependencies.

**This playground is an independent demonstration, not an official Cactus Compute or Google product. No endorsement or partnership is implied.**

## Privacy and network behaviour

- Prompts, schemas, tools and model output stay in this browser tab. There is no backend, no analytics and no API key.
- Network access happens only to fetch pinned engine/model artifacts (local mirror first, then SHA-256-pinned Hugging Face URLs) and, on first use, when Chrome downloads its model.
- Exports and diagnostics are generated locally and saved only when you press a download button.
- Generated tool calls are displayed as data and are **never executed**.
- No telemetry, no analytics, no tracking. Only theme preference in `localStorage`.

## Local development instructions

```powershell
# Prerequisites: .NET 10 SDK, Node.js
# 1. Run tests
dotnet run --project tests/PlaygroundCoreTests -c Release
dotnet run --project tests/AdapterContractTests -c Release

# 2. Build and publish
dotnet publish src/LocalAIPlayground/LocalAIPlayground.csproj -c Release -o out

# 3. Serve locally with static subpath (optional ARTIFACTS_DIR for local Needle artifacts)
$env:ARTIFACTS_DIR = 'path\to\artifacts'
node verification\serve.mjs out\wwwroot 8327 /local-ai-playground
```

## GitHub Actions / Pages deployment

This repository uses a GitHub Actions workflow (`.github/workflows/pages.yml`) to publish to GitHub Pages automatically on pushes to `main`. The workflow:
- Restores .NET 10 SDK and Node.js
- Builds Release configuration
- Runs test suites (PlaygroundCoreTests, AdapterContractTests)
- Publishes Blazor WASM to `./out/wwwroot`
- Deploys to GitHub Pages with base path `/local-ai-playground/`

## CI/CD workflow

```yaml
# .github/workflows/pages.yml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-dotnet@v4
        with:
          dotnet-version: '10.0.x'
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - name: Restore
        run: dotnet restore src/LocalAIPlayground
      - name: Build
        run: dotnet build src/LocalAIPlayground -c Release --no-restore
      - name: Test PlaygroundCore
        run: dotnet run --project tests/PlaygroundCoreTests -c Release --no-build
      - name: Test AdapterContract
        run: dotnet run --project tests/AdapterContractTests -c Release --no-build
      - name: Publish
        run: dotnet publish src/LocalAIPlayground/LocalAIPlayground.csproj -c Release -o ./out --no-build
      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./out/wwwroot

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

---

Built with Chrome's Prompt API and [Cactus](https://github.com/Cactus-Compute/cactus) /
[Needle](https://github.com/Cactus-Compute/needle3) (Apache-2.0).
Independent project; no endorsement by Google or Cactus Compute is implied.

Version 1.0.0-impl-01 · evidence in `research/impl-01/` and `research/qual-01/`
