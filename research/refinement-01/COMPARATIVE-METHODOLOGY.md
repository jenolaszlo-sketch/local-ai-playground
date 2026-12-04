# COMPARATIVE-METHODOLOGY — R-11..R-15

Date: 2026-12-04. How the refined comparisons were run and scored.

## Configurations (same items, matched prompts)

- **R-A** — Chrome `LanguageModel`, fresh session per item, `temperature: 0, topK: 1`,
  system prompt per scenario (catalogue system for weather), **no schema**.
- **R-B** — same but with per-item `{ responseConstraint: schema }` (the enforced option,
  R-02), response parsed and locally validated with the fail-closed `SchemaValidator.Check`.
- **R-C** — Needle WASM (pinned 4.1.4 + needle3.cact), `cactus_reset` + `cactus_init` per
  item, refined tools, system facts, budget 1024, `outCapacity` 65536; envelope parsed by
  the vendored fail-closed protocol after WASM-metric sanitization.
- **D-stage (r14)** — Chrome R-B extraction → its JSON + original request fed to Needle,
  vs Needle direct on the raw input.

## Scoring (semantic, not byte-exact)

`experiments/refinement/analysis/r11-scoring.mjs`: weather — order-insensitive country-set
equality + unit, abstention = empty countries; object schemas — expected-field subset with
number/string coercion; toolDecision — tool name, `none` = abstain, argument subset;
Needle — first `function_calls[0]` name/arguments, empty = abstain. Chrome free text is
parsed leniently (markdown fences stripped); unparseable = incorrect. Expected values
live in the corpus fixtures.

## Methodology limits (stated, not hidden)

- Single run per item (reps=2 only in R-03); temperature 0/topK 1 on Chrome; Needle
  sampling is engine-internal (r16 noted non-byte-identical outputs across resets).
- One machine, one Chrome profile, one model download state; latencies are wall-clock in
  the page (R-15: 5 reps, fresh Chrome session per rep, Needle reset per rep).
- Scores measure *task* correctness on a small fixed corpus, not general capability.
- Mocked envelopes appear only in unit tests (`tests/AdapterContractTests`), never here.
