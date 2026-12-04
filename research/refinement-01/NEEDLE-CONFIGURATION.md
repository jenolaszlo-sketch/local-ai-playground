# NEEDLE-CONFIGURATION — R-06/R-06b/R-07 (D-03, D-04, D-06)

Date: 2026-12-04. Engine: pinned Cactus 4.1.4 WASM (`cactus.js` 62 247 B /
`cactus.wasm` 1 274 011 B, sha256-pinned) + `needle3.cact` (35 335 380 B, sha256-pinned),
booted in a Web Worker in the harness page. ABI (from the pinned `cactus.h` and the
canonical CactusNeedleSharp `NeedleNative.cs`):

```
int cactus_complete(const char* input, const float* pcm, int samples,
                    int max_new_tokens, char* out, int out_capacity);
```

Raw results: `experiments/refinement/results/r06-needle-budget-*.json`,
`r06b-needle-truncation-*.json`, `r07-native-comparability-*.json`.

## R-06 — token budget / termination matrix (fixed input: hotel booking)

| maxNewTokens | rc (tokens generated) | rawLen | rc==budget | envelope |
|---|---|---|---|---|
| 32 | 31 | 339 | no | ok, conf 0.484 |
| 64…4096 | **62** | 422 | no | ok, conf 0.587, decode ~57 tps |
| 8192 | 60 | **503** | no | ok, **conf 0.25**, different (worse) completion |

- **rc = tokens actually generated** (not the buffer length; the buffer is NUL-terminated,
  `rc < 0` = engine error with the message in the buffer / `cactus_last_error`). Normal
  completions stop at EOS (rc 62 here) regardless of budget ≥ 64 — budget is a cap, not a target.
- A budget of 8192 changed the *content* (extra `convert_currency` call, conf 0.25) — oversized
  budgets are not free; the canonical default is 256 (`Options.cs DefaultMaxNewTokens = 256`),
  1024 is a safe ceiling for these envelopes.
- **outCapacity too small fails closed**: capacity 256 → `rc = -1`, error
  `output buffer is too small: 504 bytes needed`; 1024+ fine. Adapter default 65536.
- Prompt length: empty system init rc 453 (prefill 67.7 tps) vs 750-char catalogue system
  init rc 695 (prefill 60.0 tps) — prefill tps degrades mildly with prompt length; decode
  ~52–58 tps stable.
- Threads (`cactus_set_threads` 1/2/4): decode 49.8 / 51.8 / 52.1 tps — negligible in WASM.
- Empty input: rc 0, envelope `success:true, function_calls:[], confidence:1.0, decode_tps:0.0`
  (degenerate but defined; the managed client rejects empty input itself).
- 200 000-char input: ok, rc 52, envelope `error_code: "truncated"`.

## R-06b — truncation semantics disambiguation

- Output-heavy request (weather for all catalogue countries): rc 81 at budgets
  256/1024/4096 (identical output, conf 0.074) — EOS before budget, no error.
- Single weather: rc 39 for budgets 61…256.
- Huge prompt (9 661-char system, init rc 4686): complete → **rc = 256 = budget exactly**,
  `error_code: "truncated"`, JSON still parsed. So `error_code:"truncated"` flags
  **prompt-side** truncation (sliding window 1024, context 8192 per needle3 config), and
  `rc == maxNewTokens` flags **output-side** budget exhaustion; both can co-occur. Note
  r11 r-e4 showed rc = 1025 with budget 1024 (off-by-one) — classify with `rc >= budget`.
- Native E-07 maps the same signal to `outcome=Failed, error="tool call truncated: token
  budget exhausted", errorCode="truncated"`.

**Contract (implemented in `BrowserNeedleResult` / `IsBudgetExhausted`):** treat
`rc >= maxNewTokens || error_code == "truncated"` as budget-exhausted; keep raw envelope;
never execute calls.

## R-07 — native vs WASM comparability

Replayed the exact E-07 native configuration through WASM (same `tools_system_facts`, same
tools, budget 1024, same prompt construction — `weather_user` with only `__INPUT__`
replaced, leaving the literal `__CATALOGUE__` placeholder, as E-07 did; note the catalogue
placeholder lives in the *system* prompt, which E-07 did not use). Confidence pairs
(native vs WASM): w-single 0.1081/0.0909, w-multi 0.0974/0.0965, w-alias-unit 0.571/0.634,
w-iso 0.165/0.159, w-negation 0.0704/0.0738, w-borders 0.0338/0.0326, w-abstain 0.1214/0.1214,
w-ambiguous 0.0025/0.0026 — same engine revision `f4ab2741…`, same model sha256, so
confidence is comparable within float noise, and the same failure modes reproduce
(w-single/w-multi/w-borders truncate at rc=1024 with `error_code:"truncated"` on both).
Native E-07 reports `peak_ram_mb` 150.7 MB (real); WASM reports −2097151.2 (garbage) —
sanitized to null before the fail-closed parse. Native decode ~165 tps vs WASM ~57 tps on
this box (FEAS-01 E-07/E-08) — throughput differs, semantics do not.

## Model/engine facts (needle3 `config.json` @ d6c7d6a2…, Apache-2.0)

`max_position_embeddings` 8192, `sliding_window` 1024, vocab 8192, engine_version 3.1.0,
121 M params, quantization embedding=4/mhc=4/default=2, confidence head present and
calibrated (E-07 runtime info: `HasConfidenceHead: true, ConfidenceCalibrated: true`).
