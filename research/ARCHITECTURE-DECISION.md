# ARCHITECTURE-DECISION — how to ship the Cactus engine to the browser

## Alternatives considered

**Alternative A (chosen): use the upstream pinned WASM artifact.**
Upstream ships a prebuilt, pinned WASM build of exactly the engine version
CactusNeedleSharp 0.3.0 binds natively:
`Cactus-Compute/cactus@ f4ab2741… /releases/4.1.4/wasm/{cactus.js, cactus.wasm}`
(size + SHA-256 pins in `research/UPSTREAM.md`). The browser downloads the pair,
verifies size+SHA-256 in JS (`crypto.subtle`) before `cactus_load`, boots it in a
Web Worker, and calls the same ABI (`cactus_load/init/complete/reset/last_error`)
that `NeedleNative.cs` P/Invokes.

**Alternative B (rejected): Emscripten static link into `dotnet.native.wasm`**,
the way policy-playground ships CedarSharp/DogwoodSharp (`WasmBuildNative=true`,
`NativeFileReference`, per-repo Rust/C toolchains, wasm-opt flag caveats).

## Why A

1. **Same pins, less machinery.** The upstream artifact *is* the pinned engine;
   Alternative B would re-derive the same binary through a much heavier toolchain
   (emsdk 3.1.56, wasm-opt, staticlib build per upstream repo) for zero fidelity gain.
2. **No COOP/COEP needed.** The 4.1.4 WASM glue is single-threaded (no pthreads /
   SharedArrayBuffer), so it runs on GitHub Pages **without** cross-origin isolation
   headers — verified in the harness (`crossOriginIsolated=false`). policy-playground's
   static-linked bridges also avoid SAB, but A needs no native build step at all.
3. **Verifiable in the browser.** Size+SHA-256 of the served bytes is checked before
   load — the browser equivalent of the native `IntegrityVerified` pair gate that
   `NeedleClient` applies before trusting confidence calibration
   (`NeedleRuntimeInfo.ConfidenceCalibrated`). The vendored managed contracts are
   reused unchanged; only the transport differs.
4. **Model is shared, not duplicated.** `needle3.cact` (35 MB, pinned) is loaded via
   `cactus_load`; weights are never committed and are recoverable from the pinned HF
   revision.

## What the Blazor prototype reuses from CactusNeedleSharp

`src/ExperimentalAdapters/Vendored/` contains **verbatim copies** of the managed
files (namespace `CactusNeedleSharp` kept; provenance and the two deliberate
differences in `Vendored/PROVENANCE.md`): worker-protocol JSON types removed from
`NeedleJsonContext.cs`, and the native-only `INeedleClientFactory`/`NeedleClient`
references omitted. On top of that, `BrowserNeedleClient` implements
`IToolCallCompiler` / `IStructuredExtractor` / `INeedleSessionFactory` over the WASM
transport and parses envelopes with the vendored fail-closed `NeedleProtocol.Parse`.
`ChromeAiClient` wraps the Prompt API behind the same app-level session pattern.

## One transport quirk handled in the adapter (not in vendored code)

The WASM engine reports a garbage negative `peak_ram_mb` (measured −2097151.9), which
the vendored fail-closed parser rejects ("invalid inference metric"). The adapter
nulls an invalid `peak_ram_mb` before parsing and records it as *unavailable*
(`BrowserNeedleClient.SanitizeWasmMetrics`); natively the metric is real (150.7 MB).
