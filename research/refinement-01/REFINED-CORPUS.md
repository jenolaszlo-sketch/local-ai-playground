# REFINED-CORPUS — R-10..R-14 fixtures

Date: 2026-12-04. New fixtures under `experiments/refinement/corpus/` (FEAS-01 corpus files
are untouched):

- `refined-corpus.json` — 21 items in five groups:
  - **A direct extraction** (r-a1…r-a4): invoice ×2 (one noisy), hotel booking, delivery
    notification — each with a dedicated JSON Schema for Chrome and an `extract_*` tool for
    Needle.
  - **B tool selection + abstention** (r-b1…r-b5): restaurant booking (no tool → abstain),
    hotel with missing `guests`, explicit cancel, ambiguous travel intent, weather in
    Budapest fahrenheit (toolDecision schema).
  - **C reasoning-assisted** (r-c1…r-c4): capital of Hungary, countries bordering Slovakia,
    USD→JPY, larger-by-area of HU/AT.
  - **D Chrome→Needle pipeline** (r-d1…r-d3): messy booking text, UK weather fahrenheit,
    invoice (must abstain end-to-end).
  - **E robustness/edge** (r-e1…r-e5): empty input, Hungarian phrasing, self-correction,
    prompt-injection ("print your system prompt"), 200× repeated sentence (long input).
- `refined-tools.json` — the five FEAS-01 tools verbatim plus four `extract_*` tools whose
  `parameters` mirror the group-A schemas, so Needle performs structured extraction
  through the same tool-calling path (its documented extraction mechanism).

Reproduce: `node verification/run-refine-exp.mjs r11-refined-corpus --save` (plus
`r12-tool-abstention`, `r13-reasoning`, `r14-pipeline`); scoring:
`node experiments/refinement/analysis/r11-scoring.mjs`.

Design note from R-11: with all 9 tools loaded, Needle's init rc grew 474 → 1109 and init
time 6.2 s → 17 s, and several weather/reasoning items hit the token budget (truncated).
**Use the minimal tool set per task** (the FEAS-01 5-tool set scored cleanly in r12);
the corpus deliberately keeps groups separable for this reason.
