# KNOWN-LIMITATIONS

All items below are measured, not speculative; raw records in `experiments/results/`.

## Chrome Prompt API (Chrome 158.0.8127.88 as installed)

1. **`responseJSONSchema` is silently ignored** — free text returned after 94.5 s.
   Use `responseConstraint` instead (works, 19/19 schema-valid in E-02).
2. **No `inputUsage`/`inputQuota`** on this build; context accounting is
   `contextUsage`/`contextWindow` (9216) + `measureContextUsage`.
3. `LanguageModel.params()` is not a function; temperature is not clamped
   (`temperature: 999` accepted).
4. Model-quality limits: w-borders wrong in both configs; w-abstain answered with
   `["HU"]` under the schema; free-text config uses a wrong JSON key
   (`temperature_unit`) and hallucinates weather for tool items.
5. First `create()` costs 7–13 s (lazy init); the on-device model is ~4 GB in the
   profile and must be downloaded once per profile.
6. `kErrorUnknown` (owner-observed) **not reproduced** in 12 long-lived structured
   prompts — recorded as a negative result; no root cause claimed.

## Needle 3 in WASM

7. **Token-budget truncation**: long-reasoning items (`w-single`, `w-multi`,
   `w-borders`, `w-abstain`, `w-contradiction`, `t-knowledge`) truncate at
   256/1024/2048/4096 tokens (~19–72 s wasted before the error); only at 8192 did
   w-single complete (abstained, conf 0.25). Tool items that fit (t-hotel, t-flights)
   complete in ~1–1.5 s at 1024.
8. **Confidence is usually below the 0.80 policy gate** → most compilations classify
   as `LowConfidence` even when the call is semantically correct (t-hotel conf 0.587).
9. **`peak_ram_mb` is garbage in WASM** (−2097151.9); recorded as unavailable. The
   native runtime reports a real value (150.7 MB).
10. **Single-threaded**: decode ~57–71 tps in WASM vs 165.6 tps native on this
    18-core machine (~3×); no SAB/pthreads, so no COOP/COEP needed — trade-off is
    deliberate (Alternative A).
11. Semantic miss: w-alias-unit emitted `["UK"]` instead of `["GB"]` (catalogue
    alias not normalized by the model in that run).
12. Engine init (`cactus_init`) costs ~6.2 s per session in the browser.

## Blazor WASM prototype / static hosting

13. Deep links must use the fragment (`#/needle`); path URLs 404 on Pages.
14. The published `index.html` must keep the empty `<script type="importmap">`
    placeholder, else the app 404s on `_framework/dotnet.js` and never boots.
15. Model weights must not be committed; the app fetches the pinned artifacts at
    runtime and hash-verifies them (local mount in verification, pinned HF URLs in a
    real deployment).
16. `favicon.ico` 404s unless shipped (cosmetic).

## Workstation / process

17. ~3.4 GB free RAM → all model workloads ran sequentially, never in parallel.
18. PowerShell 5.1 only on this box (no `&&`, no `head/tail/wc`, `curl` is an alias —
    use `curl.exe`); the workstation toolkit's health script could not be executed
    under PS 5.1 — noted, not blocking.
19. Experimental Chrome runs on a separate `--user-data-dir` under
    `D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\`; the owner's real profile was only read
    (model copied out), never modified.
