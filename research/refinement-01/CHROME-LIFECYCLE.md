# CHROME-LIFECYCLE — R-05 (D-05)

Date: 2026-12-04. Chrome 158.0.8127.88 via CDP. Raw results:
`experiments/refinement/results/r05-chrome-lifecycle-*.json`.

## Session lifecycle (one session, `temperature: 0, topK: 1`)

- `LanguageModel.create()` warm: **6.49 s** (model already in the profile; first-ever use
  downloads ~4 GB — FEAS-01 E-01).
- `append()` growth: contextUsage 2106 → 4212 → 6318 → 8424 over 4 appends of a ~2100-token
  block; on the 5th append the **`oncontextoverflow` event fired once** (usage frozen at
  8424/9216) and the append errored/ was a no-op — overflow is signalled, not silent.
- A small `prompt()` after growth still succeeded (8439/9216, 0.47 s).
- `measureContextUsage()` on a far-oversized input (420 006 tokens) returned the number
  **without error** — it is a measurement, not a guard; the caller must compare against
  `contextWindow` (9216).
- `clone()` succeeded and copied the full context (8439); the clone answers normally.
- `destroy()` then `prompt()` → `InvalidStateError: … The model execution session has been destroyed.`
  `destroy()` twice is idempotent (no throw).

## Bounded kErrorUnknown hunt

One long-lived session with `initialPrompts` system + `responseConstraint` per call,
**20 structured prompts** over the FEAS-01 corpus: **0 errors, kErrorUnknown NOT
reproduced** (final context 3497/9216). FEAS-01 E-04 likewise saw none in 12 prompts.
The owner-observed `kErrorUnknown` remains unreproduced under our bounded conditions; we
do not claim a root cause. Bounded recovery that *is* verified: destroy + create a fresh
session (used by the UI "Recover" buttons), and the JS handle map returns
`unknown session handle` for stale handles instead of throwing.

## Adapter consequences (implemented)

- `lai-chrome.js` keeps a handle map; `destroy` is idempotent; `probe`/`availability`
  expose the surface; `measureContextUsage(handle, input, options)` forwards options.
- `ChromeAiSession.DestroyAsync` swallows `JSDisconnectedException`.
- UI: Chat/Structured/Scenarios pages show context usage and provide "New session" /
  "Recover (new session)" buttons.
