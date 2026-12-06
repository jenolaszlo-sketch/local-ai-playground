namespace LocalAIPlayground.Core.Engines;

/// <summary>
/// Capabilities of one engine, as established by FEAS-01/REFINE-01 evidence. This matrix
/// is data so the UI can render honest, engine-specific affordances instead of pretending
/// both engines expose the same API. It must not overstate: "supported" means observed.
/// </summary>
public sealed record EngineCapabilities(
    EngineId Engine,
    string DisplayName,
    string ShortDescription,
    bool Conversation,
    bool Streaming,
    bool UserCancellation,
    bool NativeToolSelection,
    bool StructuredOutput,
    bool SystemPrompt,
    bool DownloadProgress,
    bool OfflineAfterFirstUse,
    int? ContextTokens,
    string StructuredOutputMechanism,
    string AvailabilityProbe,
    string CancellationMechanism,
    string[] Limitations)
{
    /// <summary>Stable list for UI tables and tests.</summary>
    public static IReadOnlyList<EngineCapabilities> All { get; } =
    [
        new(
            EngineId.Chrome,
            "Chrome Prompt API",
            "Gemini Nano through Chrome's built-in LanguageModel API (Chrome 138+).",
            Conversation: true,
            Streaming: true,
            UserCancellation: true,
            NativeToolSelection: false,
            StructuredOutput: true,
            SystemPrompt: true,
            DownloadProgress: false,
            OfflineAfterFirstUse: true,
            ContextTokens: 9216,
            StructuredOutputMechanism:
                "Per-call responseConstraint (JSON Schema). The schema is enforced grammatically for that call only.",
            AvailabilityProbe: "LanguageModel.availability() -> available | downloadable | unavailable",
            CancellationMechanism: "AbortSignal on the in-flight prompt; abort raises AbortError.",
            Limitations:
            [
                "First use of a model output requires a ~4 GB per-profile model download; availability() cannot promise offline before that completes.",
                "responseJSONSchema is ignored in Chrome 158; responseConstraint is required (R-02).",
                "Schema conformance is grammatical, not semantic: a valid answer can still be wrong (R-03).",
                "No native function calling; tool selection is expressed as an equivalent toolDecision schema.",
                "Arguments of a free-form object are untyped, so a number may arrive as a string (R-13).",
                "Temperature/topK are accepted but not a determinism control.",
            ]),
        new(
            EngineId.Needle,
            "Cactus Needle",
            "Needle 3 (Cactus Compute) compiled to WebAssembly and run fully locally.",
            Conversation: false,
            Streaming: false,
            UserCancellation: false,
            NativeToolSelection: true,
            StructuredOutput: true,
            SystemPrompt: false,
            DownloadProgress: true,
            OfflineAfterFirstUse: true,
            ContextTokens: null,
            StructuredOutputMechanism:
                "Native tool definitions; an extraction schema is wrapped as a synthetic extract tool. Output is a typed call, not free text.",
            AvailabilityProbe: "WASM + model artifacts fetched and SHA-256 verified before the engine is loaded.",
            CancellationMechanism: "None exposed by the pinned WASM build; the playground never fabricates one.",
            Limitations:
            [
                "Cold start ~131–178 ms boot plus ~74–100 ms model load; initialisation grows with tool-definition size (5 tools ~6 s, 9 tools ~17 s).",
                "Fixed token budget; a truncated generation reports rc < 0 / error_code truncated (R-06).",
                "Confidence is advisory; the 0.80 policy threshold classifies outcomes but is not a correctness guarantee (R-08).",
                "No conversation, streaming or user cancellation in the pinned build.",
                "Generated tool calls are displayed only and are never executed.",
                "A single engine instance is serialised; concurrent runs are not supported.",
            ]),
    ];

    public static EngineCapabilities For(EngineId engine) =>
        All.Single(c => c.Engine == engine);
}
