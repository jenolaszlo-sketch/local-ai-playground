# EXPERIMENT-LEDGER — LOCAL-AI-PLAYGROUND-REFINE-01 (append-only)

All runs 2026-12-04, Chrome 158.0.8127.88 via CDP :9333, harness on :8321, refined app on
:8323. FEAS-01 ledger (`research/EXPERIMENT-LEDGER.md`, E-01…E-11) is unchanged history.
Result files live in `experiments/refinement/results/` (raw JSON) — plus side-band
`.jsonl` report logs moved there from `experiments/results/`.

| ID | Experiment | Command / driver | Result file(s) | Outcome |
|---|---|---|---|---|
| R-01 | Baseline admission: branch/commit/manifest/protected repos/services | git + sha256 loop + curl | `BASELINE-ADMISSION.md` | ✅ all FEAS-01 properties matched; protected repos unchanged |
| R-02 | Chrome structured-output contract (responseConstraint vs responseJSONSchema, create-time, streaming, invalid options, measureContextUsage) | `node verification/run-refine-exp.mjs r02-chrome-contract --save` | `r02-chrome-contract-*.json` | ✅ responseConstraint enforced per-call; responseJSONSchema ignored; create-time not enforced |
| R-03 | Enforced-vs-voluntary schema discrimination (7 contradiction cases ×2 reps + controls) | `run-refine-exp.mjs r03-schema-enforcement --save` | `r03-schema-enforcement-*.json` | ✅ 14/14 enforced; grammar-level, not semantic |
| R-04 | Schema subset + rejection behavior (14 valid, 16 out-of-subset) | `run-refine-exp.mjs r04-schema-subset --save` | `r04-schema-subset-*.json` | ✅ 14/14 accepted+enforced; 7 rejected NotSupportedError; 9 accepted-unenforced |
| R-05 | Chrome lifecycle + bounded kErrorUnknown hunt (20 structured prompts) | `run-refine-exp.mjs r05-chrome-lifecycle --save` | `r05-chrome-lifecycle-*.json` | ✅ overflow event, clone/destroy semantics; kErrorUnknown NOT reproduced; recovery verified |
| R-06 | Needle token-budget matrix (32…8192), outCapacity sensitivity, prompt-length, threads, degenerate inputs | `run-refine-exp.mjs r06-needle-budget --save` | `r06-needle-budget-*.json` | ✅ rc=tokens generated; cap not target; buffer fail-closed rc=-1; budget 8192 altered content |
| R-06b | Truncation disambiguation (output vs prompt side) | `run-refine-exp.mjs r06b-needle-truncation --save` | `r06b-needle-truncation-*.json` | ✅ rc==budget ⇔ output side; error_code "truncated" ⇔ prompt side; off-by-one rc=1025 seen |
| R-07 | Native-vs-WASM config comparability (E-07 replay) | `run-refine-exp.mjs r07-native-comparability --save` | `r07-native-comparability-*.json` | ✅ confidences within float noise; identical truncation failure modes |
| R-08 | Confidence/outcome semantics (34 pairs e09 C/D + r11) | `analysis/r08-confidence.mjs` | `r08-confidence-semantics-*.json` | ✅ max conf 0.675 on corpus; 0.80 policy labels nothing there; confidence advisory |
| R-09 | Sanitization + fail-closed parsing unit tests | `dotnet run --project tests/AdapterContractTests` | `r19-contract-tests.txt` (33 PASS) | ✅ garbage peak_ram_mb → null; negative metrics/conf>1 rejected |
| R-10 | Original 19-case corpus reconciliation | `analysis/r10-corpus-reconciliation.mjs` | `r10-corpus-reconciliation-*.json` | ✅ A 2/14, B 7/17, C 6/17, D 2/17 — exactly FEAS-01 |
| R-11 | Refined corpus (21 items) × R-A/R-B/R-C | `run-refine-exp.mjs r11-refined-corpus --save` + `analysis/r11-scoring.mjs` | `r11-refined-corpus-*.json`, `r11-scoring-*.json` | R-A 0/21, R-B 13/21, R-C 6/21; all R-B schema-valid |
| R-12 | Tool selection/abstention + budget sweep | `run-refine-exp.mjs r12-tool-abstention --save` | `r12-tool-abstention-*.json` | Needle suppression reliable; Chrome over-calls; 9-tool set truncates |
| R-13 | Reasoning-assisted vs direct (group C) | `run-refine-exp.mjs r13-reasoning --save` | `r13-reasoning-*.json` | no improvement; step-by-step worse on Needle |
| R-14 | Chrome→Needle pipeline info loss (group D) | `run-refine-exp.mjs r14-pipeline --save` | `r14-pipeline-*.json` | pipeline ≤ direct; wrong intermediate turns a correct call into abstention |
| R-15 | Controlled latency, 5 reps | `run-refine-exp.mjs r15-latency --save` | `r15-latency-*.json` | Chrome free 3140 ms, Chrome schema 2518 ms, Needle 1889/1871 ms |
| R-16 | Needle init/resource lifecycle (boot/reset/re-init/terminate/reboot) | `run-refine-exp.mjs r16-needle-lifecycle --save` | `r16-needle-lifecycle-*.json` | ✅ all steps recorded; malformed tools accepted silently (adapter validates); post-terminate TypeError fixed in JS |
| R-17 | Offline/cached re-verification (cache primed, CDP offline, hash-verified boot + inference) | `node verification/r17-offline.mjs --save` | `r17-offline-cache-reverify-*.json` | ✅ offline boot from cache, sha256 verified, identical completion (conf 0.8974) |
| R-18 | Static subpath re-qualification of refined app (:8323, /local-ai-playground/, fresh target, cache off) | `node verification/r18-blazor-static.mjs` | `r18-blazor-subpath-static-refined-*.json` | ✅ boots, artifacts 200, only favicon 404, Scenarios+Needle exercised live |
| R-19 | Adapter/UI contract verification (build + 33 tests + R-18 live) | `dotnet build` + tests + r18 | `r19-build-log.txt`, `r19-contract-tests.txt`, r18 | ✅ 0 warnings 0 errors; ALL TESTS PASSED |
| R-20 | Final integrity/scope: FEAS-01 manifest re-hash, protected repos, git status, manifest for refinement evidence, commit | R-20 checks in TERMINAL-REPORT | `EVIDENCE-MANIFEST.sha256` | ✅ see TERMINAL-REPORT.md |
