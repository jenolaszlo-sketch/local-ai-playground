# COMPARISON-METHODOLOGY — the comparison lab (§5.4)

Implementation: `src/LocalAIPlayground/Pages/Compare.razor`,
`src/PlaygroundCore/Comparison/ExpectedComparer.cs`,
`src/PlaygroundCore/Examples/ExampleCatalogue.cs` (`DescribeTask`).

## Rules

1. **One shared input.** The comparison lab has a single input field. Both engines
   receive the same text; only the *task definition* is engine-specific.
2. **Equivalent but engine-specific task definitions.** Chrome has no native tool
   calling, so a tool-selection example is expressed to Chrome as a `toolDecision`
   schema request ("which tool would you call, with which arguments, or none"), while
   Needle receives the tool definitions and compiles the call natively. The exact task
   description used for each engine is recorded in the export
   (`ExampleCatalogue.DescribeTask(example, chrome)`), so a reader can reproduce what
   was asked.
3. **The engines are independent.** Chrome never sees Needle's output and vice versa;
   there is no shared session, no shared context and no pipeline.
4. **Side-by-side results** with raw output, parsed output, validation verdict,
   outcome label and timings for each engine.
5. **Init and inference are timed separately** (`engine init`, `session init`,
   `inference`), because the two engines have very different cost profiles: Needle
   pays a one-off WASM boot + model load + tool compilation, Chrome pays a session
   creation (and, on a cold profile, a model download).
6. **The expectation is compared semantically**, and a difference is reported as a
   difference with the exact JSON path — never as "wrong" and never silently.

## Why there is no default pipeline (R-14)

REFINE-01 R-14 measured that feeding Chrome's intermediate free text into Needle is
never better than asking Needle directly, and that it can turn a correct call into an
abstention (information is lost in the re-encoding). Therefore:

- the application **never** chains Chrome → Needle;
- there is no UI control that feeds one engine's text into the other;
- the comparison page carries a permanent section, *"Why there is no default
  pipeline"*, quoting the R-14 result and explaining that a pipeline would silently
  change what the second engine sees.

The smoke asserted this notice in the material run
(`steps.compare.notes` → `document.body.innerText.includes('no Chrome') &&
…includes('pipeline')`).

## Expected comparison semantics

`ExpectedComparer` implements the comparison rules that the UI describes:

| Situation | Rule |
|---|---|
| object key order differs | equal (keys are compared as a set) |
| array of primitives | compared as a **multiset** (order irrelevant) |
| array of objects | order-sensitive |
| numbers | compared by value (`1` == `1.0`) |
| missing property | reported as a difference with its path |
| unexpected property | reported as a difference with its path |
| extra array item | reported as a difference |
| no expectation for this run | no comparison is claimed |
| invalid actual JSON | reported as a difference ("actual is not valid JSON") |

The comparer is unit-tested in `tests/PlaygroundCoreTests` (10 dedicated checks).

## Observed result in the material run (example `tool-cancel`)

| | Chrome | Needle |
|---|---|---|
| task | `toolDecision` schema request | native tool compilation with one tool (`cancel_reservation`) |
| timing | session 541 ms · inference 7,355 ms | engine init 441 ms · session init 9 ms · inference 462 ms |
| answer | `{"tool":"cancel_reservation","arguments":{"reservation_id":"ABC-123"},"reasoning":"…"}` | envelope with `function_calls[0].name = cancel_reservation`, confidence 0.9660, outcome `Success` |
| schema validation | valid against the supplied schema | n/a (native envelope + vendored validation) |
| expectation | `Expected: differs` — `$.reasoning: unexpected property in actual` | `Expected semantic match` |

The difference is a *shape* difference (Chrome adds a `reasoning` property that the
expectation does not contain), not a semantic disagreement about the call: both engines
selected `cancel_reservation` with `reservation_id = ABC-123`. The UI states this
precisely instead of collapsing it into a pass/fail verdict, and the needle column
additionally carries its advisory confidence (0.9660 ≥ the 0.80 policy minimum, R-08).

## Notes recorded in the export

Each engine's run record contains the raw response, the parsed response, the validation
summary, the timings, the engine-specific details (Chrome: availability, temperature,
top-k, abort support; Needle: confidence, rc, generated tokens, max new tokens, error
code, outcome class, suppressed flag, tool count) and the browser environment. The
confidence is always labelled *advisory*: it is the model's own estimate, not a
correctness guarantee (R-08).
