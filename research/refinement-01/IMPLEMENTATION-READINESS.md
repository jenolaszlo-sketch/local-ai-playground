# IMPLEMENTATION-READINESS — R-19/R-20 assessment + bounded IMPL-01 proposal

Date: 2026-12-04.

## Readiness assessment

| Question | Answer | Evidence |
|---|---|---|
| Chrome structured-output contract | **Established**: per-call `responseConstraint` is grammar-enforced; `responseJSONSchema` ignored; create-time options not enforced; core subset only | R-02/R-03/R-04 |
| Chrome lifecycle/recovery | Established: overflow event, clone/destroy semantics, InvalidStateError on use-after-destroy, recovery = destroy+create; kErrorUnknown not reproduced (bounded) | R-05 |
| Needle token budget/termination | Established: rc = tokens generated, `rc >= budget` or `error_code "truncated"` = exhaustion, small buffer fails closed rc=-1 | R-06/R-06b |
| Native vs WASM | Comparable semantics, same artifacts, throughput differs, RAM metric invalid in WASM (sanitized) | R-07 |
| Confidence semantics | Characterized: advisory only, weakly correlated with correctness on the hard corpus, 0.80 policy conservative; outcome classes carry abstention | R-08 |
| Sanitization/fail-closed parsing | Test-pinned (33 tests pass) | R-09, r19-contract-tests.txt |
| Corpus reconciliation | FEAS-01 numbers reproduce exactly; refined corpus adds 21 cases | R-10/R-11 |
| Comparative behavior | R-B strongest structured; Needle strongest tool semantics; pipeline loses info — use direct | R-11..R-14 |
| Latency | Chrome ~2.5–3.1 s, Needle ~1.9 s per short completion (warm) | R-15 |
| Resource lifecycle | Boot/init/reset/reboot verified; init cost scales with tools JSON; use minimal tool sets | R-16 |
| Offline/cached | Cache Storage priming + offline boot verified hash-checked end-to-end | R-17 |
| Static subpath hosting | Re-qualified on the refined app; artifacts 200, only favicon 404 | R-18 |
| Adapter + UI contracts | Implemented, built, tested, exercised live in the browser | R-19 |

## IMPL-01 proposal (bounded)

Build a small on-device assistant app on the established contracts, nothing more:

1. **Stack**: Blazor WASM (or any static host) under a project-site subpath, exactly as
   R-18; artifacts SHA-256-pinned and primed into Cache Storage at first run (R-17
   pattern) so repeat runs work offline.
2. **Chrome Prompt API path** for free chat + structured extraction: always
   `responseConstraint` per call (never `responseJSONSchema`), schemas restricted to the
   R-04 core subset, every response locally re-validated fail-closed (`SchemaValidator`),
   context overflow guarded against `contextWindow`.
3. **Needle path** for tool calls: minimal tool set per task, budget 1024 with
   `outCapacity` 65536, classify with `rc >= budget || error_code=="truncated"` and the
   vendored outcome policy; surface confidence as advisory; never execute generated calls.
4. **No Chrome→Needle text pipeline** (R-14): engines are used independently.
5. **Tests**: keep `tests/AdapterContractTests` in CI (offline, deterministic); mocked
   envelopes only there.
6. **Explicitly out of scope**: multi-turn memory beyond one session, streaming-dependent
   UX, AOT/native linking, any server, any execution of generated tool calls, model
   fine-tuning, and any claim of semantic correctness from schema validity (R-03).

This is implementable today with the adapters in `src/ExperimentalAdapters` as-is.
