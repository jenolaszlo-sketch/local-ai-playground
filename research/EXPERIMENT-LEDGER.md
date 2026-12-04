# EXPERIMENT-LEDGER — append-only

Chronological record of every experiment run. New entries are appended at the bottom
only; existing entries are never edited. `result` = saved file in
`experiments/results/` (or disposable workspace for E-07).

| # | At (UTC) | Experiment | Command / driver | Result | Outcome |
|---|---|---|---|---|---|
| 1 | 2026-12-03 22:42 | E-01 capabilities | `run-exp.mjs e01-chrome-capabilities --save` | `e01-chrome-capabilities-2026-12-03T22-42-44-327Z.json` | OK — surface/lifecycle captured; responseJSONSchema ignored; kError path N/A |
| 2 | 2026-12-03 22:49 | E-05 (iteration) | `run-exp.mjs e05-needle-baseline --save` | `e05-needle-baseline-2026-12-03T22-49-01-903Z.json` | failed — worker boot (dynamic import of classic glue); fixed via importScripts |
| 3 | 2026-12-03 22:50 | E-05 (iteration) | same | `e05-needle-baseline-2026-12-03T22-50-18-555Z.json` | failed — template-literal escaping in worker source; fixed |
| 4 | 2026-12-03 22:56 | E-05 baseline maxtokens=256 | `run-exp.mjs e05-needle-baseline --save` | `e05-needle-baseline-2026-12-03T22-56-46-717Z.json` | OK — envelopes, suppressions, truncations recorded |
| 5 | 2026-12-03 23:15 | E-05 baseline maxtokens=1024 | `--query maxtokens=1024` | `e05-needle-baseline-2026-12-03T23-15-05-584Z.json` | OK |
| 6 | 2026-12-03 23:25 | E-02/E-03/E-04 corpus A/B + kError probe | `run-exp.mjs e02-chrome-corpus --save` | `e02-chrome-corpus-2026-12-03T23-25-20-646Z.json` | OK — B 19/19 schema-valid; kErrorUnknown NOT reproduced (12/12 OK) |
| 7 | 2026-12-04 02:15 | E-05 probe maxtokens=2048 | `--query maxtokens=2048&only=w-single,t-knowledge` | `e05-needle-baseline-2026-12-04T02-15-56-197Z.json` | both truncated (~36.7 s) |
| 8 | 2026-12-04 02:21 | E-05 probe maxtokens=4096 | `--query maxtokens=4096&only=w-single` | `e05-needle-baseline-2026-12-04T02-21-11-093Z.json` | truncated (~72 s) |
| 9 | 2026-12-04 02:22 | E-05 probe maxtokens=8192 | `--query maxtokens=8192&only=w-single` | `e05-needle-baseline-2026-12-04T02-22-46-999Z.json` | completed: success, no calls, conf 0.25 |
| 10 | 2026-12-04 02:11 | E-11 attempt 1 | `e11-blazor.mjs` | `e11-blazor-subpath-static-2026-12-04T02-11-13-351Z.json` | FAIL — no importmap in published index.html → 404 `_framework/dotnet.js`; fixed (placeholder tag) |
| 11 | 2026-12-04 03:12 | E-09 smoke (3 items) | `run-exp.mjs e09-four-configs --query only=w-single,t-hotel,w-abstain&maxtokens=1024` | `e09-four-configs-2026-12-04T03-12-56-683Z.json` | OK — harness validated; abstain scoring refined afterwards |
| 12 | 2026-12-04 03:22 | E-09 full corpus (19×4 configs) | `run-exp.mjs e09-four-configs --save --timeout 2400000` | `e09-four-configs-2026-12-04T03-22-25-470Z.json` | OK — A 2/14, B 7/17, C 6/17, D 2/17 |
| 13 | 2026-12-04 03:55 | E-10 persistence/offline | `e10-offline.mjs --save` (prime online → CDP offline → offline phase) | `e10-persistence-offline-2026-12-04T03-55-57-407Z.json` | OK — Chrome available offline (prompt 3.4 s); Needle from Cache Storage (t-hotel OK, conf 0.394) |
| 14 | 2026-12-04 04:08 | E-06 streaming/latency/context | `run-exp.mjs e06-chrome-streaming --save` | `e06-chrome-streaming-2026-12-04T04-08-21-938Z.json` | OK — TTFB 410 ms, 33 chunks, text identical to plain |
| 15 | 2026-12-04 04:09 | E-08 resources | `run-exp.mjs e08-resources --save` | `e08-resources-2026-12-04T04-09-40-933Z.json` | OK — heap 2→36 MB; peak_ram_mb invalid in WASM confirmed |
| 16 | 2026-12-04 04:14 | E-11 attempt 2 | `e11-blazor.mjs` | `e11-blazor-subpath-static-2026-12-04T04-14-29-560Z.json` | PARTIAL — app boots, Chrome structured OK; path deep links ENOENT on static host → fragment routing added |
| 17 | 2026-12-04 04:31 | E-11 attempt 3 | `e11-blazor.mjs` | `e11-blazor-subpath-static-2026-12-04T04-31-49-318Z.json` | PARTIAL — artifacts 200 from local mount; Needle page hit vendored fail-closed "invalid inference metric" (WASM peak_ram_mb); adapter sanitizer added |
| 18 | 2026-12-04 04:44 | E-11 attempt 4 | `e11-blazor.mjs` (+cache disabled) | `e11-blazor-subpath-static-2026-12-04T04-44-33-211Z.json` | PARTIAL — stale adapter wasm from HTTP cache (old fingerprint 8ct53q46eq observed); driver moved to a fresh CDP target |
| 19 | 2026-12-04 ~04:5x | E-07 native baseline | `dotnet run` in `D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\e07-native` (NuGet CactusNeedleSharp 0.3.0, pinned local model) | copied to `e07-native-baseline-2026-12-04.json` | OK — runtime integrity verified; 19/19 items; decode 165.6 tps native; peak RAM 150.7 MB |
| 20 | 2026-12-04 05:16 | E-11 sealed | `e11-blazor.mjs --save` (fresh target, cache disabled, clearBrowserCache) | `e11-blazor-subpath-static-2026-12-04T05-16-10-757Z.json` | **OK — sealed**: app boots under subpath; structured page schema-valid (4.42 s); Needle page find_hotel correct, LowConfidence 0.394; 52 requests, only favicon 404 |

Notes: runs 2–3 are kept as evidence of the worker-boot fix (classic-script glue must
be loaded with `importScripts(blobUrl)`, and the worker source must not contain
backticks). Run 18 documents why the driver uses a fresh page target.
