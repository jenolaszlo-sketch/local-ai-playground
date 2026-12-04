# RESOURCE-LIFECYCLE — R-05, R-06, R-16 (D-05, D-10)

Date: 2026-12-04. Raw: `r05-chrome-lifecycle-*.json`, `r06-*.json`, `r16-needle-lifecycle-*.json`.

## Chrome Prompt API (R-05)

- Model ~4 GB downloaded once per profile (FEAS-01 E-01); warm `create()` ≈ 6.5 s.
- Context 9216 tokens; `append()` grows usage linearly; `oncontextoverflow` fires once at
  the ceiling (8424/9216 observed); prompts still work at 8439; `measureContextUsage`
  reports oversized inputs without error (420 006) — caller-side guard required.
- `clone()` duplicates the full context; `destroy()` is idempotent; use-after-destroy →
  `InvalidStateError`. Recovery = destroy + create (verified; kErrorUnknown not
  reproduced in 20 long-lived structured prompts).

## Needle WASM engine (R-16)

Boot (engine verify + worker boot) ~131–178 ms; `cactus_load` ~74–100 ms warm. Per step:

| Step | Result |
|---|---|
| init (9 refined tools) | rc 1109, **17.2 s** |
| complete | rc 62, 1.94 s, conf 0.4171 |
| complete after `cactus_reset` | rc 62, conf 0.4171, text not byte-identical (semantic compare!) |
| re-init without reset | ok, rc 1104, 17.1 s; next complete conf 0.4088 |
| init with empty tools `[]` | ok rc 28; complete → rc 0, conf 1.0 empty-call envelope |
| init with malformed tools `[{name:42}]` | **accepted silently (rc 11)** — the engine does not validate tools; the managed adapter must (it does: `NeedleValidation.Tools`) |
| complete after `terminate()` | was `TypeError: worker.postMessage of null` → **fixed in REFINE-01**: `lai-needle.js` rejects with a clear "engine is terminated" error |
| full re-boot in same page | ok; init 17 s; complete conf 0.4171 (identical to first boot) |

Memory: WASM `peak_ram_mb` is garbage (−2097151.x; 0.0 on the degenerate empty-input path)
and is nulled before parsing; native reports 150.7 MB. The engine runs in one Web Worker;
`cactus_*` conversation state is engine-global, so the adapter does reset→init per session
(mirroring the native one-session-per-process rule).

## Adapter lifecycle rules (implemented)

`NeedleWasmClient` (init once per page, sessions by handle, `ResetEngineAsync` recovery),
`BrowserNeedleClient` (gate-serialized session creation, fail-closed parse), UI reset /
recover buttons on Chat, Needle, Compare, Scenarios pages.
