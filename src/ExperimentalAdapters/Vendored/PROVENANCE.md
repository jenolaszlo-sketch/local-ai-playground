# Vendored CactusNeedleSharp components (experimental reuse)

The files in this directory are **verbatim copies** of managed source files from the
canonical repository `CactusNeedleSharp` 0.3.0:

- Repository: https://github.com/jenolaszlo-sketch/cactus-needle-sharp
- Commit: `a6be373` ("Record Needle 3 hosted CI qualification"), branch `main`, tag `v0.3.0`
- License of the upstream wrapper and these copies: **Apache-2.0** (see upstream `LICENSE`)

Copied files and their upstream paths (`src/CactusNeedleSharp/`):

| File here | Upstream path | Role |
|---|---|---|
| `Abstractions.cs` | `Abstractions.cs` | `IToolCallCompiler`, `IStructuredExtractor`, `INeedleSession(Factory)`, `ToolCallCompilation` + outcome classification, `NeedleToolCall`, `NeedleExtractionResult<T>` |
| `Exceptions.cs` | `Exceptions.cs` | Exception hierarchy |
| `NeedleTool.cs` | `NeedleTool.cs` | `NeedleTool` / `NeedleTool<TArguments>` |
| `NeedleToolCallExtensions.cs` | `NeedleToolCallExtensions.cs` | Argument deserialization |
| `Options.cs` | `Options.cs` | Options/policy/artifact records (`NeedleConfidencePolicy.MinimumConfidence = 0.80`) |
| `NeedleSystemFacts.cs` | `NeedleSystemFacts.cs` | System-facts formatting |
| `Validation.cs` | `Validation.cs` | Managed validation (tools, options, native text) |
| `JsonSchemaGenerator.cs` | `JsonSchemaGenerator.cs` | JSON Schema generation from `JsonTypeInfo` |
| `Serialization/NeedleArgumentSchema.cs` | `Serialization/NeedleArgumentSchema.cs` | Deterministic JSON-Schema subset validator used for fail-closed argument checks |
| `Serialization/NeedleProtocol.cs` | `Serialization/NeedleProtocol.cs` | Native response envelope parsing + accepted/rejected/suppressed split |
| `Serialization/NeedleJsonContext.cs` | `Serialization/NeedleJsonContext.cs` | Source-generated JSON context (trimmed to the vendored types; worker-host types removed) |

## Deliberately NOT vendored (native-only / process-bound)

- `Native/NeedleNative.cs` — P/Invoke into a native shared library; replaced here by the
  WASM transport (`Browser/NeedleWasmTransport.cs`) that calls the same six exports
  (`cactus_load`, `cactus_init`, `cactus_complete`, `cactus_reset`, `cactus_last_error`,
  `cactus_set_threads`) through the upstream `releases/4.1.4/wasm` build.
- `NeedleClient.cs` — in-process native client with process-global model/conversation state.
- `Workers/*`, `CactusNeedleSharp.Worker` — process-based worker pool (inappropriate in a browser).
- `Artifacts/HuggingFaceNeedleArtifactProvider.cs` — filesystem cache + wheel download;
  replaced by in-browser SHA-256 verification against the same pins (`Browser/NeedlePins.cs`).

## Modifications vs. upstream

Only the following mechanical changes were made; no logic was altered:

- `Serialization/NeedleJsonContext.cs`: removed `[JsonSerializable]` entries for the
  worker-protocol types (`WorkerRequest`, `WorkerResponse`, `WorkerHandshake`,
  `WorkerInitializePayload`, `WorkerCompletePayload`) which are not vendored.
- `Abstractions.cs`, `Options.cs`: XML doc comments referencing the native-only
  `NeedleClient` type were rewritten as plain text, and the `INeedleClientFactory`
  interface (whose factory method returns the native-only `NeedleClient`) was omitted;
  neither type is vendored. The browser adapter implements the remaining contracts.
- Namespace left as `CactusNeedleSharp` so the copies compile unchanged; this assembly is
  an isolated experimental implementation, **not** the published `CactusNeedleSharp` package.
