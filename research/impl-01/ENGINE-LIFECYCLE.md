# ENGINE-LIFECYCLE — observable states and stale-response protection (§7)

Implementation: `src/PlaygroundCore/Engines/EngineLifecycle.cs` (state machine),
`src/PlaygroundCore/Execution/RunGuard.cs` (stale-response guard),
`src/PlaygroundCore/Engines/CapabilityMatrix.cs` (what each engine can do),
`src/LocalAIPlayground/Services/EngineRegistry.cs` (drives both from the UI).

## The nine states

| State | Meaning | How it is reached |
|---|---|---|
| `Unknown` | no probe has completed yet (initial state) | start-up; also after a reset-to-unknown for retry |
| `Unavailable` | the engine cannot run in this browser/environment | probe: `LanguageModel` absent, or availability `unavailable` |
| `DownloadRequired` | supported, but a model/artifact must be fetched first | probe: availability `downloadable`; Chrome model not yet present in the profile |
| `Downloading` | a download is in progress | Chrome: first session creation downloads the on-device model. Needle: artifacts are fetched and verified |
| `Ready` | initialised and idle | probe succeeded, or artifacts verified and the engine is loaded |
| `Running` | an inference is executing | a run started |
| `Failed` | the last operation failed (error retained and displayed) | exception during probe, session creation, initialisation or inference |
| `Cancelled` | the last operation was cancelled by the user | the user pressed **Stop** on a Chrome generation |
| `Disposed` | resources were released; terminal until re-probed | explicit teardown (worker terminated, session destroyed) |

The UI never infers a state it has not observed: e.g. it does not claim a model is
cached before `availability()` says so, and it never shows `Downloading` for a
progress bar that the platform does not expose. Needle reports **byte-level download
progress** because the WASM transport exposes it; Chrome only exposes
availability, so its "downloading" phase is shown without a fabricated percentage.

## Transition rules

The state machine validates every transition against an explicit allow-map:

```
Unknown          -> Unavailable | DownloadRequired | Ready | Disposed
Unavailable      -> Unknown | Disposed
DownloadRequired -> Downloading | Disposed
Downloading      -> Ready | Failed | Cancelled | Disposed
Ready            -> Running | Failed | Disposed
Running          -> Ready | Failed | Cancelled | Disposed
Failed           -> Unknown | DownloadRequired | Downloading | Disposed
Cancelled        -> Ready | Unknown | Disposed
Disposed         -> (terminal)
```

- An illegal transition throws (`InvalidOperationException`) instead of silently
  corrupting the UI state; user-visible failures use `TryTransition`, which returns
  `false` and leaves the state untouched.
- A repeated transition is a **no-op**: it returns `false` and raises no event, so a
  second "Re-check" cannot reset a live state.
- Every real transition is recorded with a reason, a UTC timestamp and (for `Failed`)
  the error text; the diagnostics page shows the full history.

## Stale-response protection

`RunGuard` issues a monotonic `(Id, Generation)` token per run:

- `Begin()` increments the generation and invalidates every previously issued token;
- `IsCurrent(token)` is false for anything older, so a late result is **discarded**
  instead of overwriting a newer result;
- `Cancel(token)` invalidates the active run (user pressed **Stop** or pressed
  **Reset** while a generation was in flight);
- `Complete(token)` closes the active run without touching the generation;
- `InvalidateAll()` is used on dispose.

This is what makes *Reset* safe: the previous generation may still be streaming in the
browser, but its token is stale, so the transcript is not repopulated by the old
answer. The same guard is used by the structured page, the Needle page and the
comparison lab, so a slow engine can never overwrite the result of a newer run.

## What the user sees

- The header shows a badge per engine with the current state
  (`EngineBadge.razor`): e.g. `Chrome · ready`, `Needle · downloading`.
- Every playground page shows the state next to its controls and disables the controls
  that cannot be used in the current state.
- The diagnostics page lists every transition (time, engine, from → to, reason, error)
  and the current state of both engines.
- Errors are never swallowed: the last error stays visible until the next successful
  transition to `Ready`.

## Engine differences that the state machine makes visible

| Capability | Chrome | Needle |
|---|---|---|
| conversation | yes | no (one compilation per session) |
| streaming | yes | no |
| user cancellation | yes (`AbortSignal` → `AbortError`) | **not exposed by the build** — no cancel button is rendered |
| native tool selection | no (emulated with a `toolDecision` schema) | yes (the engine compiles the call) |
| structured output | `responseConstraint` (grammar enforced, R-02/R-04) | extraction tool / native tools |
| context window | 9,216 tokens observed | not applicable |
| first-use download | ~4 GB on-device model per Chrome profile | ~35 MB engine + model (cached in `lai-artifacts-v1`) |

The capability matrix is data (`CapabilityMatrix.cs`) and is rendered on the overview
and diagnostics pages, so a missing capability is shown as *missing* rather than
hidden.
