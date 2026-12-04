# EXPERIMENT-PLAN — E-01…E-11 and methodology

Commission §12 experiment set, mapped to the harness modules in
`experiments/harness/exp/` and the saved results in `experiments/results/`
(append-only; see `EXPERIMENT-LEDGER.md`).

| ID | Question | Module | Result file(s) |
|---|---|---|---|
| E-01 | Chrome Prompt API surface + lifecycle on the installed build | `e01-chrome-capabilities.js` | `e01-chrome-capabilities-*.json` |
| E-02 | Chrome over the shared corpus, config A (free text) and B (schema-constrained) | `e02-chrome-corpus.js` | `e02-chrome-corpus-*.json` |
| E-03 | Corpus run, config A analysis (parse/loose-JSON, semantic scoring) | part of e02 + e09 scoring | e02/e09 results |
| E-04 | Bounded reproduction attempt of the owner-observed `kErrorUnknown` (long-lived session, structured prompts) | `e02-chrome-corpus.js` lifecycle block | e02 `lifecycle.kErrorRuns` |
| E-05 | Needle baseline in WASM over the corpus + truncation boundary probes (256/1024/2048/4096/8192) | `e05-needle-baseline.js` | `e05-needle-baseline-*.json` (7 runs) |
| E-06 | Chrome latency split: create / prompt / streaming TTFB+chunks / context usage / append / clone | `e06-chrome-streaming.js` | `e06-chrome-streaming-*.json` |
| E-07 | Native baseline: same corpus through NuGet CactusNeedleSharp 0.3.0 (native runtime) | `D:\temp\...\e07-native` console app | `e07-native-baseline-2026-12-04.json` |
| E-08 | Resource accounting in the browser (heap, worker, artifact sizes, metrics sanity) | `e08-resources.js` | `e08-resources-*.json` |
| E-09 | Four-config comparison A/B/C/D on the full corpus with matched prompts and deterministic scoring | `e09-four-configs.js` | `e09-four-configs-*.json` (smoke + full) |
| E-10 | Persistence + offline (CDP network emulation offline; Chrome model in profile; artifacts in Cache Storage) | `e10-offline.js` + `verification/e10-offline.mjs` | `e10-persistence-offline-*.json` |
| E-11 | Published Blazor WASM app served as a static site under the `/local-ai-playground/` subpath, driven through the real UI | `verification/e11-blazor.mjs` | `e11-blazor-subpath-static-*.json` (sealed: `…05-16-10-757Z.json`) |

Configs (E-09): **A** Chrome free text · **B** Chrome `responseConstraint` schema ·
**C** Needle tool compilation (WASM) · **D** Chrome free-text output fed into Needle.

## Methodology rules (followed)

1. **Fresh/reset sessions**: Chrome — a new `LanguageModel` session per item
   (E-02/E-09) plus one long-lived session only for the E-04 kError probe; Needle —
   `cactus_reset` + `cactus_init` before every item.
2. **Matched prompts**: all configs use the same corpus system prompt / user
   template (`experiments/corpus/corpus.json`); config D additionally appends A's
   raw text, which is recorded per item.
3. **Per-item records**: id, input, prompt, latency, raw output/envelope, parsed
   form, semantic score, expected value — in every result JSON.
4. **Latency split**: create vs prompt vs stream TTFB/total (E-06); prefill/decode
   tps from the Needle envelope.
5. **No root-cause claims** for `kErrorUnknown` (not reproduced; negative result).
6. **Unavailable measurements recorded as unavailable** (e.g. `peak_ram_mb` in WASM).
7. Model output is untrusted data: **no generated tool call was ever executed**.
8. Deterministic, order-insensitive semantic scoring for country lists; expected
   values are semantic, not byte-exact.
9. Real artifacts only: everything hash-verified against the CactusNeedleSharp 0.3.0
   pins; no mocks anywhere in the harness.
