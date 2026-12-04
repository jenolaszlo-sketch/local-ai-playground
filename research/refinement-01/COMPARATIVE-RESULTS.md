# COMPARATIVE-RESULTS — R-11..R-15

Date: 2026-12-04. Raw: `experiments/refinement/results/r11-refined-corpus-*.json`,
`r11-scoring-*.json`, `r12-*.json`, `r13-*.json`, `r14-*.json`, `r15-*.json`.

## R-11 — refined corpus, 21 items (scored by r11-scoring)

| Config | Correct | A extraction | B tools/abstain | C reasoning | D pipeline | E edge |
|---|---|---|---|---|---|---|
| R-A Chrome free | **0/21** | 0/4 | 0/5 | 0/4 | 0/3 | 0/5 |
| R-B Chrome schema | **13/21** | 4/4 | 2/5 | 2/4 | 0/3 | 5/5 |
| R-C Needle direct | **6/21** | 0/4 | 2/5 | 0/4 | 2/3 | 2/5 |

- R-B: all 21 responses schema-valid (grammar enforcement, R-03). Extraction (A) and edge
  (E) are strong; abstention (r-b1 restaurant) and missing-arg flagging (r-b2 invented
  `adults:2`) fail; reasoning (r-c2 borders gave SK+HU+AT+CZ+PL+RO+HR — includes Slovakia
  itself and two non-neighbors; r-c4 gave both HU and AT) is weak; pipeline inputs (D) are
  extracted with wrong fields (r-d1 city "CZ", year 2024).
- R-C: tool calls where they exist are usually right (r-b3 cancel conf 0.897, r-d1
  direct find_hotel Prague/3/4 conf 0.24), but group A extraction and C reasoning mostly
  hit the 1024 budget with the 9-tool set (`truncated`, rc=1024) — see REFINED-CORPUS note;
  with the minimal 5-tool set (r12) those items complete cleanly.

## R-12 — tool selection / abstention

Chrome toolDecision: r-b1 `none` ✅ (in this run; R-11's earlier run picked find_flights —
variance), r-b2 find_hotel but invented guests, r-b3 cancel ✅, r-b4 find_flights ❌ (should
abstain), r-b5 get_weather but arguments in the wrong shape (`{city:"BUD"}`). Needle
(1024): r-b1 called find_hotel ❌, r-b2/r-b4 correctly suppressed (empty calls) ✅,
r-b3 ✅ conf 0.897, t-hotel ✅ conf 0.417, t-flights ✅ conf 0.457, t-weather-tool and
t-knowledge correctly no-call, t-hotel-missing/t-cancel-hesitant suppressed ✅. Budget
sweep (256/2048/4096) did not change outcomes for the completing items; r-b5/r-c1 with the
9-tool set truncated at every budget (tool-set size, not budget, was the constraint).

## R-13 — reasoning-assisted vs direct

Chrome R-BR (schema + `reasoning` field + step-by-step instruction): r-c1 ✅ HU; r-c2 still
wrong (SK,HU,UA,RS,HR,SI); r-c3 convert_currency USD→JPY with `amount` as string "50"
(schema `arguments` is a free object — type not enforced there); r-c4 still both countries.
Needle step-by-step prompts made things **worse** (r-c3 suppressed/truncated where plain
completed with rc 63). Conclusion: explicit reasoning fields/prompts do not improve either
engine on group C; keep direct prompting, surface `reasoning` when present.

## R-14 — Chrome→Needle intermediate info loss

| Item | Chrome extraction (R-B) | Needle direct | Needle piped (upstream JSON + request) |
|---|---|---|---|
| r-d1 messy booking | wrong: city "CZ", checkIn 2024-12-20, hotel "Unknown" | **find_hotel Prague/3/4** ✅ conf 0.24 | no call (conf 0.018) |
| r-d2 UK fahrenheit | ✅ `{countries:["GB"],unit:"fahrenheit"}` | truncated rc=2048 | no call conf 0.005 |
| r-d3 invoice | ✅ correct fields | no call (abstain) ✅ conf 0 | no call ✅ conf 0.002 |

The pipeline can only lose information: a wrong intermediate (r-d1) turned a correct direct
call into an abstention; even a correct intermediate (r-d2) did not beat direct. **Prefer
direct Needle; use Chrome only for its own schema-constrained outputs.**

## R-15 — controlled latency (5 reps each)

| Config | ms per rep (min…max) | mean |
|---|---|---|
| Chrome free text | 2912…3716 | 3140 |
| Chrome schema (weather) | 2357…3113 | 2518 |
| Needle budget 256 | 1858…1923 | 1889 |
| Needle budget 2048 | 1865…1889 | 1871 |

Needle warm boot+load: ~257 ms; `cactus_init` 5 tools ~6.2 s (rc 474), 9 tools ~17 s
(rc 1109) — init cost scales with the tools JSON. Schema constraint costs Chrome ~nothing
vs free text on short outputs and makes output parseable. Budget beyond the EOS point adds
no latency (256 vs 2048 identical).
