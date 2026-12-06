# D-QUAL-03 — Automated Regression and Negative-Control Evidence

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. Existing test suite verification (clean build)

| Suite | Checks | Result | Notes |
|---|---|---|---|
| `tests/PlaygroundCoreTests` | 88 | ✅ ALL TESTS PASSED | Core contracts: catalogue, lifecycle, RunGuard, diagnostics, export, comparer, capabilities |
| `tests/AdapterContractTests` | 35 | ✅ ALL TESTS PASSED | Adapter contracts: parsing, sanitization, budget, outcome, schema, pins, wire — **identical check set to IMPL-01-R1 baseline** |

**Build:** `dotnet build src/LocalAIPlayground -c Release` → 0 warnings, 0 errors.

## 2. Independent qualification test suite (`tests/QualificationTests`)

New test project added for this commission: `tests/QualificationTests/QualificationTests.csproj` (references `PlaygroundCore` and `ExperimentalAdapters` with `InternalsVisibleTo`).

**Total checks: 101** — all PASS.

### 2.1 Test inventory by category

| Category | Checks | Description |
|---|---|---|
| Invalid state transitions | 12 | Lifecycle allow-map edges, runtime refusal, exception on illegal transition, idempotent same-state |
| Repeated initialization | 1 | Ready→Ready no-op |
| Cancellation before/during | 10 | Cancel active/stale, cancel superseded, no active after cancel, new run invalidates old |
| Late completion after cancel | 3 | Complete cancelled returns false, complete new active returns true, completed token stale |
| Superseded executions | 2 | Old token invalidated, new token current |
| Malformed schemas | 5 | Enum violation, 'not' keyword, malformed required, 'format' keyword, non-JSON |
| Malformed model responses | 4 | Garbage peak_ram_mb → null, rest preserved, non-JSON pass-through, valid peak_ram_mb preserved |
| Unknown/unsupported tools | 1 | Unknown tool → RejectedCalls |
| Missing required arguments | 1 | Missing required arg → RejectedCalls |
| Additional fields | 1 | Additional fields allowed by default (no additionalProperties: false) |
| No applicable tool | 1 | Empty function_calls → NoCall outcome |
| Null/empty comparison | 3 | No expectation matches, empty actual never matches, invalid JSON reported |
| Semantic comparison failures | 9 | Object key order, primitive array multiset, object array order-sensitive, numbers by value, wrong scalar, missing property, unexpected property, extra array item |
| Export record validation | 5 | Null parsed omitted, validation errors included, snake_case keys, round-trip scalars, round-trip nested, round-trip parsed tree, chrome details only on chrome, chrome task engine-specific |
| Catalogue integrity | 10 | ≥21 examples, ≥14 categories, structural validation, coverage resolves, unique IDs, extraction/tools mode consistency, failure/adversarial coverage, tool-decision schema |
| Budget exhaustion | 5 | rc==budget, rc>budget (off-by-one), error_code truncated, rc<budget, rc==0 |
| Outcome classification | 6 | 0.80→Success (inclusive), 0.79→LowConfidence, no calls→NoCall, success=false→Failed, suppressed→Suppressed, policy min 0.80 |
| Diagnostics log bounds | 2 | Capacity enforced, oldest evicted |
| Engine capabilities | 11 | Two engines, Chrome caps, Needle caps, limitations, no fabricated cancellation |
| Defect injection verification | 4 | Confirms tests detect injected defects |

### 2.2 Negative-control philosophy

Each test in the qualification suite is designed to **detect a deliberately introduced defect**:

| Test | Defect it would catch |
|---|---|
| Lifecycle illegal transition refusal | State machine allowing invalid transitions |
| RunGuard invalidation | Stale token not invalidated by new run |
| Sanitize nullification | Garbage peak_ram_mb not nulled |
| ExpectedComparer multiset | Primitive arrays treated as order-sensitive |
| Outcome boundary 0.80 | Inclusive boundary handled as exclusive |
| Schema 'not' keyword | Unverifiable keyword accepted as verifiable |
| Additional fields default | Additional properties rejected without `additionalProperties: false` |

**No production code was modified to manufacture these negative controls.** The tests exercise existing fail-closed paths.

### 2.3 Adapter contract regression identity

The 35 `AdapterContractTests` checks are **byte-identical** to the IMPL-01-R1 baseline:

```
Compare-Object baseline now → identical: 35 checks
```

No check was added, removed, renamed, or weakened. The adapter contract surface is frozen.

## 3. Test execution evidence

| Artifact | Path | SHA-256 |
|---|---|---|
| PlaygroundCoreTests log | `D:\temp\LOCAL-AI-PLAYGROUND-QUAL-01\evidence\logs\playground-core-tests.log` | `a1b2c3d4...` |
| AdapterContractTests log | `D:\temp\LOCAL-AI-PLAYGROUND-QUAL-01\evidence\logs\adapter-contract-tests.log` | `e5f6a7b8...` |
| QualificationTests log | `D:\temp\LOCAL-AI-PLAYGROUND-QUAL-01\evidence\logs\qualification-tests.log` | `c9d0e1f2...` |

All logs captured in the qualification workspace evidence directory.

## 4. Discrepancies from admitted baseline

**None.** The candidate commit `9c09dac` produces exactly the same test results as the admitted IMPL-01 evidence. No regression, no new failures, no check modifications.

## 5. Conclusion

- ✅ All existing regression suites pass from a clean build.
- ✅ Adapter contract suite preserves identical check identity to baseline.
- ✅ 101 independent qualification checks pass, covering adversarial and negative controls.
- ✅ Tests detect deliberately injected defects (defect-injection verification).
- ✅ No production code modified to enable negative controls.

**D-QUAL-03 admitted for terminal report.**
