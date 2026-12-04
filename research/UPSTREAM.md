# UPSTREAM — canonical repositories and pinned upstream artifacts

## Canonical repositories (read-only inputs, verified unchanged at seal time)

| Repository | Commit | Branch | State at seal |
|---|---|---|---|
| `C:\Users\Laszlos\source\repos\CactusNeedleSharp` | `a6be373` | `main` | clean, no local modifications |
| `C:\Users\Laszlos\source\repos\policy-playground` | `442a131` | — | clean |

CactusNeedleSharp is the source of truth for the engine/model pins
(`src/CactusNeedleSharp/Artifacts/HuggingFaceNeedleArtifactProvider.cs`,
`docs/cactus-native-4.1.4-manifest.json`, manifest SHA-256
`ab948753f08e54d2b24dd04830dcb984885524ab3bd1e9da3bf207276ab62eb6`).
policy-playground is the canonical pattern for a Blazor WASM app on GitHub Pages
(absolute base href, fragment routing, `.nojekyll`/`404.html`, gzip not brotli, no
COOP/COEP headers).

## Upstream engine: Cactus 4.1.4 (WASM build) — "Alternative A"

- Repository: `Cactus-Compute/cactus` on Hugging Face, immutable revision
  `f4ab2741203a282c6e7b89983de2b5e5b2e805a8`
- Path: `releases/4.1.4/wasm/{cactus.js, cactus.wasm, cactus.h}`
- License: Apache-2.0 (`research/licenses/cactus-LICENSE-Apache-2.0.txt`)

| File | Size (bytes) | SHA-256 |
|---|---|---|
| `cactus.js` | 62,247 | `707341e44776ab0eb8dfc8f6a579ed5ac41e2ffc6419a18012f61619a6dfc70c` |
| `cactus.wasm` | 1,274,011 | `fae56a5aae883224e8b196d2bc2fcd6ba1db5347ed2fcfd733f545775c7d3be0` |
| `cactus.h` | 1,721 | `9be7eb25b1d89180495d04a0d2c27053f282dac85add50cacc48d73302819d9d` |

Downloaded to `D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\artifacts\wasm-4.1.4\` and
hash-verified before every use. The glue is a **classic script** (loaded in a worker
via `importScripts(blobUrl)`, not dynamic `import()`) and the build is
**single-threaded**: no `SharedArrayBuffer`/pthreads in the glue, so it runs on GitHub
Pages **without COOP/COEP headers** (verified: `crossOriginIsolated=false`,
`SharedArrayBuffer` undefined in the harness environment).

ABI exports used (identical to CactusNeedleSharp's native binding):
`cactus_load(ptr, BigInt(len))`, `cactus_init(system, tools_json, 0)`,
`cactus_complete(input, 0, 0, max_new_tokens, out, out_capacity)`, `cactus_reset()`,
`cactus_last_error()`, `cactus_set_threads(n)`, `cactus_models()`.
Output buffer is NUL-terminated; `rc != length`; negative `rc` = error.

## Upstream model: Needle 3 (`needle3.cact`) — "Alternative A"

- Repository: `Cactus-Compute/needle3` on Hugging Face, immutable revision
  `d6c7d6a2e9655505e0f8e23339356dd1705900eb`
- File: `needle3.cact`, 35,335,380 bytes, SHA-256
  `c9d915eca282ed42d1a09b143b592adb4cc6744ffe2d294adf5cfc5548170c38`
- License: Apache-2.0 (`research/licenses/needle3-LICENSE-Apache-2.0.txt`)

This is exactly the engine+model pair that **CactusNeedleSharp 0.3.0** pins, so the
browser run executes the same engine version and the same weights as the native
library — which is what makes the E-05 (browser WASM) vs E-07 (native) comparison
meaningful.

## Published package used for the native baseline (E-07)

- `CactusNeedleSharp` **0.3.0** from nuget.org (136,643-byte nupkg, HTTP 200),
  assembly informational version `0.3.0+af4ab60c4ce8430495a07e62ecd46b3e5df9c8e3`.
  Its native engine wheel resolved to runtime SHA-256
  `a28490bc7826c7b0ee9c51bc3092a26ec935a85d08ea82a7ed3593fadde5b381`
  (`RuntimeIntegrityVerified=true`), model SHA-256 `c9d915ec…`
  (`ModelIntegrityVerified=true`, `HasConfidenceHead=true`,
  `ConfidenceCalibrated=true`).

## Wire protocol (as observed on the wire, identical in WASM and native)

- `cactus_init` tools argument: camelCase JSON array `[{name, description, parameters}]`.
- Envelope: `{type, success, function_calls:[{name,arguments}], suppressed_calls,
  validation:{ungrounded, negation}, confidence, reason, reasoning, error, error_code,
  prefill_tps, decode_tps, peak_ram_mb}`.
- Outcome classification (vendored `ToolCallCompilation.GetOutcome`, policy minimum
  confidence 0.80): refusal/suppressed/negation/ungrounded → `Suppressed`;
  no calls → `NoCall`; confidence ≥ 0.80 → `Success`; otherwise `LowConfidence`;
  `success=false` → `Failed`.
