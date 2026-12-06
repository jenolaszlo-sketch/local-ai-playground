# D-QUAL-09 — Licensing and Asset Provenance

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. Asset inventory and licenses

| Asset | Source | License | Redistributed? | Provenance verified |
|---|---|---|---|---|
| CactusNeedleSharp managed (vendored) | `CactusNeedleSharp` 0.3.0 | Apache-2.0 | Yes (source copy) | ✅ 8/11 byte-identical, 3 mechanical diffs |
| Cactus 4.1.4 WASM (`cactus.js`, `cactus.wasm`) | Cactus-Compute/cactus `releases/4.1.4/wasm` | Apache-2.0 | No (external fetch) | ✅ SHA-256 pinned |
| Needle 3 weights (`needle3.cact`) | Cactus-Compute/needle3 | Apache-2.0 | No (external fetch) | ✅ SHA-256 pinned |
| .NET 10 Blazor runtime | Microsoft | MIT | Yes (published) | ✅ SDK |
| Blazor bootstrap (`blazor.webassembly.js`) | Microsoft | MIT | Yes (published) | ✅ SDK |
| Browser `LanguageModel` (Gemini Nano) | Google Chrome | Proprietary (browser-managed) | No (browser API) | N/A |

## 2. Vendored CactusNeedleSharp analysis

**Source:** `CactusNeedleSharp` 0.3.0, commit `a6be373`, tag `v0.3.0`, Apache-2.0.

**Files copied to `src/ExperimentalAdapters/Vendored/`:**

| File | Upstream path | Status | Notes |
|---|---|---|---|
| `Abstractions.cs` | `Abstractions.cs` | Modified | XML doc → plain text; omitted `INeedleClientFactory` |
| `Exceptions.cs` | `Exceptions.cs` | Identical | |
| `JsonSchemaGenerator.cs` | `JsonSchemaGenerator.cs` | Identical | |
| `NeedleArgumentSchema.cs` | `Serialization/NeedleArgumentSchema.cs` | Identical | |
| `NeedleJsonContext.cs` | `Serialization/NeedleJsonContext.cs` | Modified | Removed worker-protocol `[JsonSerializable]` entries |
| `NeedleProtocol.cs` | `Serialization/NeedleProtocol.cs` | Identical | |
| `NeedleSystemFacts.cs` | `NeedleSystemFacts.cs` | Identical | |
| `NeedleTool.cs` | `NeedleTool.cs` | Identical | |
| `NeedleToolCallExtensions.cs` | `NeedleToolCallExtensions.cs` | Identical | |
| `Options.cs` | `Options.cs` | Modified | XML doc → plain text |
| `Validation.cs` | `Validation.cs` | Identical | |

**Modifications:** Only mechanical (doc comments, omitted native-only types). **No logic changes.**

**License compliance:** Apache-2.0 permits copying and modification with attribution. `PROVENANCE.md` documents all changes. License text included in `research/licenses/cactus-LICENSE-Apache-2.0.txt`.

## 3. Model weights redistribution

**Critical finding:** Model weights (`needle3.cact`, 35 MB) are **not redistributed** in the repository.

| Aspect | Status |
|---|---|
| Weights in repo | ❌ No (`.gitignore` excludes `artifacts/`, `*.cact`) |
| Weights in publish | ❌ No |
| Weights fetched at runtime | ✅ Yes (pinned HF URLs or local mirror) |
| License permits redistribution | ✅ Apache-2.0 (Cactus-Compute/needle3) |
| Redistribution performed | ❌ No — fetched at runtime from authoritative source |

**Conclusion:** No redistribution of model weights occurs. The application fetches them from the canonical Hugging Face repository at first use (with explicit `allowRemote` opt-in), verifying SHA-256. This avoids any redistribution licensing ambiguity.

## 4. WASM binary redistribution

| Asset | Redistributed? | License | Notes |
|---|---|---|---|
| `cactus.js` (62 KB) | No — external fetch | Apache-2.0 | Pinned SHA-256 |
| `cactus.wasm` (1.3 MB) | No — external fetch | Apache-2.0 | Pinned SHA-250 |
| Blazor WASM (`_framework/*.wasm`) | Yes — published | MIT | Part of .NET SDK |

**WASM binaries** are fetched at runtime from pinned locations, not committed to the repository. The Blazor runtime WASM files are published as part of the .NET SDK output (MIT licensed).

## 5. Third-party JavaScript

| Dependency | Source | License | In repo |
|---|---|---|---|
| None | — | — | — |

**No npm, no CDN, no third-party JS.** All interop code (`lai-chrome.js`, `lai-needle.js`, `lai-env.js`, `lai-routing.js`) is authored for this project.

## 6. License attribution in distribution

| Artifact | Attribution included |
|---|---|
| Published site | No (not deployed) |
| Source repo | `PROVENANCE.md`, `research/licenses/` |
| `README.md` | Links to upstream, license references |

**If deployed:** Would need to include `NOTICE` file with Apache-2.0 attributions for CactusNeedleSharp, Cactus WASM, and Needle weights. The `research/licenses/` directory contains the full license texts.

## 7. Unresolved licensing questions

| Question | Status |
|---|---|
| Chrome `LanguageModel` output licensing | Google proprietary — output not redistributed, treated as user data |
| Model output as derivative work | Unresolved in general; app treats output as user data, not redistributed |
| Apache-2.0 patent clause for WASM | Applies — Cactus-Compute grants patent license |

**No material licensing blockers** for source distribution. Binary/deployment redistribution of model weights would require explicit permission (not done here).

## 8. Conclusion

- ✅ All vendored code properly attributed under Apache-2.0
- ✅ No model weights redistributed (fetched at runtime from canonical source)
- ✅ No WASM binaries redistributed in repo (fetched at runtime)
- ✅ Blazor runtime MIT licensed, published via SDK
- ✅ No third-party JavaScript dependencies
- ✅ License texts preserved in `research/licenses/`
- ⚠️ If deployed, would need `NOTICE` file with Apache-2.0 attributions

**No material licensing blockers for source distribution.** Deployment would require adding attribution notices.

**D-QUAL-09 admitted for terminal report.**
