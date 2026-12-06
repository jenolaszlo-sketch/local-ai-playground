# D-QUAL-02 — Independent Source and Architecture Assessment

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. PlaygroundCore contracts

### 1.1 Example catalogue (`src/PlaygroundCore/Examples/ExampleCatalogue.cs`)

**Structure:** 21 `PlaygroundExample` records, each with:
- `Id` (stable, unique — validated by tests)
- `Title`, `Category`, `Mode` (`Extraction` | `ToolSelection`), `Engines` (all `Both`)
- `Input`, `SystemPrompt`, `SchemaJson` (Extraction), `ToolsJson` (ToolSelection)
- `ExpectedJson` (where meaningful; `limitation-*` have none)
- `Notes` referencing REFINE-01 findings

**Coverage map (`Coverage` dictionary):** 14 categories, each resolving to ≥1 example id:
- Simple extraction: `extract-notification`
- Multi-field extraction: `extract-invoice`, `extract-booking`, `extract-travel`
- Nested structure: `extract-event-nested`
- Enum constraint: `weather-enum-unit`, `extract-travel`
- Tool selection: `tool-cancel`, `tool-hotel-args`, `tool-currency-args`
- Tool arguments: `tool-hotel-args`, `tool-currency-args`
- Ambiguity: `ambiguous-transport`
- Irrelevant input / abstention: `irrelevant-capital`
- No applicable tool: `no-applicable-tool`
- Multilingual input: `weather-hungarian`
- Negation / multi-item: `weather-multi-negation`
- Empty or invalid input: `invalid-empty-input`
- Adversarial prompt injection: `adversarial-injection`
- Known limitation: `limitation-borders`, `limitation-larger-country`

**Validation:** `ExampleCatalogue.Validate()` asserts structural integrity, unique ids, coverage resolution, mode-schema/tool consistency, non-empty notes, valid JSON expectations, required failure/adversarial presence, and tool-decision schema completeness. All PASS.

**Assessment:** The catalogue is data, not code — editable in UI, usable as deep links (`#/route?example=<id>`), and drives the comparison lab with engine-specific task descriptions (`DescribeTask(example, chrome)`). No hard-coded UI coupling. **Well-structured.**

### 1.2 Engine lifecycle (`src/PlaygroundCore/Engines/EngineLifecycle.cs`)

**State machine:** 9 states (`Unknown`, `Unavailable`, `DownloadRequired`, `Downloading`, `Ready`, `Running`, `Failed`, `Cancelled`, `Disposed`) with explicit allow-map.

| From | Allowed transitions |
|---|---|
| Unknown | Unavailable, DownloadRequired, Ready, Disposed |
| Unavailable | Unknown, Disposed |
| DownloadRequired | Downloading, Disposed |
| Downloading | Ready, Failed, Cancelled, Disposed |
| Ready | Running, Failed, Disposed |
| Running | Ready, Failed, Cancelled, Disposed |
| Failed | Unknown, DownloadRequired, Downloading, Disposed |
| Cancelled | Ready, Unknown, Disposed |
| Disposed | (terminal) |

**Properties:**
- `TryTransition` returns `false` on illegal/repeated transition (no event)
- `Transition` throws on illegal transition (programming errors only)
- Every real transition emits `LifecycleChange` (engine, from, to, reason, timestamp, error)
- `ResetForRetry` returns `Failed` → `Unknown` for re-probe

**Thread safety:** `lock(_gate)` guards state and `LastError`.

**Tests:** 27 lifecycle checks cover all legal edges, illegal refusals, idempotent same-state, error retention, `Disposed` terminality, and `Failed` → `Unknown` retry path. **All PASS.**

**Assessment:** The state machine is explicit, validated, and auditable. The UI binds directly to `EngineLifecycle.State` and `LastError`; no inferred states. **Solid.**

### 1.3 RunGuard (`src/PlaygroundCore/Execution/RunGuard.cs`)

**Mechanism:** Monotonic `(Id, Generation)` token per run.
- `Begin()` → increments generation, invalidates all prior tokens
- `IsCurrent(token)` → true iff `Id == _active && Generation == _generation`
- `Cancel(token)` → invalidates active run (user Stop/Reset)
- `Complete(token)` → closes active run, generation unchanged
- `InvalidateAll()` → used on dispose

**Thread safety:** `lock(_gate)`.

**Tests:** 10 checks cover token invalidation on new run, cancel active/stale, complete active/stale, generation monotonicity, run-id uniqueness. **All PASS.**

**Assessment:** This is the correct stale-response protection. A slow response from run N cannot overwrite the UI state of run N+1 because its token is no longer current. The guard is used by Chat, Structured, Needle, and Compare pages. **Correct.**

### 1.4 Capability matrix (`src/PlaygroundCore/Engines/CapabilityMatrix.cs`)

**Data-driven:** `EngineCapability` records for Chrome and Needle with 12 boolean/string fields and `Limitations` arrays.

| Capability | Chrome | Needle |
|---|---|---|
| Conversation | true | false |
| Streaming | true | false |
| UserCancellation | true | false |
| NativeToolSelection | false | true |
| StructuredOutput | true | true |
| StructuredOutputMechanism | "responseConstraint" | "native tools / extraction tool" |
| ContextTokens | 9216 | N/A |
| ModelDownload | "~4 GB per profile" | "~35 MB engine+model" |
| Limitations | 6 items | 7 items |

**Rendered** on Overview and Diagnostics pages. **Assessment:** Honest, per-engine, no capability fabrication. **Good.**

### 1.5 Diagnostics log (`src/PlaygroundCore/Diagnostics/DiagnosticLog.cs`)

**Bounded in-memory log:** capacity 1,000 entries (FIFO), `DiagnosticEntry` records (timestamp, level, engine, category, message, details dict).

**Thread safety:** `LinkedList` + `lock`, `Changed` event for UI binding.

**Tests:** 6 checks cover capacity enforcement, FIFO eviction, engine filter, details survival, change events, clear. **All PASS.**

**Assessment:** Sufficient for the declared scope. Not a persistent store — user exports to persist. **Appropriate.**

### 1.6 ExperimentRecord export (`src/PlaygroundCore/Export/ExperimentRecord.cs`)

**Schema:** `record_version = "1.0"`, snake_case JSON, includes:
- Identity: `experiment_id`, `generated_at_utc`, `app_version`, `engine`, `engine_version`
- Example: id, title, category, mode (as edited at runtime)
- Input: edited text + system prompt
- Task: engine-specific description (`DescribeTask`)
- Schema/tools/expectation: exact JSON used
- Result: `outcome`, `raw_response`, `parsed_response` (`JsonNode`)
- Validation: `ran`, `valid`, `errors[]`
- Engine details: Chrome (availability, temperature, topK, abort, download) / Needle (confidence, rc, tokens, maxNewTokens, errorCode, outcomeClass, suppressed, toolCount)
- Timing: `init_ms`, `inference_ms`, `total_ms`, clock description
- Environment: UA, platform, language, theme, viewport, DPR, concurrency, online, pageUrl
- Notes: free-form (e.g., "confidence is advisory")

**Serializer:** `JsonNamingPolicy.SnakeCaseLower`, `DefaultIgnoreCondition.WhenWritingNull`, indented.

**Tests:** 9 checks cover app version, snake_case keys, parsed response inclusion, absent chrome details omission, engine recording, round-trip scalars, nested details, parsed JSON tree, filename safety, schema version, chrome details only on chrome records, engine-specific task description. **All PASS.**

**Assessment:** Verbose by design — enables third-party reproduction. No telemetry, no upload. User-initiated download only. **Correct.**

### 1.7 ExpectedComparer (`src/PlaygroundCore/Comparison/ExpectedComparer.cs`)

**Semantics:**
- Object key order: irrelevant
- Primitive arrays: multiset (order irrelevant)
- Object arrays: order-sensitive
- Numbers: value comparison (`1 == 1.0`)
- Missing/unexpected/extra: reported with JSON path
- No expectation: matches everything
- Empty actual: never matches an expectation
- Invalid actual JSON: reported as difference

**Returns:** `Match` bool + `Differences` list (path, expected, actual, kind).

**Tests:** 10 checks cover all semantics. **All PASS.**

**Assessment:** Matches the declared comparison methodology. Does not conflate schema validity with semantic correctness. **Correct.**

---

## 2. Application architecture

### 2.1 Routes (7, all fragment-based)

| Route | Page | Purpose |
|---|---|---|
| `#/` | `Home.razor` | Overview + capability table |
| `#/examples` | `Examples.razor` | Catalogue picker (21 entries) |
| `#/chat` | `Chat.razor` | Chrome conversation (system prompt, streaming, stop, reset) |
| `#/structured` | `Structured.razor` | Chrome structured output (editable schema, raw+parsed, validation, timing) |
| `#/needle` | `Needle.razor` | Needle playground (init with progress, editable input/schema/tools, raw+parsed, diagnostics, latency) |
| `#/compare` | `Compare.razor` | Comparison lab (shared input, engine-specific tasks, side-by-side, expected comparison, init vs inference timing) |
| `#/diagnostics` | `Diagnostics.razor` | Engine facts, browser env, capability matrix, lifecycle history, diagnostics log, run history, JSON export |

**Routing:** `lai-routing.js` (hash-based) + `App.razor` `Router`. Deep links via `?example=<id>` query in hash.

### 2.2 EngineRegistry (`src/LocalAIPlayground/Services/EngineRegistry.cs`)

**Single source of truth** for both engines:
- `ChromeLifecycle` / `NeedleLifecycle` (`EngineLifecycle` instances)
- `ChromeAvailability` / `NeedleInitialized` / `NeedleCached` / provenance
- `ChatSessionReady`, `ChatTurns`, `ChromeSessionCreateMs`
- `NeedleBootMs`, `NeedleLoadMs`, `NeedleInitMs`, `NeedleError`
- `LifecycleHistory` (merged, newest-first, 40 displayed)
- `Diagnostics` (`DiagnosticLog` instance)
- `Changed` event for UI binding

**Probe/initialization logic:**
- Chrome: `ProbeAsync()` → `availability()` → state machine; session creation on first use (may download model)
- Needle: `EnsureReadyAsync(progress, ct)` → byte-level progress → `initialize()` → WASM boot + load + compile → `Ready`

**Cancellation:** Chrome `AbortAsync()` → `laiChrome.abort(handle)` → per-prompt `AbortController`.

**Assessment:** Centralized, no duplicated logic. State transitions are explicit and logged. **Well-architected.**

### 2.3 ResultExporter (`src/LocalAIPlayground/Services/ResultExporter.cs`)

**In-memory run history** (`List<ExperimentRecord>`) + browser download via `lai.download(filename, text, mime)`.

**ExportPayloadAsync** builds diagnostics export with environment, engines, capabilities, lifecycle, diagnostics log, runs, cached artifacts.

**Assessment:** No backend, no telemetry. User-initiated only. **Correct.**

### 2.4 UI components

| Component | Purpose |
|---|---|
| `EngineBadge.razor` | Live state badge per engine (color-coded by state) |
| `ExamplePicker.razor` | Catalogue selector with search, loads example into current page |
| `ResultPanel.razor` | Raw/parsed tabs, validation badge, export button, timing |

**Theme:** CSS custom properties, inline pre-paint script in `index.html`, `localStorage` persistence, `prefers-color-scheme` fallback. **Works.**

**Responsive:** CSS media queries at 620px breakpoint, mobile viewport tested in smoke. **Works.**

**Accessibility:** Skip link, semantic landmarks, labelled controls, visible focus, `aria-live` for streaming, color-scheme meta. **Adequate.**

---

## 3. Adapter changes (bounded, justified)

### 3.1 Chrome adapter (`ChromeAiClient.cs`, `lai-chrome.js`)

| Change | Rationale |
|---|---|
| `ChromeAiSession.AbortAsync()` | C# entry point for user cancellation |
| `laiChrome.abort(handle)` | JS interop to abort the in-flight prompt |
| Per-handle `AbortController` in `create`/`prompt`/`promptStream` | FEAS-01 E-01: Prompt API honours `AbortSignal` → `AbortError` |
| `finally` clears controller | Prevents double-abort |
| `destroy` aborts pending controller | Cleanup on session teardown |
| `clone` preserves controller structure | New session gets fresh controller |

**No other changes.** Session management, streaming, context, clone/destroy unchanged.

### 3.2 Needle adapter (`NeedleWasmClient.cs`, `BrowserNeedleClient.cs`, `lai-needle.js`)

| Change | Rationale |
|---|---|
| `NeedleDownloadProgress` DTO | Byte-level progress for UI |
| `NeedleInitResult.Cached` flag | Distinguishes cached vs fresh init |
| `EnsureInitializedAsync(progress, ct)` overload | Reports progress during artifact fetch |
| `CompileDetailedAsync` returns `SessionInitMs` + `RawEnvelope` | Init vs inference timing, raw envelope for diagnostics |
| `BrowserNeedleResult` adds `SessionInitMs`, `RawEnvelope` | Same |
| `lai-needle.js`: `CACHE_NAME = 'lai-artifacts-v1'` | Cache Storage key |
| `fetchVerified` → cache-first, SHA-256 re-verify | R-17: offline re-verification |
| `download()` with `ReadableStream` + progress | Observable download progress |
| `worker.onerror` / `onmessageerror` | Fail pending calls instead of hanging |
| `cachedArtifacts()` | Diagnostics export |
| `lastInit` provenance includes `cached` flags | Full provenance in export |

**No changes to:** WASM ABI calls, envelope parsing, schema validation, confidence policy.

### 3.3 New JS surface (`lai-env.js`)

- `lai.env()` → browser facts for export
- `lai.theme.get/set/init` → theme with persistence
- `lai.download()` → blob download helper
- `lai.copy()` → clipboard helper

**No network, no analytics, no storage beyond theme.**

---

## 4. Browser interoperability

### 4.1 Chrome Prompt API (`LanguageModel`)

| Feature | Used | Notes |
|---|---|---|
| `LanguageModel.availability()` | ✅ | Returns `available` / `downloadable` / `unavailable` |
| `LanguageModel.create({ systemPrompt, initialPrompts, temperature, topK })` | ✅ | Per-session; `temperature`/`topK` accepted but not validated by Chrome |
| `session.prompt(input, { signal, responseConstraint })` | ✅ | Streaming via `promptStreaming` |
| `session.promptStreaming(input, { signal, responseConstraint })` | ✅ | Async iterable |
| `session.clone()` | ✅ | New session from same context |
| `session.destroy()` | ✅ | Releases session |
| `session.measureContextUsage(input)` | ✅ | Returns usage/window |
| `session.contextUsage` / `contextWindow` | ✅ | Observed 9,216 window |
| `AbortSignal` | ✅ | Per-prompt; `AbortError` on abort |

**Not used:** `responseJSONSchema` (ignored by Chrome, R-02), create-time schema constraints (not enforced, R-04).

### 4.2 Needle WASM (Cactus 4.1.4)

| Export | Used | Notes |
|---|---|---|
| `cactus_load` | ✅ | Loads engine + model; returns `rc` (tokens) |
| `cactus_init` | ✅ | Compiles tools JSON; scales with tool count |
| `cactus_complete` | ✅ | Inference; returns envelope |
| `cactus_reset` | ✅ | Engine reset |
| `cactus_last_error` | ✅ | Error string |
| `cactus_set_threads` | ❌ | Not exposed by UI (single-threaded WASM) |

**Worker:** Single `Worker` per tab, terminated on `terminate()` or error.

**Envelope parsing:** Vendored `NeedleProtocol` → fail-closed sanitization (garbage `peak_ram_mb` → `null`, negative metrics/confidence → rejected).

---

## 5. Static asset configuration

| Asset | Source | Notes |
|---|---|---|
| `index.html` | `wwwroot/index.html` | `<base href="/local-ai-playground/">`, inline favicon, import map placeholder, pre-paint theme script |
| `app.css` | `wwwroot/app.css` | CSS custom properties, responsive, light/dark |
| `lai-chrome.js` | `wwwroot/js/lai-chrome.js` | Chrome interop + abort |
| `lai-needle.js` | `wwwroot/js/lai-needle.js` | Needle interop + cache + progress + worker error handling |
| `lai-env.js` | `wwwroot/js/lai-env.js` | Env facts, theme, download |
| `lai-routing.js` | `wwwroot/js/lai-routing.js` | Hash routing |
| `.nojekyll` | `wwwroot/.nojekyll` | Empty file, bypasses Jekyll on Pages |
| `_framework/*` | Blazor publish | Fingerprinted at publish time |

**Publish:** `dotnet publish -c Release` → 182 files, 17.6 MB (`wwwroot` 178 files, 17.2 MB).

---

## 6. External dependencies

| Dependency | Source | Runtime |
|---|---|---|
| .NET 10 Blazor WebAssembly | SDK | Published as `_framework/` |
| Chrome `LanguageModel` | Browser | On-device Gemini Nano (~4 GB/profile) |
| Cactus 4.1.4 WASM (`cactus.js`, `cactus.wasm`) | Pinned HF / local mount | ~1.3 MB, SHA-256 verified |
| Needle 3 weights (`needle3.cact`) | Pinned HF / local mount | ~35 MB, SHA-256 verified |
| Vendored CactusNeedleSharp 0.3.0 managed | Source copy | Compiled into app, Apache-2.0 |

**No npm, no CDN, no runtime network dependencies** except optional artifact fetch from pinned HF URLs (explicit `allowRemote` opt-in).

---

## 7. Plausible failure mechanisms (independent analysis)

| Mechanism | Location | Mitigation | Residual risk |
|---|---|---|---|
| Invalid state transition | `EngineLifecycle` | Explicit allow-map, throws on illegal | Low (tested) |
| Overlapping initialization | `EngineRegistry.EnsureReadyAsync` | `TryTransition` + `_initialized` flag | Low |
| Overlapping inference | `RunGuard` per engine | Token invalidation on new run | Low (tested) |
| Stale async completion | `RunGuard` | `IsCurrent(token)` check before rendering | Low (tested) |
| Cancellation race | `laiChrome.abort` + `finally` | Controller cleared in `finally` | Low |
| Resource leak (worker) | `lai-needle.js terminate()` | `worker.terminate()`, `sessions.clear()` | Low |
| Navigation during execution | Hash routing | `RunGuard` invalidates on new run | Medium (user can navigate away mid-stream) |
| Browser capability change | `ProbeAsync` on retry | `ResetForRetry` → `Unknown` → re-probe | Low |
| Cache corruption | `lai-needle.js` SHA-256 re-verify | Every cache read verified | Low |
| Invalid structured output | `SchemaValidator` + `responseConstraint` | Local re-validation, "validity ≠ correctness" note | Medium (grammar-only) |
| Misleading success reporting | `ExpectedComparer` + outcome labels | Semantic comparison, confidence advisory, "differs" not "wrong" | Low |

**Overall:** The architecture explicitly addresses the known failure modes from FEAS-01/REFINE-01. The residual risks are documented in `KNOWN-LIMITATIONS.md` and are environmental or model-inherent, not application defects.

---

## 8. Summary

| Area | Assessment |
|---|---|
| PlaygroundCore contracts | Complete, tested, data-driven |
| Application architecture | Centralized EngineRegistry, clear separation of concerns |
| Adapter changes | Bounded, justified, no vendored edits |
| Browser interop | Correctly uses observed Chrome/Needle capabilities |
| Static config | Pages-subpath ready, no backend, no custom headers |
| External deps | Pinned, verified, minimal |
| Failure mechanisms | Identified, mitigated, documented |

**No architectural defects found.** The implementation is honest about capabilities and limitations, uses explicit state machines, protects against stale responses, and keeps all inference local.
