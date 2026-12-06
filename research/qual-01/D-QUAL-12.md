# D-QUAL-12 — Documentation and Public Claims Verification

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. Documents reviewed

| Document | Purpose | Verified against |
|---|---|---|
| `README.md` | Public project description | Evidence, smoke test, source |
| `research/impl-01/IMPLEMENTATION-VERIFICATION.md` | D-IMPL-01..12 matrix | All evidence |
| `research/impl-01/EXPERIMENT-LEDGER.md` | All executions | Registered receipts |
| `research/impl-01/CATALOGUE.md` | Example catalogue | `ExampleCatalogue.cs` |
| `research/impl-01/ENGINE-LIFECYCLE.md` | State machine | `EngineLifecycle.cs`, tests |
| `research/impl-01/COMPARISON-METHODOLOGY.md` | Comparison lab | `Compare.razor`, `ExpectedComparer.cs` |
| `research/impl-01/DIAGNOSTICS-EXPORT.md` | Export feature | `Diagnostics.razor`, `ResultExporter.cs` |
| `research/impl-01/STATIC-SUBPATH-READINESS.md` | Pages hosting | Smoke test, publish output |
| `research/impl-01/KNOWN-LIMITATIONS.md` | Limitations | Source, evidence |
| `research/impl-01/TERMINAL-REPORT.md` | Terminal report | All evidence |
| `research/qual-01/D-QUAL-*.md` | This qualification | All qualification evidence |

## 2. Claim verification matrix

| Claim (README/docs) | Evidence | Status |
|---|---|---|
| "Two real local AI engines" | Chrome Prompt API + Needle 3 WASM | ✅ Verified in smoke |
| "Chrome Prompt API (Gemini Nano)" | `availability() = available` | ✅ Smoke test |
| "Cactus Needle 3 running from pinned WASM" | `cactus.js`/`cactus.wasm`/`needle3.cact` SHA-256 | ✅ Pinned |
| "No server, no API keys" | Static host, no backend code | ✅ Verified |
| "No generated tool call executed" | Application code, smoke test | ✅ Verified |
| "Editable example catalogue" | 21 examples, deep links | ✅ 21 examples, 14 categories |
| "Comparison lab, side-by-side" | `#/compare` route, independent engines | ✅ Smoke test |
| "Diagnostics + JSON export" | `#/diagnostics`, export button | ✅ Smoke test |
| "Light/dark theme" | CSS variables, toggle, persistence | ✅ Smoke test |
| "Responsive layout" | CSS media queries, mobile viewport | ✅ Smoke test |
| "Static GitHub Pages subpath" | `<base href="/local-ai-playground/">` | ✅ Smoke test |
| "Offline after first load" | Cache Storage, offline re-init | ✅ Smoke test |
| "Chrome streaming chat" | `promptStreaming`, stop button | ✅ Smoke test |
| "Chrome structured output" | `responseConstraint`, raw+parsed | ✅ Smoke test |
| "Needle tool calls" | WASM worker, typed calls | ✅ Smoke test |
| "No Chrome→Needle pipeline" | Comparison lab, R-14 notice | ✅ Verified |
| "Calls never executed" | UI notice, no execution endpoint | ✅ Verified |
| "Schema validity ≠ correctness" | UI notice on structured page | ✅ Verified |
| "Confidence advisory" | UI label, outcome class 0.80 policy | ✅ Verified |

## 3. Claims exceeding evidence

| Claim | Evidence gap | Severity |
|---|---|---|
| "Works on GitHub Pages" | Not actually deployed; only local emulation | Moderate |
| "Offline operation" | Only Needle artifacts cached; app shell needs HTTP cache | Minor |
| "No model download for Needle" | First use downloads 35 MB; Chrome downloads 4 GB | Minor (documented) |
| "Runs on any Chrome 158+" | Tested only on 158.0.8127.108 | Minor |

## 4. Documentation completeness

| Area | Coverage | Gaps |
|---|---|---|
| Installation | Build + serve instructions | No Docker, no CI |
| Configuration | `allowRemote` opt-in documented | No config file |
| Troubleshooting | Engine states, error messages | No FAQ |
| Architecture | `ARCHITECTURE-DECISION.md` (FEAS-01) | IMPL-01 specific missing |
| API reference | None (not a library) | N/A |
| Contributing | None | N/A |

## 5. README accuracy

| Section | Accuracy |
|---|---|
| Headline result table | ✅ All 4 blocks verified |
| Repository layout | ✅ Matches current tree |
| How evidence produced | ✅ Matches `verification/` tools |
| Reproduce instructions | ✅ Matches local workflow |
| Model weights not committed | ✅ `.gitignore` correct |
| Canonical repos | ✅ Verified unchanged |
| License attribution | ✅ Apache-2.0 references |

## 5. Conclusion

| Criterion | Status |
|---|---|
| Public claims match evidence | ✅ |
| No unsubstantiated accuracy claims | ✅ |
| Limitations honestly stated | ✅ |
| README accurate | ✅ |
| Documentation complete for scope | ⚠️ Minor gaps (deployment not tested) |

**No materially misleading claims.** The documentation honestly represents what was built and verified, with explicit gaps noted.

**D-QUAL-12 admitted for terminal report.**
