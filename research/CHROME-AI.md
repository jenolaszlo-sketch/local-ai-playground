# CHROME-AI — Chrome Prompt API evidence (E-01, E-02, E-06)

Environment (captured in every run, `experiments/results/e0*.json` `env` block):
Chrome **158.0.8127.88**, Windows x64, secure context (`http://127.0.0.1` counts as
potentially trustworthy), `hardwareConcurrency=18`, `deviceMemory=16 GB`,
`crossOriginIsolated=false`, `SharedArrayBuffer` **undefined**, WebAssembly available,
IndexedDB / Cache Storage / OPFS available.

The on-device model (`OptGuideOnDeviceModel`, weights.bin v2025.8.8.1141, ~4,072 MB)
was already present in the owner's real profile; an experimental Chrome instance was
launched with a copied profile, so `LanguageModel.availability()` returned
**`"available"` with no redownload**.

## E-01 — API surface and lifecycle (Chrome 158 as installed)

- Static members of `LanguageModel`: `availability`, `create` (plus `length`, `name`,
  `prototype`). **`LanguageModel.params` is not a function** (`params: null`).
- Session prototype members: `contextUsage`, `contextWindow`, `oncontextoverflow`,
  `append`, `clone`, `destroy`, `measureContextUsage`, `prompt`, `promptStreaming`.
  **No `inputUsage`/`inputQuota`** on this build.
- `create()`: first call ~7.2 s (lazy init), subsequent ~8 ms; `temperature: 0`,
  `topK: 1`, `initialPrompts: [{role:'system',…}]` all accepted.
- `prompt()`: ~1.06–1.08 s for short factual prompts.
- `promptStreaming()`: chunks are **incremental** (accumulate); 10 chunks / 1.37 s in
  the smoke run.
- **Structured output**: `responseConstraint: <schema>` works — valid JSON matching
  the schema in 3.8 s. **`responseJSONSchema` is silently ignored** on this build:
  the same prompt returned free text after **94.5 s**. Do not rely on
  `responseJSONSchema` in Chrome 158.
- `destroy()` then `prompt()` → `InvalidStateError` (session is dead).
- `temperature: 999` is accepted (gibberish output) — no clamping error.
- `AbortSignal` → `AbortError` at ~300 ms as expected.
- `clone()` works and carries conversation context.

## E-02 — shared corpus, configs A (free text) and B (schema-constrained)

All 19 corpus items, fresh session per item (`temperature: 0, topK: 1`), matched
system prompt with the full country catalogue.

- **A (free text)**: model emits fenced JSON with the wrong key `temperature_unit`
  (unit never extracted as `unit`), and hallucinates weather answers for tool items.
  Mean latency ~3.3 s.
- **B (`responseConstraint` = shared weather schema)**: **all 19/19 responses were
  schema-valid**, 2.4–3.9 s each. Known semantic errors: `w-borders` wrong in both
  configs (B returned `HU,RS,SK,AT` — includes HU itself, misses UA/RO/HR/SI);
  `w-abstain` wrong in B (returned `["HU"]` for "What is the capital of Hungary?").
- **kErrorUnknown probe (E-04)**: 12 consecutive schema-constrained prompts on one
  long-lived session all succeeded → **the owner-observed `kErrorUnknown` was NOT
  reproduced** in this environment (negative result recorded; no root cause claimed).

## E-06 — latency split, streaming, context accounting

- `create()` first 12.7 s / second 1.06 s in this run (varies; lazy init).
- Plain prompt: 3.6 s; context after: `contextUsage=228`, `contextWindow=9216`.
- Streaming same prompt: **TTFB 410 ms**, total 3.48 s, 33 chunks, final text
  **byte-identical** to the non-streaming prompt (`matchesPlainText: true`).
- `measureContextUsage(input)` = 18 tokens for the corpus user prompt.
- `append()` of ~14 KB text grew `contextUsage` 228 → 4679; `clone()` carried the
  context (4679) into the clone.

## What this means for the playground

Chrome's built-in model is usable for schema-constrained extraction in the browser
with `responseConstraint` (never `responseJSONSchema` on 158), ~2.5–4 s per corpus
item, fully offline once the model is in the profile (E-10). Context window 9216
tokens as reported. Semantic errors on reasoning-heavy items (borders) and abstention
(w-abstain) are model-quality limitations, not API limitations.
