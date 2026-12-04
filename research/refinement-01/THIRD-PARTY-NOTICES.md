# THIRD-PARTY-NOTICES — REFINE-01

Date: 2026-12-04. Same third-party components as FEAS-01 (see `research/UPSTREAM.md` and
`src/ExperimentalAdapters/Vendored/PROVENANCE.md`); no new third-party code was added in
REFINE-01. Everything below is downloaded at runtime or referenced as a package, never
committed as weights/binaries.

| Component | Version / revision | License | Source | Used for |
|---|---|---|---|---|
| Cactus engine WASM (`cactus.js`, `cactus.wasm`, `cactus.h`) | 4.1.4 @ `f4ab2741203a282c6e7b89983de2b5e5b2e805a8` | Apache-2.0 | `Cactus-Compute/cactus` (Hugging Face), sha256-pinned | Needle inference in browser |
| Needle 3 weights (`needle3.cact`, 35 335 380 B) | @ `d6c7d6a2e9655505e0f8e23339356dd1705900eb` | Apache-2.0 | `Cactus-Compute/needle3` (Hugging Face), sha256-pinned | model weights |
| CactusNeedleSharp (managed contracts, vendored verbatim) | 0.3.0 @ `a6be373…` | (canonical repo license) | `C:\Users\Laszlos\source\repos\CactusNeedleSharp` (read-only) | protocol/validation/outcome contracts |
| policy-playground (routing/base-href pattern) | @ `442a131…` | — | `C:\Users\Laszlos\source\repos\policy-playground` (read-only) | hash routing, subpath hosting pattern |
| Chrome built-in Prompt API (Gemini Nano in Chrome) | Chrome 158.0.8127.88 | — | installed browser | R-02…R-05, R-11..R-15 experiments |
| .NET SDK / Microsoft.AspNetCore.Components.WebAssembly / Microsoft.JSInterop | 10.0.x | MIT | NuGet | app + adapters |
| Node.js | v24.21.0 | MIT | installed | harness/verification drivers |

SHA-256 pins (verified before every load; see `NeedlePins.cs` / harness `pins.js`):
engine js `707341e4…`, engine wasm `fae56a5a…`, model `c9d915ec…`.
