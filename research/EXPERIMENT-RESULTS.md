# EXPERIMENT-RESULTS — measured results

All raw records are in `experiments/results/*.json` (+ `*.jsonl` report streams); this
file summarizes them. Browser = Chrome 158.0.8127.88 via CDP on the experimental
profile; native = E-07 console app.

## E-01 Chrome capabilities

`availability()="available"` (model already in profile, no redownload). Statics
`availability, create`; prototype `contextUsage, contextWindow, oncontextoverflow,
append, clone, destroy, measureContextUsage, prompt, promptStreaming` — no
`inputUsage/inputQuota`; `LanguageModel.params` not a function. create 7.2 s first /
~8 ms after; prompt ~1.06 s; streaming incremental; `responseConstraint` → valid
schema JSON (3.8 s); **`responseJSONSchema` silently ignored (free text, 94.5 s)**;
destroy→prompt = `InvalidStateError`; `temperature:999` accepted; AbortSignal →
`AbortError` @300 ms; clone works.

## E-02/E-03/E-04 Chrome corpus (A/B) + kErrorUnknown probe

19 items, fresh session each, temperature 0 / topK 1. **A**: fenced JSON with wrong
key `temperature_unit`, hallucinated weather for tool items. **B**: 19/19
schema-valid, 2.4–3.9 s; errors: w-borders (HU,RS,SK,AT), w-abstain (["HU"]).
**E-04**: 12/12 structured prompts on one long-lived session OK → **kErrorUnknown NOT
reproduced** (negative result, no root cause claimed).

## E-05 Needle WASM baseline + truncation boundary

Boot 130 ms, `cactus_load` 75–90 ms, `cactus_init` 6.2 s. Genuine envelopes
(prefill ~67 tps, decode ~57 tps in WASM). Truncation (`error_code=truncated`) on
w-single/w-multi/w-borders/w-abstain/w-contradiction/t-knowledge at 256/1024/2048/4096;
w-single completed at **8192** (success, no calls, conf 0.25). Suppressions and
accepted calls as listed in NEEDLE-WASM.md; w-alias-unit emitted `["UK"]` instead of
GB (semantic miss). Empty input → success, no calls, conf 1.0. `peak_ram_mb` garbage
in WASM → recorded unavailable.

## E-06 Chrome streaming/latency/context

create 12.7 s first / 1.06 s second; plain prompt 3.6 s (context 228/9216); streaming
TTFB 410 ms, total 3.48 s, 33 chunks, final text identical to plain; 
`measureContextUsage` 18 tokens; `append` → 4679; `clone` carries context.

## E-07 Native baseline (NuGet CactusNeedleSharp 0.3.0)

Runtime fully integrity-verified (engine SHA-256 `a28490bc…`, model `c9d915ec…`,
confidence calibrated). Same outcome pattern as browser; t-hotel 465 ms @165.6 decode
tps, conf 0.577, peak RAM 150.7 MB; truncated items ~7.0 s. 19/19 items recorded.

## E-08 Resources

JS heap 2→36 MB around engine init+compile; artifact sizes 62,247 + 1,274,011 +
35,335,380 B; one worker; envelope metrics sanity-checked (peak_ram_mb invalid in
WASM confirmed here).

## E-09 Four-config comparison (full corpus, 19 items each, matched prompts)

Semantic matches / scored items (x-invoice, x-travel are informational under the
shared weather schema; some A items unparseable → not scored):

| Config | matches/scored | errors | mean latency |
|---|---|---|---|
| A Chrome free text | **2/14** | 0 | 3.28 s |
| B Chrome schema-constrained | **7/17** | 0 | 2.76 s |
| C Needle (WASM) tool compilation | **6/17** | 0 | 7.60 s |
| D Chrome text → Needle | **2/17** | 0 | 4.31 s |

Notable per-item: B correct on w-single/w-multi/w-alias-unit/w-iso/w-negation/
w-missing/w-contradiction; wrong on w-borders, w-abstain, w-ambiguous and all tool
items (single weather schema cannot express tool selection). C correct on w-iso,
w-ambiguous, w-missing, t-hotel, t-flights, t-cancel-hesitant; truncated on the
long-reasoning items; w-alias-unit → ["UK"]. D mostly abstained (no call) — piping
free text back into the tool compiler adds nothing.

## E-10 Persistence / offline (CDP `Network.emulateNetworkConditions` offline)

`navigator.onLine=false`, fetch fails as expected. **Chrome**: availability still
`"available"`, prompt succeeded in 3.4 s (model persisted in the profile).
**Needle**: engine+model loaded **from Cache Storage only** (`cache:/artifacts/…`
sources, hash-verified), t-hotel compiled correctly (`find_hotel Budapest 2/3`,
success, conf 0.394) in 1.3 s. Fully offline inference works.

## E-11 Blazor prototype on a static host under the subpath

Sealed run `e11-blazor-subpath-static-2026-12-04T05-16-10-757Z.json`: app boots from
`http://127.0.0.1:8322/local-ai-playground/#/`; `/structured` → schema-valid JSON
(HU,AT,PH + celsius) in 4.42 s validated by the vendored schema validator;
`/needle` → artifacts HTTP 200 + hash-verified, `find_hotel(Budapest,2,3)` in 2.33 s,
outcome LowConfidence (0.394 < 0.80); 52 requests, only favicon 404. Earlier runs in
the same file series document the two packaging pitfalls (missing importmap
placeholder; path deep links 404 on a static host) — see STATIC-HOSTING.md.
