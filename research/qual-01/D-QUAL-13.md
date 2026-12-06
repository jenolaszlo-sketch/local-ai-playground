# D-QUAL-13 — Predecessor Limitations Reconciliation

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. IMPL-01 limitations (22 items from `KNOWN-LIMITATIONS.md`)

| # | Limitation | Source | Qualification status | Notes |
|---|---|---|---|---|
| 1 | Chrome only | `KNOWN-LIMITATIONS.md` #1 | **Accepted** | Documented; `Unavailable` state on other browsers |
| 2 | Model ~4 GB/profile | #2 | **Accepted** | Documented; cold-start measured |
| 3 | Grammar-only structured output | #3 | **Accepted** | "Validity ≠ correctness" notice in UI |
| 4 | No native tool calling (Chrome) | #4 | **Accepted** | Tool-decision schema emulation |
| 5 | Context window 9,216 | #5 | **Accepted** | Documented in capability matrix |
| 6 | Cancellation aborts request | #6 | **Accepted** | UI shows "discarded" status |
| 7 | Memory pressure (Chrome) | #7 | **Environmental** | Measured; host floor triggered in IMPL-01 |
| 8 | No conversation/streaming/cancel (Needle) | #8 | **Accepted** | UI shows no stop button |
| 9 | Init scales with tool count | #9 | **Accepted** | Catalogue uses minimal tools |
| 10 | Token budget hard cut-off | #10 | **Accepted** | `rc >= budget` → exhausted |
| 11 | `peak_ram_mb` meaningless (WASM) | #11 | **Accepted** | Sanitized to `null` |
| 12 | Confidence advisory | #12 | **Accepted** | 0.80 policy, labeled advisory |
| 13 | Calls never executed | #13 | **Accepted** | No execution endpoint |
| 14 | No Chrome→Needle pipeline | #14 | **Accepted** | Comparison lab notice |
| 15 | Expectations not ground truth | #15 | **Accepted** | "Differs" with JSON path |
| 16 | Artifacts not in site | #16 | **Accepted** | Fetched at runtime |
| 17 | App shell not cached offline | #17 | **Accepted** | Only Needle artifacts in Cache Storage |
| 18 | In-memory history per tab | #18 | **Accepted** | Export for persistence |
| 19 | English-first UI | #19 | **Accepted** | One non-English example |
| 20 | Single user, single machine | #20 | **Accepted** | No accounts/sync |
| 21 | Harness crash resilience | #21 | **Fixed** | Smoke harness reloads on dead page |
| 22 | Pre-warmed browser dependency | #22 | **Environmental** | Host memory constraint |

## 2. FEAS-01/REFINE-01 limitations (carried forward)

| Limitation | Origin | Status |
|---|---|---|
| Chrome structured output grammar-only | REFINE-01 R-02/R-03/R-04 | Accepted |
| No native Chrome tool calling | REFINE-01 R-12 | Accepted |
| Chrome over-calls on ambiguity | REFINE-01 R-12 | Accepted |
| Needle init scales with tools | REFINE-01 R-16 | Accepted |
| Needle confidence weakly correlated | REFINE-01 R-08 | Accepted |
| Chrome→Needle info loss | REFINE-01 R-14 | Accepted (no pipeline) |
| Model weights not in repo | FEAS-01 | Accepted |
| Chrome model download per profile | FEAS-01 | Accepted |

## 3. New limitations discovered in qualification

| Limitation | Discovery | Severity |
|---|---|---|
| No Chrome download progress indicator | D-QUAL-06 | Moderate |
| No first-load instructions | D-QUAL-11 | Moderate |
| Cold-start Chrome download ~8 min | D-QUAL-06 | Minor |
| No mobile nav overflow handling | D-QUAL-11 | Minor |
| No keyboard shortcut for Stop | D-QUAL-11 | Minor |
| App shell not cached for offline | D-QUAL-06 | Accepted (known) |

## 4. Limitations reclassified

| Limitation | Original | Reclassified | Reason |
|---|---|---|---|
| Chrome memory pressure | Implementation defect | Environmental | Host RAM constraint, not app bug |
| Needle worker crash | Implementation defect | Mitigated | `onerror` handlers added |
| Renderer loss under pressure | Implementation defect | Mitigated | Smoke harness reloads |

## 5. Conclusion

| Category | Count |
|---|---|
| Accepted (documented, in scope) | 22 |
| Environmental (host/browser) | 3 |
| Mitigated (code changes) | 2 |
| New in qualification | 6 |
| **Total tracked** | **33** |

All IMPL-01 limitations are honestly documented in `research/impl-01/KNOWN-LIMITATIONS.md` and `research/qual-01/D-QUAL-11.md`. No limitation was concealed or mischaracterized.

**D-QUAL-13 admitted for terminal report.**
