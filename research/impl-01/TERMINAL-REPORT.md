# TERMINAL-REPORT — LOCAL-AI-PLAYGROUND-IMPL-01

Date: 2026-12-06.
Repository: `D:\projects\local-ai-playground`, branch `main`.
Baseline: `4d14755f6ef9ed3c2e3d5e94874dec9c8a706f02` (FEAS-01 + REFINE-01 history).
Disposition: **implementation complete and verified — stop at owner review**, before the
successor commission **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. What was commissioned and what was delivered

The commission asked for the accepted REFINE-01 prototype to be polished into a
public-facing, two-engine local playground with an editable example catalogue, a
comparison lab, diagnostics/export, GitHub Pages static-subpath readiness, tests,
evidence D-IMPL-01..12 and a README — implemented as **one bounded commit** on `main`.

Delivered:

| Area | Delivered |
|---|---|
| Core library | `src/PlaygroundCore/` — catalogue (21 examples, 14 coverage categories), engine lifecycle state machine, stale-response run guard, capability matrix, diagnostics log, experiment-record export model, semantic expected comparer |
| Application | `src/LocalAIPlayground/` — seven routes (`/`, `/examples`, `/chat`, `/structured`, `/needle`, `/compare`, `/diagnostics`), light/dark theme, responsive layout, accessibility affordances, inline data-URI favicon, `.nojekyll` |
| Adapters | bounded, justified changes only: per-handle `AbortController` + `abort(handle)` in `lai-chrome.js` and `ChromeAiSession.AbortAsync()`; byte-level download progress, Cache Storage priming with SHA-256 re-verification and worker-error handling in `lai-needle.js`; `EnsureInitializedAsync(allowRemote, progress, ct)` and `CompileDetailedAsync` (init timing + raw envelope) on the managed side; new `wwwroot/js/lai-env.js` |
| Tests | `tests/PlaygroundCoreTests` (88 checks, new) and the pre-existing `tests/AdapterContractTests` (35 checks, **identical check set to the baseline**) |
| Verification | `verification/impl01-smoke.mjs` (24 assertions over the published app), `verification/serve.mjs` with optional `CACHEABLE=1` |
| Evidence | `research/impl-01/` (verification matrix D-IMPL-01..12, ledger, catalogue, lifecycle, comparison methodology, diagnostics/export, static readiness, known limitations, manifest) + `experiments/impl/results/impl01-static-subpath-smoke.json` + 8 screenshots |
| README | rewritten for a public audience (`README.md`) |

Deliberately **not** done (out of scope by the commission): no deployment, no remote,
no tag, no paid API, no secrets, no model weights in the repository, no execution of
generated tool calls, no Chrome→Needle pipeline.

## 2. Verification outcome

| Item | Result |
|---|---|
| Core test suite | 88 PASS / 0 FAIL (`ALL TESTS PASSED`) |
| Adapter contract suite | 35 PASS / 0 FAIL, identical to the baseline check set |
| Release publish | 182 files / 17,643,669 bytes; 0 warnings, 0 errors |
| End-to-end smoke (real Chrome 158.0.8127.108) | **24 assertions, 0 failures** |
| Network during the smoke | 60 responses, 0 non-200, 0 outside the app origin, 0 console errors |
| Offline re-initialisation | succeeded from `lai-artifacts-v1` with digests re-verified |
| Diagnostics export | produced `lai-diagnostics-20261206-071514.json` (15,935 bytes) |
| Material run | `LOCAL-AI-PLAYGROUND-IMPL-01-R4` → Completed, exit 0, 0 budget violations |

Details: `IMPLEMENTATION-VERIFICATION.md` (D-IMPL-01..12) and `EXPERIMENT-LEDGER.md`.

## 3. Workstation governance

Five registered workspaces, all `Preserved` after sealing and reconciled; none
disposed (the toolkit has no disposal execution path):

| Workspace | Outcome | Meaning |
|---|---|---|
| `LOCAL-AI-PLAYGROUND-IMPL-01` | Completed | registration + no-op probe |
| `LOCAL-AI-PLAYGROUND-IMPL-01-R1` | Failed | first material attempt; the Blazor document was lost under host memory pressure and the Needle readiness wait timed out (product code unaffected — the same script passed afterwards) |
| `LOCAL-AI-PLAYGROUND-IMPL-01-R2` | BudgetStopped | host physical-memory floor (768 MiB) during the test/publish phase |
| `LOCAL-AI-PLAYGROUND-IMPL-01-R3` | BudgetStopped | host physical-memory floor during Chrome launch + first model load |
| `LOCAL-AI-PLAYGROUND-IMPL-01-R4` | **Completed** | final material run: 38 samples, 43.6 s, minimum free physical 2.13 GiB, no violation |

Sealed receipts (run receipt + stdout/stderr + `run-environment.json` + `smoke.json` +
logs + screenshots + the downloaded export, each with a SHA-256):
`D:\workstation-ops\workstation-toolkit\state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01{,-R1,-R2,-R3,-R4}\`.

Reconciliation: `canExecuteDisposal: false`, `hold: false`, workspace present and
owner-marked for all five registrations.

## 4. Repository state

- One bounded commit on `main` above the baseline `4d14755`; `git log --oneline -2`
  shows the baseline and the implementation commit.
- `git status --porcelain` is empty after the commit (clean tree).
- `git remote -v` → empty; `git tag` → empty. Nothing was pushed, published or
  deployed.
- Commit identity: `jenol <jenolaszlo-sketch@users.noreply.github.com>` (repo-local);
  no AI-authorship trailer was added.
- Protected repositories, re-checked after the commit:
  - `C:\Users\Laszlos\source\repos\CactusNeedleSharp` @ `a6be37359a181489566172dfe9df2468c1f5894f`, clean;
  - `C:\Users\Laszlos\source\repos\policy-playground` @ `442a131a9d0d30ea4c49901c5f4295aab0fea3b2`, clean.
- Vendored managed files: 8 of 11 byte-identical to upstream; the three that differ
  (`Abstractions.cs`, `Options.cs`, `Serialization/NeedleJsonContext.cs`) differ only
  by the mechanical changes documented in
  `src/ExperimentalAdapters/Vendored/PROVENANCE.md`. No vendored file was edited in
  IMPL-01.

## 5. Open items (unresolved ownership / retention)

These are reported, not silently resolved:

1. **Disposable Chrome profile copies remain on disk** —
   `D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01-R1\chrome-profile`,
   `-R2`, `-R3`, `-R4` (≈ 4.8 GiB each; the R3 copy was moved to R4). They contain the
   owner's on-device model and are the reason a re-run needs no 4 GB download. The
   toolkit deliberately does not dispose anything; **the owner decides whether to keep
   or delete them**. Deleting them is safe (the model is re-downloadable), keeping them
   makes re-verification cheap.
2. **The workspaces themselves** (`D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01*`) stay
   `Preserved` with their evidence; the same owner decision applies.
3. **The registered receipts** under
   `D:\workstation-ops\workstation-toolkit\state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-*`
   are durable evidence and should be retained with the commission record.
4. **Model artifacts** stay in `D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\artifacts`
   (~35 MB) and are recoverable from the pinned upstream URLs; nothing was copied into
   the repository.
5. **Chrome moved from 158.0.8127.88 to 158.0.8127.108** during the commission (browser
   auto-update). The final run used `.108`; earlier development runs used `.88`. No
   behaviour difference was observed, but a future qualification run should note the
   build it used.

## 6. Stop point

The commission ends here, at **owner review**. Nothing further was started: no
QUAL-01 work, no deployment, no remote, no tag, no public release. The next step is
the owner's decision on the open items above and on the successor commission
**LOCAL-AI-PLAYGROUND-QUAL-01**.

## 7. Evidence index

| File | Content |
|---|---|
| `IMPLEMENTATION-VERIFICATION.md` | D-IMPL-01 … D-IMPL-12 with commands, results and evidence pointers |
| `EXPERIMENT-LEDGER.md` | every execution, development and registered, with outcomes |
| `CATALOGUE.md` | the 21 examples, the coverage map, deep links, expectation semantics |
| `ENGINE-LIFECYCLE.md` | the nine states, the transition allow-map, stale-response protection |
| `COMPARISON-METHODOLOGY.md` | shared input, engine-specific tasks, no pipeline, expected comparison |
| `DIAGNOSTICS-EXPORT.md` | what is collected, what is exported, and that export is user-initiated |
| `STATIC-SUBPATH-READINESS.md` | Pages subpath configuration, artifact pins, offline behaviour, publish size |
| `KNOWN-LIMITATIONS.md` | 22 application-level limitations, honestly stated |
| `EVIDENCE-MANIFEST.sha256` | SHA-256 seal of this evidence set (repository files) |
| `SEALED-RECEIPTS.sha256` | SHA-256 of the out-of-tree evidence (workstation receipts, logs, model artifacts) |
| `screenshots/` | 8 screenshots of the published app (dark, light, mobile, chat, structured, needle, compare, diagnostics) |
| `../../experiments/impl/results/impl01-static-subpath-smoke.json` | the machine-readable smoke result (24 assertions) |
