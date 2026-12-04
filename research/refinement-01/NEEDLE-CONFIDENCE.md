# NEEDLE-CONFIDENCE — R-08 (D-08)

Date: 2026-12-04. Analysis over raw results only (no new inference):
`experiments/refinement/analysis/r08-confidence.mjs` →
`experiments/refinement/results/r08-confidence-semantics-*.json`.

Signal: model-reported `confidence` (confidence head, calibrated on the official
engine+model pair) vs actual semantic correctness on the FEAS-01 19-case corpus, configs
C (Needle direct) and D (Chrome→Needle), plus refined-corpus R-C runs.

## Numbers (34 scored pairs from e09 C/D)

- confidence range **0.0014 … 0.6747**, mean **0.195**. **No item reached the 0.80 policy
  minimum** — under the vendored `NeedleConfidencePolicy` (minimum 0.80) every one of these
  corpus items classifies as `LowConfidence` even when correct.
- Threshold labeling: at **0.5** only 3/34 items (8.8 %) are labeled, precision when labeled
  66.7 %; at **0.8** and **0.9** nothing is labeled (0 %). correct-mean-conf 0.186 vs
  incorrect-mean-conf 0.198 — **confidence does not discriminate correctness on this
  corpus** (per-source: e09-C correct 0.241 vs incorrect 0.128, weakly positive; e09-D
  inverted 0.02 vs 0.25).
- 8/34 envelopes were `truncated`.
- Counter-example outside the hard corpus: r12 `r-b3` ("Please cancel reservation ABC-123")
  → `cancel_reservation` with **confidence 0.8974** and correct arguments — high
  confidence does occur and was correct there.

## Outcome semantics (vendored `ToolCallCompilation.GetOutcome`, pinned by tests)

Failed (`success=false` or error) · Suppressed (engine withheld calls / negation /
ungrounded) · NoCall (empty `function_calls` — the abstention representation) ·
LowConfidence (successful call below the 0.80 minimum) · Success (≥ 0.80). Boundary:
0.80 → Success, 0.79 → LowConfidence (test-pinned).

## Contract decision

Confidence is **advisory, not a correctness gate**: never block or accept a call solely on
confidence; surface the outcome class + confidence to the user (UI does), rely on
deterministic schema validation for structure, and on the Suppressed/NoCall classes for
abstention. The 0.80 policy stays as the *labeling* default, documented as conservative.
