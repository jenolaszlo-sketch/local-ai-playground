# TERMINAL-REPORT — LOCAL-AI-PLAYGROUND-REFINE-01

Date: 2026-12-04. Workspace `D:\projects\local-ai-playground`, branch `main`, on top of
sealed FEAS-01 commit `ebbb2d5e06d89d12f8f99283e4744a76e8dfda2d`.

## Terminal disposition: **A** — contracts established, IMPL-01 ready

All outstanding integration/inference-contract questions D-01…D-12 are resolved with
recorded evidence (R-01…R-20):

- **D-01/D-02 (Chrome structured output)**: `responseConstraint` per prompt call is the
  grammar-enforced option on Chrome 158; `responseJSONSchema` is silently ignored;
  create()-time options unenforced; enforcement is grammatical not semantic (R-02/R-03);
  enforced core subset vs rejected/unaccepted keywords mapped (R-04). Adapter + UI +
  tests implement exactly this.
- **D-03/D-06 (Needle budget/termination)**: `cactus_complete` rc = tokens generated;
  `rc >= maxNewTokens` or envelope `error_code "truncated"` = budget/prompt truncation;
  small output buffer fails closed (rc=-1); budget is a cap (R-06/R-06b). Implemented as
  `BrowserNeedleResult`/`IsBudgetExhausted`, test-pinned.
- **D-04 (native-vs-WASM)**: same artifacts/revision; semantics comparable, throughput and
  RAM metric differ; WASM metric sanitized (R-07/R-09).
- **D-08 (confidence)**: characterized as advisory; 0.80 policy conservative; outcome
  classes carry abstention (R-08).
- **D-09 (corpus)**: FEAS-01 numbers reconcile exactly; refined 21-case corpus added and
  scored (R-10/R-11).
- **D-07/D-11/D-12 (behavior + UI)**: tool-selection/abstention, reasoning, pipeline
  info-loss, latency, lifecycle, offline, static hosting all measured (R-12…R-18); the
  refined Blazor UI exposes every required capability and runs on plain static subpath
  hosting (R-18/R-19).

Qualifications are documented in KNOWN-LIMITATIONS.md; they concern model *quality*, not
contracts, and the adapters/UI surface them explicitly (validation failures, outcome
labels, budget-exhaustion flags, limitation cards). A bounded IMPL-01 proposal is in
IMPLEMENTATION-READINESS.md.

## R-20 — final integrity and scope checks (2026-12-04)

- FEAS-01 evidence intact: every entry of `research/EVIDENCE-MANIFEST.sha256` re-hashed at
  `ebbb2d5` state — 0 mismatches; FEAS-01 files unmodified in this commit (git shows only
  `src/**` adapter/app files modified + new files; `research/*.md` FEAS-01 untouched).
- Protected canonical repos unchanged: `C:\Users\Laszlos\source\repos\CactusNeedleSharp`
  @ `a6be37359a181489566172dfe9df2468c1f5894f`, `policy-playground` @
  `442a131a9d0d30ea4c49901c5f4295aab0fea3b2` — both clean, not modified.
- No remotes (`git remote -v` empty), no push, no deploy, no publish automation; GitHub
  Pages deployment was NOT performed (R-18 used a local static server only).
- No weights/caches/binaries committed: artifacts stay under `D:\temp\…` and are served
  via the `/artifacts` mount; `.gitignore` covers build output; `tests/` and
  `experiments/refinement/` contain only source, fixtures, scripts, and JSON results.
- Refinement evidence sealed separately: `research/refinement-01/` (18 docs +
  THIRD-PARTY-NOTICES.md + EXPERIMENT-LEDGER.md + EVIDENCE-MANIFEST.sha256) and
  `experiments/refinement/` (corpus, harness, analysis, results).
- FEAS-01 disposition (B @ ebbb2d5) is not redefined; this report is REFINE-01's own
  terminal record.
- Commit: local only, repo-local identity `jenol <jenolaszlo-sketch@users.noreply.github.com>`.

## What changed in code (all in this one commit)

- Adapters (`src/ExperimentalAdapters/Browser/`): `ChromeAiClient` (+availability,
  structured prompt with local validation, measureContextUsage), `SchemaValidator` (+`Check`
  with R-04 keyword classification), `NeedleWasmClient` (+outCapacity, Truncated DTO,
  ResetEngineAsync), `BrowserNeedleClient` (+`CompileDetailedAsync`/`BrowserNeedleResult`,
  `IsBudgetExhausted`, internal sanitizer), new `AssemblyInfo.cs` (InternalsVisibleTo tests).
  Vendored files untouched.
- App (`src/LocalAIPlayground/`): new `Pages/Scenarios.razor`; Home/Chat/Structured/Needle/
  Compare/MainLayout refinements (availability, context, recovery, limitations, scenarios,
  rc/budget/outcome display); `lai-chrome.js` (+availability), `lai-needle.js`
  (+outCapacity/truncated/resetEngine/terminated-guard).
- `tests/AdapterContractTests/` (new, 33 deterministic tests, offline).
- `experiments/refinement/` (corpus, harness runner+libs+exps r02…r17, analysis scripts,
  22 raw result files + jsonl logs), `verification/run-refine-exp.mjs`, `r17-offline.mjs`,
  `r18-blazor-static.mjs` (new drivers; FEAS-01 drivers unchanged).
