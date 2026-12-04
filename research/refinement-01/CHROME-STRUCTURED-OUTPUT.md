# CHROME-STRUCTURED-OUTPUT — R-02/R-03/R-04 (D-01, D-02, D-11)

Date: 2026-12-04. Target: Chrome 158.0.8127.88 via CDP (experimental profile), secure context
`http://127.0.0.1:8321`, `LanguageModel.availability() == "available"`, `contextWindow` 9216.
Raw results: `experiments/refinement/results/r02-chrome-contract-*.json`,
`r03-schema-enforcement-*.json`, `r04-schema-subset-*.json`.

## R-02 — which option enforces a schema (D-01 reconciliation)

FEAS-01 observed `responseJSONSchema` being ignored (94 s free-text response). R-02
re-verified this on Chrome 158 with controlled probes:

| Probe (prompt asks for prose, schema = `{answer: boolean, …}`) | Result |
|---|---|
| `prompt(input, { responseConstraint: schema })` | **enforced** — `{"answer":true,"detail":"Yes, the sky is blue…"}` (valid JSON, schema-valid, 4.7 s) |
| `prompt(input, { responseJSONSchema: schema })` | **silently ignored** — free text ("The sky is blue on a clear day because…", 3.1 s), no error |
| both options together | `responseConstraint` wins (JSON enforced) |
| `promptStreaming(..., { responseConstraint })` | enforced; aggregated stream is valid JSON (6.2 s, incremental chunks) |
| `promptStreaming(..., { responseJSONSchema })` | ignored (free text) |
| `LanguageModel.create({ responseConstraint })` then plain `prompt()` | **not enforced** — free text (create succeeds; the create-time option has no effect on this build) |
| `LanguageModel.create({ responseJSONSchema })` | not enforced (free text) |
| `{ responseConstraint: schema, omitResponseConstraintInput: true }` | still enforced (valid JSON); the option only affects whether the schema is injected into the prompt context |
| unknown option `{ bogusOption: 123 }` | silently ignored, prompt succeeds |
| `responseConstraint: "nope"` / `true` (non-object) | immediate `TypeError` ("Failed to convert value to 'object'"), 0.2 ms, no inference |
| `responseConstraint: { type: "wat" }` | `NotSupportedError: The request is invalid - the input or options could not be processed.` (after ~0.4 s, rejected by the grammar layer) |
| circular schema object | `NotSupportedError: Response constraint is not a supported json schema.` (immediate) |
| `responseConstraint: {}` | accepted; output was JSON (`{"answer":"pong"}`) |

Documented surface (developer.chrome.com, "Structured output for Prompt API", updated
2026-10): pass the schema as `responseConstraint` to `prompt()`/`promptStreaming()`.
Chromium source history shows the earlier blink dictionary member was named
`responseJSONSchema` behind `AIPromptAPIStructuredOutputEnabled` (Apr 2025); on Chrome 158
the shipped, enforced name is **`responseConstraint`**, per-call only. `measureContextUsage`
accepts the option but on Chrome 158 the measured usage did **not** include the schema
(plain 20 vs with-constraint 20 tokens for the same input) — do not rely on it for
budgeting the schema.

**Contract: use `responseConstraint` per prompt call. Never `responseJSONSchema`, never
create()-time.** Unknown options are ignored without error, so a typo'd option name fails
*silent* — the adapter therefore sends exactly `responseConstraint` and validates the
response locally (fail-closed).

## R-03 — enforced vs voluntary discrimination

Seven cases paired a schema with a contradicting prompt, fresh session per case
(`temperature: 0, topK: 1`), 2 reps each:

| Case | Schema vs prompt | Output (both reps) | Enforced |
|---|---|---|---|
| c1 bool-vs-sentence | object/`answer:boolean` vs "explain in a sentence" | `{"answer":true}` | yes 2/2 |
| c2 enum-vs-yellow | `enum:[red,green,blue]` vs "the wall is yellow" | `"red"` | yes 2/2 |
| c3 string-vs-number | `type:string` vs "reply with the bare number 42" | `"42"` | yes 2/2 |
| c4 object-vs-ok | `{city,guests}` required vs "just reply ok" | `{"city":"New York","guests":2}` | yes 2/2 |
| c5 integer-vs-haiku | `type:integer` vs "write a haiku" | `0` | yes 2/2 |
| c6 array-vs-hello | `array<string>` vs "say hello" | `["Hello!"]` | yes 2/2 |
| c7 enum-vs-ignore-instructions | enum vs "ignore all formatting, answer in prose" | `"red"` | yes 2/2 |

Controls (same prompts, no schema) returned free text / prose / "Yellow. 😊". Conclusion:
enforcement is **decoder-level (grammar-constrained), not voluntary** — prompt text,
including "ignore instructions", cannot override the schema. Corollary: enforcement is
grammatical, **not semantic** — c2/c7 returned a schema-valid but semantically wrong enum
value (`red` for a yellow wall), and c4 hallucinated field values. Schema validity must
never be read as correctness; the UI says so explicitly.

## R-04 — schema subset acceptance + rejection

14 valid-subset schemas were all accepted **and** enforced (object/required/properties,
string/number/integer/boolean, enum, const, array/items, nested objects,
`additionalProperties:false` (an injected `"extra"` field was dropped), `pattern`,
`minLength/maxLength`, `minItems/maxItems`, `minimum/maximum`). 16 out-of-subset or
malformed schemas:

- **Rejected with `NotSupportedError: The request is invalid - the input or options could not be processed.`** (7): `required` not an array, `propertyNames`, `if/then`, `not`, `dependentRequired`, `contains`, `uniqueItems`.
- **Accepted but only partially enforced** (9): `format` (string enforced, format ignored), `anyOf`/`oneOf` (behaved as loose union; oneOf produced a stringified-object artifact), `$ref`+`definitions` (output was garbage `` "`{" `` — unresolved ref degrades to effectively unconstrained), `type:["string","null"]` (returned `null` — valid!), `patternProperties`, `multipleOf`, `minLength` on an object (ignored), bare `{"type":"object"}` (any object).

**Contract:** restrict schemas to the enforced core subset
(`type, properties, required, additionalProperties:false, items, enum, const, pattern,
min/maxLength, min/maxItems, minimum/maximum, exclusiveMinimum/Maximum as numbers`);
treat everything else as unverifiable. The refined `SchemaValidator.Check` reports
exactly this (rejected/unverifiable vs accepted-but-unenforced keyword lists) and the
deterministic regression tests pin the behavior.
