# EXPERIMENT-LEDGER — LOCAL-AI-PLAYGROUND-IMPL-01 (append-only)

Append-only record of every execution performed for this commission. The FEAS-01
(`research/EXPERIMENT-LEDGER.md`) and REFINE-01
(`research/refinement-01/EXPERIMENT-LEDGER.md`) ledgers are unchanged history.

Host: Windows 11, 16 GiB RAM, .NET SDK 10.0.401, Node v24.21.0,
Chrome 158.0.8127.**88** during REFINE-01 and the early IMPL-01 development runs;
the installed browser auto-updated to **158.0.8127.108** before the final material run
(both are recorded in the receipts; the Chrome Prompt API behaviour exercised here is
identical).

## A. Development executions (not material runs)

| ID | What | Command / driver | Outcome |
|---|---|---|---|
| A-01 | Baseline admission of the IMPL-01 workspace | toolkit `Register`/`Preflight`/`Prepare` for `LOCAL-AI-PLAYGROUND-IMPL-01` | ✅ registered, no-op probe completed |
| A-02 | Baseline adapter contract suite (parity reference) | `dotnet run --project tests/AdapterContractTests -c Release` | ✅ 35 PASS, `ALL TESTS PASSED` (`D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01-R1\evidence\logs\baseline-contract-tests.txt`) |
| A-03 | Baseline Release publish (size reference) | `dotnet publish src/LocalAIPlayground -c Release -o …\publish\baseline` | ✅ 15.6 MB wwwroot |
| A-04 | Core library + core test suite | `dotnet run --project tests/PlaygroundCoreTests -c Release` | ✅ 88 PASS, `ALL TESTS PASSED` |
| A-05 | First debug smoke (served from `…/publish/impl01/wwwroot` on :8323) | `node verification/impl01-smoke.mjs --port 9333 --base http://127.0.0.1:8323/local-ai-playground …` | ⚠️ 23/23 assertions passed, but the deep-link assertion used a wrong example id (`invoice-extraction` instead of `extract-invoice`) — script fixed |
| A-06 | Second debug smoke | same command | ⚠️ 24 assertions, 1 failure: the comparison assertion matched a mis-encoded middot in the smoke script (file was written with a non-UTF-8 encoding); script re-encoded as UTF-8 and the assertion made encoding-independent |
| A-07 | Third debug smoke (tool-cancel example, typed-call assertion added) | same command | ✅ 24 assertions, 0 failures |
| A-08 | Needle worker robustness fix | `src/LocalAIPlayground/wwwroot/js/lai-needle.js` | added `worker.onerror` / `worker.onmessageerror` handlers so a crashed worker rejects pending calls instead of leaving them pending forever |
| A-09 | Smoke hardening: dead-page detection + Needle retry | `verification/impl01-smoke.mjs` | the harness now reloads once if the document disappears (renderer discarded under memory pressure) and retries Needle initialisation after a reload |
| A-10 | Cold-cache Needle reproduction | CDP probe: `caches.delete('lai-artifacts-v1')` → reload → initialise | ✅ init succeeded from the HTTP cache in 422 ms; no hang reproduced outside the memory-starved run |
| A-11 | Memory characterisation of the Chrome Prompt API | CDP probe with 2 s sampling of `FreePhysicalMemory` | ✅ app boot −2.6 GiB, on-device model load transiently −1.4 GiB (to ~0.0 GiB free) — the cause of the R2/R3 budget stops |

## B. Registered material runs (workstation-toolkit governed)

| ID | Workspace | Scope | Outcome | Receipt |
|---|---|---|---|---|
| B-01 | `LOCAL-AI-PLAYGROUND-IMPL-01` | registration + no-op probe | ✅ Completed | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01\f66c52ee…result.json` |
| B-02 | `LOCAL-AI-PLAYGROUND-IMPL-01-R1` | Release publish → static subpath server → real Chrome CDP smoke (both engines) | ❌ **Failed** — `timeout waiting for needle ready` after 600 s; the DOM query for `#btn-run-needle` returned `null` for the whole window, i.e. the Blazor document was gone (renderer lost under the host memory pressure of that run: minimum free physical 1.09 GiB). The published app itself was fine — the same script passed in A-07 and in B-05. | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R1\c6dc5520…result.json` |
| B-03 | `LOCAL-AI-PLAYGROUND-IMPL-01-R2` | retry incl. both test suites + publish inside the run | ⚠️ **BudgetStopped** — host physical memory stop threshold (768 MiB) during the test/publish phase; no product defect, the run was stopped by policy | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R2\674d07bb…result.json` |
| B-04 | `LOCAL-AI-PLAYGROUND-IMPL-01-R3` | smoke-only retry (Chrome launched inside the run) | ⚠️ **BudgetStopped** — host physical memory stop threshold during the Chrome launch + first model load | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R3\ecf6c1f7…result.json` |
| B-05 | `LOCAL-AI-PLAYGROUND-IMPL-01-R4` | **final material run**: staged publish + staged tests (development execution), pre-warmed experimental Chrome attached over CDP, plain static subpath server started inside the run, full CDP smoke + evidence capture | ✅ **Completed** — exit code 0, 38 samples, 43.6 s, 0 budget violations, minimum free physical 2.13 GiB | `state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R4\ded22df9…result.json` |

### B-05 detail — the material run

```
# registered workspace
LOCAL-AI-PLAYGROUND-IMPL-01-R4  ->  D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01-R4

# preconditions (development execution, outside the registered run)
dotnet run --project tests/PlaygroundCoreTests/PlaygroundCoreTests.csproj -c Release     # 88 PASS
dotnet run --project tests/AdapterContractTests/AdapterContractTests.csproj -c Release  # 35 PASS
dotnet publish src/LocalAIPlayground/LocalAIPlayground.csproj -c Release -o <publish>   # 182 files
# Chrome 158.0.8127.108 launched with the primed on-device model profile, app booted,
# Prompt API availability probed -> on-device model resident

# the registered run
node verification/impl01-smoke.mjs --port 9337 \
  --base http://127.0.0.1:8327/local-ai-playground \
  --out  …\evidence\results --shots research\impl-01\screenshots --downloads …\evidence\downloads
```

Result: **24 assertions, 0 failures**, 60 network responses (0 non-200, 0 external),
3 artifact responses, 8 screenshots, one diagnostics export download.
Machine-readable result: `experiments/impl/results/impl01-static-subpath-smoke.json`
(sha256 `2b91a7e70fbeaf26ef9e2d57bae112c54d4a304fbfcbd25b3f6142c7ae2ab75e`).

### Measured in B-05 (Chrome/158.0.8127.108, local static host)

| Observation | Value |
|---|---|
| Chrome chat (streamed) | 3,561 ms, 28 chunks |
| Chrome structured (schema-constrained) | 701 ms session create + 5,221 ms inference = 5,943 ms |
| Needle (tool call) | 441 ms engine init + 622 ms session init + 477 ms inference, confidence 0.9660, rc 37, outcome `Success` |
| Comparison lab | Chrome 541 ms session / 7,355 ms inference · Needle 441 ms init / 9 ms session / 462 ms inference |
| Needle offline re-initialisation | served from `lai-artifacts-v1`, digests re-verified, inference still succeeded |
| Diagnostics export | `lai-diagnostics-20261206-071514.json`, 15,935 bytes |

## C. Workstation governance summary

- Registered workspaces: five (`IMPL-01`, `-R1`, `-R2`, `-R3`, `-R4`); every one is
  `Preserved` after sealing and was reconciled (`canExecuteDisposal: false`,
  `hold: false`, workspace present, owner marker present).
- Durable evidence lives outside scratch in
  `D:\workstation-ops\workstation-toolkit\state\receipts\<workspace-id>\`
  (sealed with SHA-256) and in the repository under `research/impl-01/` +
  `experiments/impl/`.
- **No workspace was disposed.** The toolkit has no disposal execution path; the owner
  decides separately. The bulky, disposable parts (Chrome profile copies ≈ 4.8 GiB each
  in `D:\temp\LOCAL-AI-PLAYGROUND-IMPL-01-R{1,2,3,4}\chrome-profile`) are therefore
  still on disk and are reported as an open retention item in `TERMINAL-REPORT.md`.
- Model weights remain in `D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\artifacts` and are
  recoverable from the pinned upstream URLs; nothing was copied into the repository.
