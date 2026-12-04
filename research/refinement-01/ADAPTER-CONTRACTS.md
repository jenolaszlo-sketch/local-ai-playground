# ADAPTER-CONTRACTS — R-19 (D-01..D-12 contract layer)

Date: 2026-12-04. What the experimental adapters now guarantee, verified by build +
33 deterministic contract tests (`tests/AdapterContractTests`, log:
`experiments/refinement/results/r19-contract-tests.txt`, ALL TESTS PASSED) and by the
live R-18 static run. FEAS-01 files under `src/ExperimentalAdapters/Vendored/` remain
verbatim; all changes are in the `Browser/` adapters, the app, and new files.

## JS interop surface (wwwroot/js)

- `laiChrome`: `probe()`, `availability(options)`, `create({systemPrompt,temperature,topK})`,
  `prompt(handle, input, options)` (options pass through — send `{ responseConstraint }`,
  R-02), `promptStream`, `context`, `measureContextUsage(handle, input, options)`,
  `clone`, `destroy` (idempotent, handle map).
- `laiNeedle`: `initialize({allowRemote})` (SHA-256-verify engine+model before load,
  provenance JSON), `createSession` (reset+init), `complete(handle, input, maxNewTokens,
  outCapacity)` → `{ ok, rc, raw, ms, error, truncated, maxNewTokens }` where
  `truncated = rc >= budget || error_code == "truncated"` (R-06), `reset`, `resetEngine`,
  `destroySession`, `isInitialized`, `terminate`; calls after `terminate` reject with a
  clear error (R-16 fix).

## Managed surface (src/ExperimentalAdapters/Browser)

- `ChromeAiClient` / `ChromeAiSession`: + `AvailabilityAsync(options)`,
  `PromptStructuredAsync(input, schema)` (sends `responseConstraint`, parses, validates
  fail-closed via `SchemaValidator.Check`, returns raw + parsed + validation),
  `MeasureContextUsageAsync`.
- `SchemaValidator`: `Matches` (vendored, unchanged semantics) + new `Check` returning
  `SchemaCheck(Valid, SchemaVerifiable, Message)` with the R-04 keyword classification
  (rejected/unverifiable vs accepted-but-unenforced).
- `NeedleWasmClient`: `CompleteAsync(handle, input, maxNewTokens, outCapacity = 65536)`;
  DTO carries `Rc`, `Truncated`, `MaxNewTokens`.
- `BrowserNeedleClient`: + `CompileDetailedAsync` → `BrowserNeedleResult(Compilation, Rc,
  MaxNewTokens, BudgetExhausted, EnvelopeErrorCode, Ms)`; `IsBudgetExhausted(rc, budget,
  errorCode)` = `rc >= budget || errorCode == "truncated"` (test-pinned, incl. the
  rc=1025>1024 off-by-one); `ResetEngineAsync`; `SanitizeWasmMetrics` (internal, test-pinned:
  garbage/negative/non-finite `peak_ram_mb` → null, everything else preserved, non-JSON
  passes through to the fail-closed parser).
- Vendored contracts reused unchanged: `NeedleProtocol.Parse` (fail-closed: rejects
  negative metrics, confidence outside [0,1], duplicate properties, incomplete envelopes —
  all test-pinned), `ToolCallCompilation.GetOutcome` (0.80 policy boundary pinned),
  `NeedleProtocol.SerializeTools` wire format, `NeedleValidation.Tools` (because the engine
  accepts malformed tools silently, R-16).

## Test discipline

`tests/AdapterContractTests` is a zero-dependency console runner (exit 0/1), offline and
deterministic. Mocked JSON envelopes appear **only** in these unit tests as fixtures; they
are never used as capability evidence — all capability claims trace to R-xx result files.

## UI contract (D-12, all present in the refined app)

Availability probe + display (Home/Chat), ordinary + schema-constrained prompts
(Chat/Structured), direct Needle (Needle), compare with intermediate text (Compare,
Scenarios stage D), raw + parsed views, validation failures (SchemaCheck messages),
confidence + outcome + rc/budget-exhausted (Needle/Scenarios), per-stage timings, session
reset, error recovery buttons, predefined scenarios (Scenarios page, 6 scenarios),
editable prompts/schemas/tools/budget everywhere, explicit limitation reporting (Home
"Known limitations" card + per-scenario notes).
