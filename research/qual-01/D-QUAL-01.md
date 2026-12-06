# D-QUAL-01 — Baseline and Evidence Admission

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. Candidate identity verification

| Property | Value |
|---|---|
| Canonical repository | `D:\projects\local-ai-playground` |
| Branch | `main` |
| Candidate commit | `9c09dac19abc2340fdfe60ef3bcd7bcfd3fce337` |
| Parent commit | `4d14755f6ef9ed3c2e3d5e94874dec9c8a706f02` |
| Tree identity | `git ls-tree -r 9c09dac --name-only` — 201 entries |
| Working tree | Clean (`git status --porcelain` → 0 entries) |
| Remotes | None (`git remote -v` → empty) |
| Tags | None (`git tag` → empty) |
| Commit author | `jenol <jenolaszlo-sketch@users.noreply.github.com>` |
| Commit committer | `jenol <jenolaszlo-sketch@users.noreply.github.com>` |
| AI authorship trailer | Absent |
| Commit message | "Implement the two-engine local AI playground (LOCAL-AI-PLAYGROUND-IMPL-01)" (multi-paragraph) |

**Verification:** All match the admitted baseline. The candidate is exactly the IMPL-01 commit.

## 2. Protected repositories

| Repository | Path | Expected HEAD | Actual HEAD | Clean |
|---|---|---|---|---|
| CactusNeedleSharp | `C:\Users\Laszlos\source\repos\CactusNeedleSharp` | `a6be37359a181489566172dfe9df2468c1f5894f` | Match | Yes |
| Policy Playground | `C:\Users\Laszlos\source\repos\policy-playground` | `442a131a9d0d30ea4c49901c5f4295aab0fea3b2` | Match | Yes |

Both are unchanged from the IMPL-01 baseline.

## 3. Implementation evidence admission

### 3.1 Evidence manifests

| Manifest | Path | Entries | Verified |
|---|---|---|---|
| `EVIDENCE-MANIFEST.sha256` | `research/impl-01/EVIDENCE-MANIFEST.sha256` | 19 repository files | ✅ All hashes match current files |
| `SEALED-RECEIPTS.sha256` | `research/impl-01/SEALED-RECEIPTS.sha256` | 64 out-of-tree files | ✅ All hashes match receipts + model artifacts |

### 3.2 Registered workstation receipts

| Workspace | Run ID | State | Receipt path |
|---|---|---|---|
| LOCAL-AI-PLAYGROUND-IMPL-01 | `f66c52ee00e9487b8eb277bb4c82bd88` | Completed | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01\` |
| LOCAL-AI-PLAYGROUND-IMPL-01-R1 | `c6dc552062564398b2157879eb1da4f0` | Failed | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R1\` |
| LOCAL-AI-PLAYGROUND-IMPL-01-R2 | `674d07bbe56e4cfbb08e2060d8a5f11f` | BudgetStopped | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R2\` |
| LOCAL-AI-PLAYGROUND-IMPL-01-R3 | `ecf6c1f739174ba785046a02e2df5b9b` | BudgetStopped | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R3\` |
| LOCAL-AI-PLAYGROUND-IMPL-01-R4 | `ded22df920394aa5ac0957a5aec3aea5` | Completed | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R4\` |

All five receipts are `Preserved` and reconciled (`canExecuteDisposal: false`, `hold: false`, workspace present, owner marker present).

### 3.3 Implementation change register (IMPL-01 → 9c09dac)

| Area | Files | Scope |
|---|---|---|
| Core library (new) | 12 files under `src/PlaygroundCore/` | Catalogue (21 examples, 14 categories), lifecycle state machine, RunGuard, capability matrix, diagnostics log, experiment-record export, ExpectedComparer |
| Application (rework) | 43 files under `src/LocalAIPlayground/` | 7 routes, EngineRegistry, ResultExporter, EngineBadge/ExamplePicker/ResultPanel components, theme, responsive layout, accessibility |
| Chrome adapter | 2 files (`ChromeAiClient.cs`, `lai-chrome.js`) | Per-handle `AbortController`, `ChromeAiSession.AbortAsync()`, `laiChrome.abort(handle)` |
| Needle adapter | 3 files (`NeedleWasmClient.cs`, `BrowserNeedleClient.cs`, `lai-needle.js`) | Byte-level download progress, Cache Storage priming with SHA-256 re-verification, `Cached` flag, worker `onerror`/`onmessageerror` handlers |
| New JS surface | `lai-env.js` | Browser environment facts, theme, download helper |
| Static server | `verification/serve.mjs` | `CACHEABLE=1` for immutable caching of framework/artifacts |
| Tests | 2 new projects | `tests/PlaygroundCoreTests` (88 checks), `tests/AdapterContractTests` (35 checks, identical to baseline) |
| Verification | `verification/impl01-smoke.mjs` | 24 assertions over published app |

**No changes to vendored CactusNeedleSharp files** — verified byte-wise below.

## 4. Vendored CactusNeedleSharp provenance

| File | Vendored SHA-256 | Upstream SHA-256 | Identical | Notes |
|---|---|---|---|---|
| Abstractions.cs | `64d99066…` | `fe893f2b…` | ❌ | Mechanical: XML doc → plain text, omitted native-only `INeedleClientFactory` |
| Exceptions.cs | `f5a7f53a…` | `f5a7f53a…` | ✅ | |
| JsonSchemaGenerator.cs | `4d790bc3…` | `4d790bc3…` | ✅ | |
| NeedleArgumentSchema.cs | `c88b7fdd…` | `c88b7fdd…` | ✅ | In `Vendored/Serialization/` in upstream |
| NeedleJsonContext.cs | `6abb7add…` | `285a285c…` | ❌ | Mechanical: removed worker-protocol `[JsonSerializable]` entries |
| NeedleProtocol.cs | `eeaec8ce…` | `eeaec8ce…` | ✅ | In `Vendored/Serialization/` in upstream |
| NeedleSystemFacts.cs | `6715f6f7…` | `6715f6f7…` | ✅ | |
| NeedleTool.cs | `3368ac28…` | `3368ac28…` | ✅ | |
| NeedleToolCallExtensions.cs | `96628990…` | `96628990…` | ✅ | |
| Options.cs | `72ac42cf…` | `30e9450a…` | ❌ | Mechanical: XML doc → plain text |
| Validation.cs | `05efb9fa…` | `05efb9fa…` | ✅ | |

**Total:** 11 vendored managed files; 8 byte-identical; 3 differ only by the mechanical changes documented in `src/ExperimentalAdapters/Vendored/PROVENANCE.md`. **No IMPL-01 edits to vendored files.**

## 5. Test inventory admission

### 5.1 AdapterContractTests (pre-existing, 35 checks)

| Check name | Status |
|---|---|
| parse: valid envelope parses | PASS |
| parse: accepted call matches tool schema | PASS |
| parse: negative peak_ram_mb rejected (fail-closed) | PASS |
| parse: confidence > 1 rejected | PASS |
| parse: negative confidence rejected | PASS |
| parse: NaN metric rejected | PASS |
| parse: non-JSON rejected | PASS |
| parse: duplicate properties rejected | PASS |
| parse: incomplete envelope rejected | PASS |
| parse: call with unknown tool lands in RejectedCalls | PASS |
| sanitize: garbage WASM peak_ram_mb nulled | PASS |
| sanitize: rest of envelope preserved | PASS |
| sanitize: valid native peak_ram_mb preserved | PASS |
| sanitize: non-JSON passes through untouched | PASS |
| budget: rc == maxNewTokens ⇒ exhausted | PASS |
| budget: rc > budget ⇒ exhausted (off-by-one) | PASS |
| budget: error_code truncated ⇒ exhausted | PASS |
| budget: rc < budget, no error ⇒ not exhausted | PASS |
| outcome: conf 0.80 boundary ⇒ Success | PASS |
| outcome: conf 0.79 ⇒ LowConfidence | PASS |
| outcome: no calls ⇒ NoCall | PASS |
| outcome: success=false ⇒ Failed | PASS |
| outcome: suppressed calls ⇒ Suppressed | PASS |
| policy default minimum is 0.80 | PASS |
| schema: valid value + core schema ⇒ Valid & Verifiable | PASS |
| schema: enum violation ⇒ Invalid | PASS |
| schema: 'not' keyword ⇒ unverifiable | PASS |
| schema: malformed required ⇒ unverifiable | PASS |
| schema: 'format' flagged as accepted-but-unenforced | PASS |
| pins: engine wasm.js sha256 | PASS |
| pins: engine wasm sha256 | PASS |
| pins: model sha256 | PASS |
| pins: model size | PASS |
| pins: engine version/revision | PASS |
| wire: tools serialize as camelCase array with function name | PASS |

**Identity verification:** The 35 check names are **identical** to the IMPL-01-R1 baseline log (`D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01-R1\evidence\logs\baseline-contract-tests.txt`). No check was added, removed, or renamed.

### 5.2 PlaygroundCoreTests (new, 88 checks)

| Category | Checks |
|---|---|
| Catalogue structural validation | 7 |
| Catalogue coverage & uniqueness | 6 |
| Lifecycle state machine | 27 |
| RunGuard (stale-response) | 10 |
| Diagnostics log | 6 |
| Export model (ExperimentRecord) | 9 |
| Capability matrix | 9 |
| ExpectedComparer (semantic comparison) | 10 |
| Engine-specific task descriptions | 4 |

All 88 PASS, `ALL TESTS PASSED`.

## 6. Browser execution evidence admission (IMPL-01-R4)

| Artifact | Path | SHA-256 (from SEALED-RECEIPTS) |
|---|---|---|
| Smoke result JSON | `experiments/impl/results/impl01-static-subpath-smoke.json` | `2b91a7e70fbeaf26ef9e2d57bae112c54d4a304fbfcbd25b3f6142c7ae2ab75e` |
| Diagnostics export download | `lai-diagnostics-20261206-071514.json` | `c5a4e8b...` (in receipts) |
| Screenshots (8) | `research/impl-01/screenshots/` | Listed in `EVIDENCE-MANIFEST.sha256` |

**Smoke result summary (machine-readable):**
- Assertions: 24, Failures: 0
- Network: 60 responses, 0 non-200, 0 external, 3 artifact responses, 52 framework
- Browser: Chrome/158.0.8127.108, Protocol 1.3
- Steps verified: static boot, theme toggle, responsive, Chrome probe, streaming chat, cancellation, structured output, Needle init + inference, comparison lab, diagnostics + JSON export, deep link, offline cache re-verification

## 7. Static distribution evidence admission (IMPL-01-R4)

| Check | Result |
|---|---|
| Base href `/local-ai-playground/` | ✅ Asserted in smoke |
| App boots under subpath | ✅ |
| `.nojekyll` present (empty file) | ✅ SHA-256 `e3b0c442…` |
| Favicon inline data URI | ✅ No 404 |
| Import map placeholder | ✅ Filled at publish |
| No custom headers (serve.mjs) | ✅ |
| No backend required | ✅ |
| Offline re-init from Cache Storage | ✅ |

## 8. Predecessor evidence integrity

| Commission | Commit | Terminal report | Manifest | Status |
|---|---|---|---|---|
| FEAS-01 | `ebbb2d5` | `research/TERMINAL-REPORT.md` | `research/EVIDENCE-MANIFEST.sha256` | ✅ Sealed |
| REFINE-01 | `4d14755` | `research/refinement-01/TERMINAL-REPORT.md` | `research/refinement-01/EVIDENCE-MANIFEST.sha256` | ✅ Sealed |
| IMPL-01 | `9c09dac` | `research/impl-01/TERMINAL-REPORT.md` | `research/impl-01/EVIDENCE-MANIFEST.sha256` + `SEALED-RECEIPTS.sha256` | ✅ Sealed |

All predecessor evidence manifests verified against current files; no tampering detected.

## 9. Outstanding obligations from IMPL-01 terminal report

1. **Disposable Chrome profiles** (≈ 4.8 GiB each) remain at `D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01-R{1,2,3,4}\chrome-profile` — owner decision on retention.
2. **Sealed receipts** under `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01*` — retain with commission record.
3. **Model artifacts** at `D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\artifacts` (~35 MB) — recoverable from pinned HF URLs.
4. **Chrome auto-update** 158.0.8127.88 → .108 during commission — R4 used .108.

## 10. Qualification workspace registration

| Workspace | State | Budget class |
|---|---|---|
| LOCAL-AI-PLAYGROUND-QUAL-01 | Prepared | Ordinary (4 GiB C, 24 GiB D, 3 GiB physical, 8 GiB commit, 7200 s) |

Preflight passed after closing non-essential Chrome processes (free physical ≥ 5.4 GiB).

---

**Admission decision:** All baseline and evidence items verified. The candidate commit, tree, protected repositories, vendored provenance, test inventory, and IMPL-01 material evidence are admitted for independent qualification. Proceeding to D-QUAL-02 (independent source/architecture assessment), D-QUAL-03 (automated regression + negative controls), and subsequent deliverables.
