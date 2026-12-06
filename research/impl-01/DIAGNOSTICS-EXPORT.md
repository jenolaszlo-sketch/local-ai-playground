# DIAGNOSTICS-EXPORT — observability and user-initiated export (§8)

Implementation: `src/PlaygroundCore/Diagnostics/DiagnosticLog.cs`,
`src/PlaygroundCore/Export/ExperimentRecord.cs`,
`src/LocalAIPlayground/Services/ResultExporter.cs`,
`src/LocalAIPlayground/Pages/Diagnostics.razor`.

## What is collected

| Source | Content |
|---|---|
| `DiagnosticLog` | bounded in-memory log (capacity 1,000) of timestamped entries: level (info/warning/error), engine, category, message and key/value details |
| lifecycle history | every real transition of both engines (time, engine, from → to, reason, error) |
| engine facts | state, availability, last error, session-create time, chat session state, Needle boot/load/init time, cached flag, artifact provenance |
| browser environment | user agent, platform, language, theme, viewport, device pixel ratio, hardware concurrency, online flag, page URL |
| capabilities | the capability matrix with the per-capability limitation lists |
| run history | every run executed in this tab: engine, example id, outcome, init time, inference time |

The log records **what happened**, not a transcript of the model output: a diagnostic
entry never contains more model text than the user can already see on the page.

## The diagnostics page

`#/diagnostics` shows, top to bottom:

1. two engine fact cards (Chrome and Needle) with the live state badge;
2. the browser environment table and the Cache Storage artifact list
   (`lai-artifacts-v1`);
3. the capability matrix (what each engine can and cannot do);
4. the lifecycle history table (last 40 transitions, newest first);
5. the diagnostics log table with a level filter (all/info/warning/error);
6. the run history table with a per-run **Export** button.

Actions: **Refresh environment**, **Export diagnostics JSON**, **Clear log**.

## Export is user-initiated only

- **Export diagnostics JSON** builds the payload and triggers a browser download via
  the JS interop (`ResultExporter.ExportPayloadAsync`). The app has no backend, no
  telemetry and no upload path; the smoke recorded **0 requests outside the app
  origin** during the whole session.
- The download is a local file. In the material run it produced
  `lai-diagnostics-20261206-071514.json` (15,935 bytes), kept as sealed evidence in
  `D:\workstation-ops\workstation-toolkit\state\receipts\LOCAL-AI-PLAYGROUND-IMPL-01-R4\downloads\`.
- Payload shape (snake_case):

```json
{
  "app_version": "1.0.0-impl-01",
  "generated_at_utc": "…",
  "environment": { "user_agent": "…", "platform": "…", "theme": "dark", … },
  "engines": [
    { "id": "chrome", "state": "Ready", "availability": "available", "last_error": null, "session_create_ms": 701, "chat_session_open": true },
    { "id": "needle", "state": "Ready", "initialized": true, "boot_ms": …, "load_ms": …, "init_ms": …, "cached": true, "provenance": { … } }
  ],
  "capabilities": [ … ],
  "lifecycle": [ … ],
  "diagnostics": [ … ],
  "runs": [ … ],
  "cached_artifacts": ["cactus.js", "cactus.wasm", "needle3.cact"]
}
```

## Per-run experiment records

Each playground run can be exported individually (the **Export** button on the run
history row, and the export action in the result panel). The record
(`ExperimentRecord`, serialised with `JsonNamingPolicy.SnakeCaseLower`,
`record_version = "1.0"`) is deliberately verbose so a third party can reproduce the
observation without access to this application:

| Field group | Content |
|---|---|
| identity | `experiment_id`, `generated_at_utc`, `app_version`, `engine`, `engine_version` |
| example | id, title, category, mode (may differ from the catalogue if the user edited it) |
| input | the **edited** text and system prompt |
| task | the engine-specific task description |
| schema / tools / expectation | the exact JSON the run used |
| result | `outcome`, `raw_response`, `parsed_response` |
| validation | `ran`, `valid`, list of errors |
| chrome details | availability, temperature, top-k, abort support, download observed |
| needle details | confidence (advisory), rc, generated tokens, max new tokens, error code, outcome class, suppressed flag, tool count |
| timing | `init_ms`, `inference_ms`, `total_ms` and the clock that measured them |
| environment | user agent, platform, language, theme, viewport, DPR, concurrency, online flag, page URL |
| notes | free-form notes carried from the run (e.g. confidence is advisory) |

The suggested file name is `lai-<engine>-<example>-<timestamp>.json`.

## Privacy and safety properties

- No personal data is collected; the environment snapshot contains only browser
  properties that the page can read.
- Nothing leaves the machine unless the user saves a file.
- The exported diagnostics may contain the user's own prompt text — that is the point
  of a local export; the user decides where it goes.
