# ORIGINAL-CORPUS-RECONCILIATION — R-10 (D-09)

Date: 2026-12-04. Recomputes the FEAS-01 19-case corpus results (e09 four-configs) from the
raw case-level file and checks them against the FEAS-01 terminal-report denominators.
Script: `experiments/refinement/analysis/r10-corpus-reconciliation.mjs` →
`experiments/refinement/results/r10-corpus-reconciliation-*.json`.

## Reconciliation

| Config | Recomputed | FEAS-01 reported | Match |
|---|---|---|---|
| A — Chrome free text | **2 / 14** scored | 2/14 | ✅ |
| B — Chrome responseConstraint | **7 / 17** | 7/17 | ✅ |
| C — Needle direct (budget 1024) | **6 / 17** | 6/17 | ✅ |
| D — Chrome free text → Needle | **2 / 17** | 2/17 | ✅ |

All 76 case-level records re-scored identically; no discrepancies. Mean latency recomputed:
A 3378 ms, B 2760 ms, C 7012 ms, D 4153 ms.

Per-category (match/n) — A: ambiguous 1/1, missing-information 1/1, everything else 0.
B: direct 2/2, alias+unit 1/1, iso 1/1, negation 1/2, missing-info 1/1, contradiction 1/1,
reasoning 0/1, abstain 0/2, ambiguous 0/1, tool-selection 0/3, missing-args 0/1,
negation-risk 0/1, extraction 0/2. C: iso 1/1, ambiguous 1/1, missing-info 1/1,
tool-selection 2/3, negation-risk 1/1. D: ambiguous 1/1, missing-info 1/1 only.

## Reading

- Free text (A) is structurally unusable (markdown fences, invented field names) — 2/14
  were only "country set ok, unit missing"-class partials.
- Schema constraint (B) fixes structure (17/17 schema-valid in e09) and lifts correctness
  to 7/17, but abstention (0/2) and tool selection (0/3) remain weak — Chrome invents calls.
- Needle direct (C) is the strongest on tool semantics (2/3 tool-selection, 1/1
  negation-risk — hesitant cancel correctly not called) but weak on weather normalization
  without a catalogue in the system prompt (E-07/R-07 showed the same truncation/failure
  mode with the literal placeholder).
- The Chrome→Needle pipeline (D) is the weakest (2/17) — consistent with R-14's
  info-loss finding; do not interpose Chrome text between user and Needle.
