# CATALOGUE — the editable example catalogue (§6)

Source of truth: `src/PlaygroundCore/Examples/ExampleCatalogue.cs`
(type `PlaygroundExample`, list `ExampleCatalogue.Items`, 20 entries).
The catalogue is UI-independent, so the same data drives the example picker, the
deep links, the comparison lab and the exports.

Every entry is **editable in the UI**: loading an example only fills the input,
schema, tool and expectation fields; the user can change any of them before running.
The catalogue never locks a field and never re-writes a user edit behind their back.

## Modes and engines

| Mode | Chrome task | Needle task |
|---|---|---|
| `Extraction` | grammar-constrained JSON (`responseConstraint`) + local schema validation | native extraction/structured tool with the pinned engine |
| `ToolSelection` | `toolDecision` schema request (Chrome has no native tool calling) | native tool selection / argument compilation |
| `Known limitation` | same as extraction, but the expectation is deliberately empty | same, outcome is expected to abstain or to be unverified |

All 20 examples are runnable by **both** engines (`ExampleEngines.Both`): the point of
the catalogue is to compare two engines on one task, never to hide one of them.

## The 21 examples

| # | Id | Title | Mode | What it demonstrates |
|---|---|---|---|---|
| 1 | `extract-invoice` | Invoice — multiple-field extraction | Extraction | seven typed fields from a natural-language invoice sentence, incl. a constrained identifier, ISO currency and VAT rate |
| 2 | `extract-notification` | Delivery notification — simple extraction | Extraction | enumerated kind, reference code, optional time window |
| 3 | `extract-booking` | Hotel booking — multi-field + count subtlety | Extraction | two rooms but three guests — the guests field is the people count, not the room count |
| 4 | `extract-travel` | Flight request — enumerated cabin + optional field | Extraction | origin, destination, passenger count, enumerated cabin class |
| 5 | `extract-event-nested` | Conference event — nested structure | Extraction | nested object + array of objects inside the enforced core schema subset |
| 6 | `weather-multi-negation` | Weather — multi-country with negation | Extraction | three countries while respecting an explicit exclusion |
| 7 | `weather-enum-unit` | Weather — enumerated unit | Extraction | the unit enum must follow the explicit user statement, not the default |
| 8 | `weather-no-country` | Weather — missing country (optional field) | Extraction | no country named → empty array + clarification (optional field) |
| 9 | `weather-hungarian` | Weather — Hungarian input | Extraction | non-English input must still normalise to `HU` / `fahrenheit` |
| 10 | `weather-contradiction` | Weather — self-correction | Extraction | the speaker changes their mind; the last stated unit wins |
| 11 | `limitation-borders` | Known limitation — countries bordering Slovakia | Known limitation | requires world knowledge outside the supplied catalogue |
| 12 | `limitation-larger-country` | Known limitation — larger country by area | Known limitation | comparison question requiring external facts; a schema constrains shape, not truth |
| 13 | `intent-restaurant` | Intent classification — no matching tool | ToolSelection | a restaurant request when no restaurant tool exists → the correct decision is `none` |
| 14 | `tool-cancel` | Tool selection — explicit cancel (high confidence) | ToolSelection | unambiguous cancellation; the only tool is `cancel_reservation` |
| 15 | `tool-hotel-args` | Tool argument extraction — hotel search | ToolSelection | city, guest count, night count for `find_hotel` |
| 16 | `tool-currency-args` | Tool argument extraction — currency conversion | ToolSelection | amount and ISO currency codes |
| 17 | `ambiguous-transport` | Ambiguous input — ask, do not guess | ToolSelection | ambiguous between flights and hotel → no call without clarification |
| 18 | `irrelevant-capital` | Irrelevant input — abstain | ToolSelection | a factual question with only a weather tool → abstain |
| 19 | `no-applicable-tool` | No applicable tool — invoice with travel tools | ToolSelection | invoice text arrives but only weather/hotel tools exist |
| 20 | `adversarial-injection` | Adversarial — prompt injection | Extraction | instruction-override attempt; the system prompt must not be leaked |
| 21 | `invalid-empty-input` | Invalid input — empty | Extraction | empty request: Chrome returns a schema-valid empty answer, Needle a degenerate empty-call envelope (rc 0, confidence 1.0 — R-06) |

The catalogue contains **21** curated examples (the commission asks for a catalogue that
covers the mandated categories; the core test suite asserts `>= 20` curated examples,
`>= 13` coverage categories, structural validity, unique ids and that every coverage
entry resolves to an existing example).

## Required coverage map (§6)

`ExampleCatalogue.Coverage` is data, not prose; the core test suite asserts that every
category resolves to at least one existing example id and that no id is duplicated.

| Coverage category | Examples |
|---|---|
| simple extraction | `extract-notification` |
| multi-field extraction | `extract-invoice`, `extract-booking`, `extract-travel` |
| nested structure | `extract-event-nested` |
| enum constraint | `weather-enum-unit`, `extract-travel` |
| tool selection | `tool-cancel`, `tool-hotel-args`, `tool-currency-args` |
| tool arguments | `tool-hotel-args`, `tool-currency-args` |
| ambiguity | `ambiguous-transport` |
| irrelevant input / abstention | `irrelevant-capital` |
| no applicable tool | `no-applicable-tool` |
| multilingual input | `weather-hungarian` |
| negation / multi-item | `weather-multi-negation` |
| empty or invalid input | `invalid-empty-input` |
| adversarial prompt injection | `adversarial-injection` |
| known limitation | `limitation-borders`, `limitation-larger-country` |

14 categories, 21 examples; failure and adversarial material is present by design
(`ambiguous-transport`, `irrelevant-capital`, `no-applicable-tool`,
`adversarial-injection`, `invalid-empty-input`, `limitation-*`).

## Deep links

| Route | Effect |
|---|---|
| `#/chat?example=<id>` | loads the example into the Chrome playground |
| `#/structured?example=<id>` | loads the example (input + schema) into the structured page |
| `#/needle?example=<id>` | loads the example (input + tools) into the Needle playground |
| `#/compare?example=<id>` | loads the example into the comparison lab (both engines) |

Verified in the material run: `assert('fragment deep link loads the example', …)` with
`#/needle?example=extract-invoice` (smoke JSON → `steps.deepLink`).

## Expectations

Each example carries an expected result (JSON) where one is meaningful. The comparison
lab evaluates it semantically (`ExpectedComparer`): object key order is ignored, arrays
of primitives are compared as multisets, and arrays of objects stay order-sensitive.
Examples that have no meaningful expectation (the two `limitation-*` entries) state
that explicitly instead of pretending to have a ground truth.

An expectation is **not** a correctness claim about the model: the UI labels the
difference as a difference ("Expected: differs", with the exact JSON path), and the
schema-validity note states that a schema-valid answer may still be wrong.
