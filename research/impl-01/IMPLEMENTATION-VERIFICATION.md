# IMPLEMENTATION-VERIFICATION — D-IMPL-01 … D-IMPL-12

Commission: **LOCAL-AI-PLAYGROUND-IMPL-01** (implementation of the accepted REFINE-01
prototype into a public-facing, two-engine local playground).

Date: 2026-12-06. Repository: `D:\projects\local-ai-playground`, branch `main`,
baseline commit `4d14755f6ef9ed3c2e3d5e94874dec9c8a706f02` (FEAS-01 + REFINE-01
history, untouched).

Material verification was executed by one registered workstation-toolkit run
(`LOCAL-AI-PLAYGROUND-IMPL-01-R4`, run id `ded22df920394aa5ac0957a5aec3aea5`, state
`Completed`, 0 budget violations) and sealed into
`D:\workstation-ops\workstation-toolkit\state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R4`.
The three earlier attempts (R1 failed, R2/R3 budget-stopped) are documented in
`EXPERIMENT-LEDGER.md`; their receipts are sealed next to R4's.

## Verification items

| ID | Commission area | Result | Primary evidence |
|---|---|---|---|
| D-IMPL-01 | §13/§15 — baseline, scope integrity, vendored code | ✅ | `run-environment.json` (repo head, protected repos, vendored hashes) |
| D-IMPL-02 | §13 — build, contract parity, new tests | ✅ | `logs/playground-core-tests.log`, `logs/adapter-contract-tests.log` |
| D-IMPL-03 | §5.2 — Chrome playground | ✅ | smoke steps `chat`, `cancellation`, `structured`; `04/05-*.png` |
| D-IMPL-04 | §5.3 — Needle playground | ✅ | smoke steps `needleInit`, `needle`; `06-needle-result.png` |
| D-IMPL-05 | §5.4 — comparison lab (no default pipeline) | ✅ | smoke step `compare`; `07-compare.png` |
| D-IMPL-06 | §6 — editable example catalogue + coverage | ✅ | `CATALOGUE.md`; core test suite (catalogue checks) |
| D-IMPL-07 | §7 — lifecycle states, stale-response protection | ✅ | `ENGINE-LIFECYCLE.md`; core test suite (lifecycle/guard checks) |
| D-IMPL-08 | §8 — diagnostics + user-initiated JSON export | ✅ | smoke step `diagnostics`; `DIAGNOSTICS-EXPORT.md` |
| D-IMPL-09 | §10 — visual design, light/dark, responsive, accessible | ✅ | `01/02/03-*.png`; smoke steps `static`, `theme`, `responsive` |
| D-IMPL-10 | §11 — static GitHub Pages subpath readiness | ✅ | `STATIC-SUBPATH-READINESS.md`; smoke `static`/`offlineCache` |
| D-IMPL-11 | §14 — material execution governance, receipts | ✅ | `EXPERIMENT-LEDGER.md`; sealed receipts under `state\receipts\` |
| D-IMPL-12 | §15/§16 — final integrity, manifest, clean tree | ✅ | `EVIDENCE-MANIFEST.sha256`; `TERMINAL-REPORT.md` |

---

## D-IMPL-01 — Baseline, scope integrity, vendored code

**Required.** Work only in this repository from the accepted baseline; keep the two
protected repositories unchanged; keep the vendored CactusNeedleSharp files verbatim;
create no remote, tag, deployment or paid API.

**Verified.**

- Repository head during the material run: `4d14755f6ef9ed3c2e3d5e94874dec9c8a706f02`
  on `main`; the implementation itself is the single follow-up commit
  (`git log --oneline -2` in `TERMINAL-REPORT.md`).
- Protected repositories, re-read inside the material run
  (`run-environment.json` → `protectedRepos`):
  - `C:\Users\Laszlos\source\repos\CactusNeedleSharp` @ `a6be37359a181489566172dfe9df2468c1f5894f`, clean;
  - `C:\Users\Laszlos\source\repos\policy-playground` @ `442a131a9d0d30ea4c49901c5f4295aab0fea3b2`, clean.
- Vendored managed files (`src/ExperimentalAdapters/Vendored/`) compared byte-wise
  against upstream `CactusNeedleSharp/src/CactusNeedleSharp`: **8 of 11 files are
  byte-identical**; the three that differ (`Abstractions.cs`, `Options.cs`,
  `Serialization/NeedleJsonContext.cs`) differ only by the mechanical changes that
  `src/ExperimentalAdapters/Vendored/PROVENANCE.md` already documents (XML doc text,
  omitted native-only `INeedleClientFactory`, removed worker-protocol
  `[JsonSerializable]` entries). No vendored file was edited during IMPL-01.
- No remote was configured, no tag was created, nothing was published or deployed:
  `git remote -v` is empty and `git tag` is empty (see `TERMINAL-REPORT.md`).
- No AI-authorship trailer was added; the commit is authored with the repo-local
  identity `jenol <jenolaszlo-sketch@users.noreply.github.com>`.
- No model weights, secrets or paid APIs were added to the repository
  (`.gitignore` still excludes `artifacts/` and `*.cact`).

**Evidence.** `run-environment.json` → `repoHead`, `protectedRepos`, `vendored`;
`TERMINAL-REPORT.md`.

## D-IMPL-02 — Build, contract parity, new tests

**Required.** Keep the existing adapter contract tests green, add tests for the new
core behaviour, and produce a warning-free Release build.

**Verified.**

```
dotnet run --project tests/PlaygroundCoreTests/PlaygroundCoreTests.csproj -c Release
dotnet run --project tests/AdapterContractTests/AdapterContractTests.csproj -c Release
dotnet publish src/LocalAIPlayground/LocalAIPlayground.csproj -c Release -o <publish>
```

- `tests/PlaygroundCoreTests` (new, UI-independent console runner): **88 PASS, 0 FAIL**,
  `ALL TESTS PASSED` (`logs/playground-core-tests.log`). It covers catalogue structure
  and coverage, lifecycle transition legality, the stale-response guard, the capability
  matrix, the diagnostics log, the export model/serialisation and the expected comparer.
- `tests/AdapterContractTests` (pre-existing): **35 PASS, 0 FAIL**, `ALL TESTS PASSED`
  (`logs/adapter-contract-tests.log`). The set of check names is **identical** to the
  baseline log captured before any IMPL-01 edit
  (`D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01-R1\evidence\logs\baseline-contract-tests.txt`,
  `Compare-Object` reports no difference) — contract parity, not a weakened suite.
- Release publish: 182 files / 17,643,669 bytes (`wwwroot` 178 files / 17,161,564 bytes),
  0 warnings, 0 errors (`logs/publish.log`).

**Evidence.** `logs/playground-core-tests.log`, `logs/adapter-contract-tests.log`,
`logs/publish.log`.

## D-IMPL-03 — Chrome playground (§5.2)

**Required.** Editable system prompt, conversation, streaming, reset, cancellation,
structured output with an editable schema, raw + parsed output, local validation and
timing.

**Verified** in the material run against the real installed Chrome
(`Chrome/158.0.8127.108`, Prompt API `LanguageModel`, on-device Gemini Nano):

- Streaming chat: the UI streamed the answer in **28 chunks / 3,561 ms**
  (`out.steps.chat.status`), the transcript shows the user turn and the assistant turn
  with its own timing meta line.
- Cancellation: **Stop** was clicked during a long generation and the chat control
  returned to the idle state (`out.steps.cancellation.stopClick = "clicked"`), with the
  aborted response discarded instead of being rendered as a completed answer. The
  adapter side uses a per-handle `AbortController` plus `laiChrome.abort(handle)`;
  `ChromeAiSession.AbortAsync()` is the managed entry point.
- Reset: **New session** drops the Chrome session and the transcript
  (`EngineRegistry`/`Chat.razor`); the subsequent structured run had to create a new
  session (701 ms), which is visible in the timing split.
- Structured output with an **editable schema**: the run used the
  `responseConstraint` path (never `responseJSONSchema`, per R-02/R-04) and the page
  showed `Raw response` **and** `Parsed JSON`, plus
  *"valid against the supplied schema (schema validity does not imply semantic
  correctness)"*. Measured: 701 ms session create + 5,221 ms inference = 5,943 ms total.

**Evidence.** smoke JSON → `steps.chat`, `steps.cancellation`, `steps.structured`;
`screenshots/04-chrome-chat.png`, `screenshots/05-chrome-structured.png`.

## D-IMPL-04 — Needle playground (§5.3)

**Required.** Initialisation with progress where observable, editable input/schema/tools,
raw + parsed output, diagnostics, latency; generated calls are never executed; no
fabricated cancellation.

**Verified:**

- Initialisation is explicit (`Initialize engine + model`) and reports the phases it can
  actually observe: `engine init 441 ms · session init 622 ms · inference 477 ms`.
  Byte-level download progress is reported while artifacts are fetched (the JS worker
  reports received/total bytes); cached artifacts are re-verified by SHA-256 on every
  load, and the provenance block shows the verified digest and byte length.
- Raw envelope **and** parsed JSON are both shown; the parsed view exposes the typed
  call `cancel_reservation {"reservation_id":"ABC-123"}` together with the advisory
  confidence `0.9660`, the outcome label `Success` (policy minimum 0.80 inclusive,
  R-08), `rc = 37` and the throughput counters.
- Diagnostics: the outcome label, confidence, validation flags (`ungrounded`, `negation`)
  and the engine provenance are all rendered.
- **Calls are never executed.** The UI states it in three places (page intro, result
  panel, run history) and the smoke asserted the literal notice:
  `assert('Needle page states calls are never executed', …) → pass`.
- **No fabricated cancellation.** The engine row of the capability matrix reports
  `User cancellation: no`, and the page states that this build exposes no cancellation,
  so the UI does not pretend otherwise. The smoke asserted the absence of a stop
  control for Needle (the only stop button in the app is the Chrome one).

**Evidence.** smoke JSON → `steps.needleInit`, `steps.needle`;
`screenshots/06-needle-result.png`.

## D-IMPL-05 — Comparison lab (§5.4)

**Required.** Shared input, equivalent engine-specific task definitions, independent
engines, side-by-side results, expected comparison, init vs inference timing, and
**no Chrome→Needle pipeline by default** (R-14 information loss must stay visible).

**Verified:**

- One shared input field (`#compare-input`) is used for both engines, while the task
  definition handed to each engine is engine-specific and recorded
  (`ExampleCatalogue.DescribeTask(example, chrome)`): Chrome receives a
  `toolDecision` schema request, Needle receives the tool list and compiles the call
  natively.
- The two engines run **independently** and in parallel-friendly isolation: the Chrome
  column shows `session 541 ms · inference 7,355 ms`, the Needle column
  `engine init 441 ms · session init 9 ms · inference 462 ms`.
- The expected comparison is shown per column. Chrome's column reported
  `Expected: differs` with the precise reason (`$.reasoning: unexpected property in
  actual`) because the grammar-constrained answer adds a `reasoning` property that the
  expectation does not have; Needle's column reported `Expected semantic match`.
  The comparer is semantic: object key order is ignored and arrays of primitives are
  compared as multisets (`ExpectedComparer`, unit-tested in the core suite).
- No pipeline is offered: the page carries a dedicated section
  *"Why there is no default pipeline"* citing REFINE-01 R-14, and the smoke asserted
  the notice text. There is no UI path that feeds Chrome's text into Needle.

**Evidence.** smoke JSON → `steps.compare`; `screenshots/07-compare.png`;
`COMPARISON-METHODOLOGY.md`.

## D-IMPL-06 — Editable example catalogue (§6)

**Required.** A curated catalogue with the mandated coverage categories, editable in the
UI (input, schema, tools), usable as deep links.

**Verified.**

- 21 curated examples in `src/PlaygroundCore/Examples/ExampleCatalogue.cs`, covering the
  14 required categories (simple extraction, multi-field extraction, nested structure,
  enum constraint, tool selection, tool arguments, ambiguity, irrelevant input /
  abstention, no applicable tool, multilingual input, negation / multi-item, empty or
  invalid input, adversarial prompt injection, known limitation). The coverage map is
  data (`ExampleCatalogue.Coverage`), and the core test suite asserts that every
  category resolves to at least one existing example and that no example id is
  duplicated.
- Every example carries a task description, an input, a schema (where applicable), a
  tool set (where applicable), an expectation and a note that names the REFINE-01
  finding it demonstrates.
- Examples are editable: the picker loads the example into the page and every field
  (input, schema, tools, system prompt) remains a normal editable control. Nothing in
  the UI is read-only because of the catalogue.
- Deep links: `#/chat?example=<id>`, `#/structured?example=<id>`,
  `#/needle?example=<id>`, `#/compare?example=<id>` restore the selected example
  (smoke: `assert('fragment deep link loads the example', …) → pass`, using
  `extract-invoice`).

**Evidence.** `CATALOGUE.md`; core test log (catalogue checks, `ALL TESTS PASSED`).

## D-IMPL-07 — Lifecycle states and stale-response protection (§7)

**Required.** The states `Unavailable / Unknown / DownloadRequired / Downloading / Ready
/ Running / Failed / Cancelled / Disposed`, and protection against stale responses.

**Verified.**

- `src/PlaygroundCore/Engines/EngineLifecycle.cs` implements exactly those nine states.
  Transitions are validated against an explicit allow-map; an illegal transition throws
  instead of silently corrupting the UI; a repeated transition is a no-op that raises no
  event. The core test suite exercises the legal and illegal edges.
- The UI renders the state verbatim (`EngineBadge`), and the diagnostics page shows the
  full transition history (time, engine, from → to, reason, error).
- `src/PlaygroundCore/Execution/RunGuard.cs` implements stale-response protection: every
  run gets a monotonic `(id, generation)` token; starting a new run, cancelling or
  disposing invalidates older tokens; an asynchronous result whose token is no longer
  current is discarded instead of overwriting a newer result. This is what makes
  *Reset* safe while a generation is still in flight.

**Evidence.** `ENGINE-LIFECYCLE.md`; core test log (lifecycle + guard checks).

## D-IMPL-08 — Diagnostics and user-initiated JSON export (§8)

**Required.** Diagnostics are collected, displayed and exportable as JSON — and only
when the user asks for it.

**Verified.**

- The diagnostics page shows: both engine fact tables (state, availability, last error,
  timings), the browser environment (user agent, platform, language, theme, viewport,
  DPR, hardware concurrency, online flag, page URL), the capability matrix with the
  per-capability limitation lists, the lifecycle history, a filterable diagnostics log
  and the in-memory run history.
- **Export diagnostics JSON** produced a local file in the run:
  `lai-diagnostics-20261206-071514.json`, 15,935 bytes
  (`D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01-R4\evidence\downloads\`). The payload contains
  app version, timestamp, environment, per-engine state/provenance, capabilities,
  lifecycle history, diagnostics entries, runs and the cached-artifact list.
- Individual runs can be exported as self-contained *experiment records*
  (`ExperimentRecord`, snake_case JSON, versioned as `record_version = 1.0`): edited
  input, system prompt, schema, tools, expectation, engine-specific task description,
  raw + parsed response, validation summary, engine details (availability, confidence,
  rc, generated tokens, outcome class …), timings and an environment snapshot.
- Nothing is transmitted: the export is a browser download; the app has no backend and
  the smoke recorded **0 requests outside the app origin**.

**Evidence.** smoke JSON → `steps.diagnostics`; `DIAGNOSTICS-EXPORT.md`;
`evidence/downloads/lai-diagnostics-20261206-071514.json` (sealed receipt).

## D-IMPL-09 — Visual design, themes, responsiveness, accessibility (§10)

**Required.** Light and dark themes, responsive layout, accessible markup.

**Verified.**

- Theme toggle in the header, persisted in `localStorage`; the smoke switched to light
  and back to dark and asserted both states (`steps.theme`).
- Responsive: the smoke re-rendered the overview at 390 × 844 CSS px (DPR 2) without a
  horizontal scrollbar (`scrollWidth == innerWidth` during development; the published
  build is captured in `03-overview-mobile.png`).
- Accessibility: skip link (`Skip to content`), semantic landmarks
  (`header`/`nav`/`main`/`footer` asserted by the smoke), labelled form controls, a
  visible focus style, `aria-live` regions for streaming output, and a
  `<meta name="color-scheme">` aware CSS variable palette with sufficient contrast in
  both themes.
- Visual review of the published screenshots: `01-overview-dark.png` (hero, engine
  cards, capability table), `02-overview-light.png`, `03-overview-mobile.png`,
  `04-chrome-chat.png`, `05-chrome-structured.png`, `06-needle-result.png`,
  `07-compare.png`, `08-diagnostics.png`.

**Evidence.** smoke JSON → `steps.static`, `steps.theme`, `steps.responsive`;
`screenshots/`.

## D-IMPL-10 — Static GitHub Pages subpath readiness (§11)

**Required.** The published app must work from a plain static host under the project
subpath `/local-ai-playground/`, without a backend and without special headers, and the
pinned artifacts must be fetched and re-verified locally.

**Verified.**

- `wwwroot/index.html` carries `<base href="/local-ai-playground/" />`; the smoke
  asserted `baseHref === '/local-ai-playground/'` and that the app booted under that
  path (`boots under /local-ai-playground/`).
- The static server used in the run (`verification/serve.mjs`) sends **no custom
  headers** (no COOP/COEP) and has no backend; the run recorded 60 network responses,
  **0 non-200**, **0 requests outside the app origin**, 52 framework files and exactly
  3 artifact responses (`/artifacts/wasm-4.1.4/cactus.js`,
  `/artifacts/wasm-4.1.4/cactus.wasm`, `/artifacts/model/needle3.cact`).
- Artifact pins are SHA-256 verified in the browser before use
  (`cactus.js` `707341e4…`, `cactus.wasm` `fae56a5a…`, `needle3.cact` `c9d915ec…`).
  Weights are never committed; they are resolved from the pinned upstream URLs or from
  a mounted `artifacts/` directory.
- Cache Storage (`lai-artifacts-v1`) is primed on first use; the smoke then emulated
  **offline** and re-initialised Needle from the cache with re-verification
  (`offline.init.cached === true`) and still completed a real inference
  (`offline.complete.ok === true`).
- `wwwroot/.nojekyll` is present (published sha256 `e3b0c442…`, i.e. the empty file) so
  GitHub Pages serves `_framework` assets verbatim; the favicon is an inline data URI
  (no 404 — the earlier REFINE-01 favicon 404 is gone).

**Evidence.** `STATIC-SUBPATH-READINESS.md`; smoke JSON → `steps.static`,
`steps.offlineCache`, `network`.

## D-IMPL-11 — Material execution governance (§14)

**Required.** Material execution under a registered workstation-toolkit workspace with
sealed receipts; no automated disposal; durable evidence kept outside scratch.

**Verified.**

- Registered workspaces and receipts (all `Preserved`, reconciled, `canExecuteDisposal:
  false`):
  | Workspace | Purpose | Outcome |
  |---|---|---|
  | `LOCAL-AI-PLAYGROUND-IMPL-01` | initial registration + no-op probe | Completed |
  | `LOCAL-AI-PLAYGROUND-IMPL-01-R1` | first material attempt (publish + full smoke) | Failed (Needle readiness timeout) |
  | `LOCAL-AI-PLAYGROUND-IMPL-01-R2` | retry incl. tests + publish | BudgetStopped (host physical floor) |
  | `LOCAL-AI-PLAYGROUND-IMPL-01-R3` | smoke-only retry | BudgetStopped (host physical floor during Chrome launch) |
  | `LOCAL-AI-PLAYGROUND-IMPL-01-R4` | final material run (pre-warmed browser + smoke) | **Completed**, 0 budget violations |
- R4 accounting: 38 samples, 43.6 s wall time, minimum free physical 2.13 GiB,
  minimum commit 8.00 GB, no C:/D: budget violation, `accountingStatus: Complete`.
- Durable evidence was copied out of the scratch workspace into the canonical receipt
  directory `D:\workstation-ops\workstation-toolkit\state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R4`
  (run receipt, stdout/stderr, `run-environment.json`, `smoke.json`, logs, screenshots,
  downloaded export) and sealed with SHA-256 hashes.
- The workspace under `D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01-R4` is **preserved, not
  disposed** — the toolkit never disposes automatically and the owner decides later.
- One unrelated but important operational note: the host has 16 GiB RAM. The Chrome
  Prompt API on-device model load transiently drops free physical memory to ~0 GiB when
  the owner's normal Chrome session is open, which is what stopped R2 and R3. The final
  run was executed with the owner's normal browser closed (owner-confirmed) and a
  pre-warmed experimental Chrome; the receipt records the run as Completed with no
  budget violation.

**Evidence.** `EXPERIMENT-LEDGER.md`; sealed receipts under
`D:\workstation-ops\workstation-toolkit\state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-*`.

## D-IMPL-12 — Final integrity, evidence manifest, clean tree (§15/§16)

**Required.** A sealed evidence manifest with hashes, a clean working tree after one
bounded commit, and no remote/tag/deployment.

**Verified.**

- `EVIDENCE-MANIFEST.sha256` lists every file of this evidence set with its SHA-256
  digest; `SEALED-RECEIPTS.sha256` does the same for the evidence that is deliberately
  **not** committed (the workstation-toolkit receipts under
  `D:\workstation-ops\workstation-toolkit\state\receipts\…` and the pinned model
  artifacts).
- Exactly one commit on `main` contains the implementation; `git status --porcelain`
  is empty afterwards; `git remote -v` and `git tag` are empty.
- Protected repositories re-checked after the commit (unchanged heads, clean trees).

**Evidence.** `EVIDENCE-MANIFEST.sha256`; `TERMINAL-REPORT.md`.
