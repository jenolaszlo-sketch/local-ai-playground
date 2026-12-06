# D-QUAL-10 — Privacy and Security Assessment

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. Network activity analysis

**Test conditions:** Published app served under `/local-ai-playground/`, real Chrome 158 via CDP, full smoke test executed.

| Category | Requests | Details |
|---|---|---|
| Total responses | 60 | |
| Application origin | 60 | All same-origin |
| Non-200 responses | 0 | |
| External requests | 0 | No third-party calls |
| Artifact requests | 3 | `/artifacts/wasm-4.1.4/cactus.js`, `/artifacts/wasm-4.1.4/cactus.wasm`, `/artifacts/model/needle3.cact` (all 200) |
| Framework requests | 52 | `_framework/*`, WASM, bootstrap |
| Console errors | 0 | |

**No requests to:** analytics, telemetry, CDN, external APIs, Hugging Face (unless `allowRemote` opt-in), authentication services.

## 2. Data transmission

| Data type | Transmitted? | Where |
|---|---|---|
| User prompts | ❌ No | Processed locally in browser |
| Model outputs | ❌ No | Rendered in UI only |
| Example selections | ❌ No | Local state only |
| Diagnostics export | ❌ No | User-initiated download only |
| Theme preference | ❌ No | `localStorage` only |
| Browser fingerprint | ❌ No | Not collected |

**No data leaves the browser** unless the user explicitly saves an export file.

## 3. Model interaction privacy

| Engine | Model location | Data flow |
|---|---|---|
| Chrome Prompt API | On-device (browser profile) | User prompt → `LanguageModel` → response; never leaves browser |
| Needle WASM | In-browser WASM worker | User input → WASM worker → envelope; weights loaded locally |

**No prompt/input data sent to Google, Cactus-Compute, or any third party.**

## 4. Export privacy

| Export type | Contents | Initiation |
|---|---|---|
| Diagnostics JSON | Engine states, lifecycle history, diagnostics log, run history, browser env, cached artifact list | User clicks "Export diagnostics JSON" |
| Experiment record | Single run: input, schema/tools, raw+parsed response, timings, engine details, env snapshot | User clicks "Export" on run history or result panel |

**User-initiated only.** No automatic export, no background sync.

## 5. Storage inspection

| Storage | Contents | Cleared by |
|---|---|---|
| `localStorage` | `lai-theme` (user theme preference) | User clears site data |
| `Cache Storage` (`lai-artifacts-v1`) | Needle artifacts (JS, WASM, model) — SHA-256 verified | User clears site data, or `laiNeedle.terminate()` |
| Browser profile | Chrome on-device model (~4 GB) | Browser settings |
| IndexedDB | None used | — |
| Cookies | None used | — |

**No persistent identifiers** beyond user's theme preference.

## 6. Security inspection

| Vector | Assessment | Mitigation |
|---|---|---|
| XSS via model output | Model output rendered as text (not HTML) | `innerText` used, no `innerHTML` with model data |
| JSON injection | Model output parsed as JSON, validated | `SchemaValidator` fail-closed; raw output shown separately |
| Tool call execution | Generated calls **never executed** | Application has no execution endpoint |
| WASM memory safety | WASM sandboxed by browser | Native Cactus memory managed by WASM |
| Worker communication | `postMessage` with structured data | No `eval`, no dynamic code |
| CSP | Not set (static host) | No inline scripts except pre-paint theme |
| COOP/COEP | Not set | Not required (single-threaded WASM) |

## 7. Adversarial input handling

| Test | Result |
|---|---|
| Prompt injection in extraction (`qual-injection-01`) | Schema constrains output; system prompt not leaked in output |
| Prompt injection in tool call (`qual-injection-02`) | Tool selection constrained by schema; injection ignored |
| Oversized input | Handled by engine limits (Chrome 9,216 tokens, Needle budget) |
| Malformed JSON from model | Fail-closed parsing rejects invalid envelopes |
| Schema confusion | `SchemaValidator` validates locally; "validity ≠ correctness" note |

## 7. Browser/OS behavior (outside app control)

| Behavior | App control |
|---|---|
| Chrome model download | Browser-managed; app only observes state |
| Chrome profile sync | Browser-managed; app cannot control |
| OS memory management | Outside app scope |
| Hardware fingerprinting | Browser exposes `navigator` properties |

## 8. Conclusion

| Property | Status |
|---|---|
| No external network requests | ✅ Verified (0/60) |
| No telemetry/analytics | ✅ None present |
| User data never transmitted | ✅ All processing local |
| Export user-initiated only | ✅ Verified |
| No persistent tracking | ✅ Only theme in `localStorage` |
| Model output not executed | ✅ Calls never executed |
| XSS/Injection mitigated | ✅ Text rendering, fail-closed parsing |
| CSP/COOP/COEP | ⚠️ Not set (not required for this threat model) |

**No privacy or security blockers** for public distribution. The application correctly keeps all inference local and user-initiated.

**D-QUAL-10 admitted for terminal report.**
