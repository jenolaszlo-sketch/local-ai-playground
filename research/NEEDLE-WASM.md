# NEEDLE-WASM — Needle 3 in the browser via the pinned Cactus WASM engine (E-05, E-07, E-08)

Engine/model: upstream Cactus 4.1.4 WASM pair + `needle3.cact`, both SHA-256-verified
in the browser before `cactus_load` (pins in `research/UPSTREAM.md`). The engine runs
in a dedicated Web Worker (UI stays responsive); the same ABI as the native binding is
used (`experiments/harness/lib/needle-wasm.js`, `src/LocalAIPlayground/wwwroot/js/lai-needle.js`).

## E-05 — baseline run over the corpus (maxtokens = 256 and 1024, plus probes)

Engine lifecycle in the browser (measured): artifact download+verify (local server)
~150 ms for js/wasm, **model fetch 35,335,380 B verified**, worker boot **~130 ms**,
`cactus_load` **~75–90 ms**, `cactus_init` (5 tools + system facts) **~6.2 s**.

Envelope semantics were genuine Needle 3: `type`, `function_calls`, `suppressed_calls`,
`validation{ungrounded, negation}`, `confidence`, `reason`, `reasoning`, `prefill_tps`
(~67), `decode_tps` (~57), `peak_ram_mb`.

### Token-budget truncation (measured boundary)

`error_code: "truncated"`, error `"tool call truncated: token budget exhausted"`:

| maxNewTokens | items truncated (of the weather/knowledge set) | wall time |
|---|---|---|
| 256 | w-single, w-multi, w-borders, w-abstain, w-contradiction, t-knowledge, … | ~5 s |
| 1024 | same set | ~19–20 s |
| 2048 | w-single, t-knowledge | ~36.7 s |
| 4096 | w-single | ~72 s |
| 8192 | w-single **completed**: `success=true`, no calls, confidence 0.25 | ~1.1 s (stopped early) |

So the truncation is a **reasoning-length** effect: the model spends its budget on
chain-of-thought and hits the cap before emitting the tool call. Weather items with
the full catalogue system prompt did not complete even at 4096 tokens.

### Behaviour on items that did complete at 1024

- Suppressions fire: `negation=true` on t-weather-tool; ungrounded args on
  t-hotel-missing; `suppressed_calls` on w-negation, t-currency, t-cancel-hesitant,
  w-ambiguous (invented "US").
- Accepted calls: w-alias-unit → `countries:["UK"]` (semantic miss: expected GB;
  the catalogue maps UK→GB but the model emitted the alias), w-iso (conf 0.159),
  t-hotel (conf 0.587, `find_hotel{city:Budapest,guests:2,nights:3}` — correct),
  t-flights (conf 0.675, correct).
- Empty input → `success=true`, empty calls, confidence 1.0.
- **`peak_ram_mb` is garbage in WASM** (`-2097151.9` on success, `0.0` on truncation):
  recorded as *unavailable* per methodology (see KNOWN-LIMITATIONS).

## E-07 — native baseline (same corpus, published NuGet CactusNeedleSharp 0.3.0)

Console app in the disposable workspace, native Cactus 4.1.4 shared library, same
pinned `needle3.cact`. Runtime identity fully verified
(`RuntimeIntegrityVerified=true`, model `c9d915ec…`, `ConfidenceCalibrated=true`).

- Same outcome pattern as the browser run (same items truncate, same suppressions,
  same accepted calls) → **the WASM engine executes the same model faithfully**.
- Native is faster: truncated items ~7.0 s (vs ~19–20 s in WASM); t-hotel 465 ms
  with **decode_tps 165.6** (vs ~57–58 in WASM) — roughly **3×** on this 18-core
  machine; the WASM build is single-threaded by construction.
- Native reports a real `peak_ram_mb` (150.7 MB for t-hotel) where WASM cannot.
- Confidence values match across transports (t-hotel 0.577 native vs 0.587 browser —
  same model, minor numeric jitter).

## E-08 — resource accounting in the browser

- JS heap: 2 MB before engine init → 36 MB after init, still 36 MB after a
  compilation (model lives in the worker's WASM heap, not JS heap).
- Artifact footprint: engine js 62,247 B + wasm 1,274,011 B + model 35,335,380 B
  (~36.7 MB total), plus the Chrome on-device model ~4,072 MB in the profile.
- One Web Worker for the engine; Chrome AI runs on the browser's own threads.

## Verdict

Needle 3 in WASM is **functionally genuine** (same envelopes, same calls, same
suppressions as native) and practical for tool-call-sized outputs; its limits are the
token budget (long reasoning truncates) and single-threaded throughput, both recorded
with numbers above.
