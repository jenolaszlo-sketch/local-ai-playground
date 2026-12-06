# KNOWN-LIMITATIONS — what the playground does not do (IMPL-01)

Application-level limitations. The measurement-level limitations of the two engines
live in the FEAS-01 and REFINE-01 evidence (`research/KNOWN-LIMITATIONS.md`,
`research/refinement-01/KNOWN-LIMITATIONS.md`) and are referenced here where they
shape the UI.

## Chrome Prompt API (Gemini Nano)

1. **Chrome only.** `LanguageModel` exists in the installed Chrome 158 build; other
   browsers expose no equivalent, so the Chrome engine reports `Unavailable` there.
2. **The on-device model is ~4 GB per browser profile.** On a cold profile the first
   session creation downloads it. The app shows the `DownloadRequired` → `Downloading`
   → `Ready` path, but the platform exposes no download progress for the model, so no
   percentage is invented.
3. **Structured output is grammar-enforced, not semantically enforced** (R-02/R-03/R-04).
   `responseConstraint` constrains the *shape* of the answer; `responseJSONSchema` is
   ignored, create-time constraints are not enforced, and only the core schema subset
   is accepted. The UI therefore always adds the note *"schema validity does not imply
   semantic correctness"*.
4. **No native tool calling.** Chrome cannot call tools; tool selection is emulated
   with a `toolDecision` schema. REFINE-01 R-12 observed that Chrome over-calls in
   ambiguous situations, while Needle abstains more reliably.
5. **Context window 9,216 tokens (observed).** Long conversations are the user's
   responsibility; the app does not implement compaction.
6. **Cancellation aborts the request.** The partial answer is discarded rather than
   shown as a completed response; the UI states that the response was discarded
   (cancelled or superseded).
7. **Memory pressure.** Loading the on-device model needs several GiB of free RAM.
   On the 16 GiB verification workstation the free physical memory transiently drops
   to ~0 GiB when another browser session is open; two of the four registered
   material runs were stopped by the workstation toolkit's 768 MiB host floor for
   exactly this reason (`EXPERIMENT-LEDGER.md`, B-03/B-04).

## Cactus Needle 3 (WebAssembly)

8. **No conversation, no streaming, no cancellation.** The build exposes one
   compilation per session. The app therefore renders **no** stop button for the
   Needle engine and says so; no cancel affordance is faked.
9. **Initialisation is expensive and scales with the tool set** (R-16): ~6.2 s for a
   five-tool set, ~17 s for nine tools. The catalogue therefore uses minimal tool sets.
10. **The token budget is a hard cut-off.** `rc` is the number of generated tokens;
    `rc >= budget` or `error_code == "truncated"` means the budget was exhausted
    (R-06). The app classifies that as a failed/short result instead of pretending the
    answer is complete.
11. **`peak_ram_mb` is meaningless in the WASM build** (R-07): the native value is
    garbage there and is sanitised to `null` by the vendored parser (fail-closed).
12. **Confidence is advisory.** The model reports 0.9660 for the `tool-cancel`
    example, but REFINE-01 R-08 showed confidences up to 0.675 on the hard corpus and
    a weak correlation with correctness. The app labels confidence as advisory and
    applies the conservative 0.80 policy for the outcome label (`Success` at exactly
    0.80 is inclusive).
13. **Generated calls are never executed.** Not by the app, not by the browser: the
    call is shown as data. There is no execution endpoint anywhere in the codebase.

## The playground itself

14. **No Chrome→Needle pipeline.** REFINE-01 R-14 showed that it is never better and
    sometimes harmful. The comparison lab therefore runs both engines independently.
15. **The expectations are not ground truth.** They encode the REFINE-01 corpus
    expectations; a difference is reported as a difference with its JSON path, and the
    app never converts a difference into a correctness verdict.
16. **Artifacts are not part of the site.** The Needle engine + weights (~35 MB) are
    fetched at first use from a mounted mirror or from the pinned upstream URLs, and
    they are cached per browser profile. Remote fetching requires an explicit opt-in.
17. **The application shell is not cached for offline use.** Only the Needle artifacts
    are stored in Cache Storage. Offline *inference* works after the first load (the
    engine re-verifies the cached artifacts); offline *navigation* still needs the
    browser's own HTTP cache for the app shell. No service worker is registered.
18. **The in-memory history is per tab.** The diagnostics log and run history live in
    the tab; they are exported to a file if they should survive a reload.
19. **English-first.** The catalogue contains one non-English example
    (`weather-hungarian`) to show normalisation, but the UI is English only.
20. **Single user, single machine.** No accounts, no sync, no sharing: the export
    file is the only way to move an observation elsewhere.

## Verification tooling

21. **The end-to-end harness needed crash resilience.** The first registered run
    (R1) lost the Blazor document under host memory pressure and timed out waiting
    for the Needle engine. The harness now detects a dead page, reloads once and
    retries the Needle initialisation; the product code additionally rejects pending
    calls when the WASM worker dies (`worker.onerror` / `worker.onmessageerror`).
22. **The final material run depends on a pre-warmed browser.** To stay above the
    workstation toolkit's host-memory floor, the Chrome instance was launched and
    warmed outside the registered run and the run attached to it over CDP. This is a
    property of the 16 GiB verification host, not of the application.
