using System.Text.Json;

namespace LocalAIPlayground.Core.Examples;

/// <summary>How an example is executed: pure schema extraction, or tool/function calling.</summary>
public enum ExampleMode
{
    /// <summary>The task is defined by a JSON Schema. Chrome runs it with per-call
    /// <c>responseConstraint</c> (R-02); Needle runs a synthetic <c>extract</c> tool whose
    /// parameters are the same schema (CactusNeedleSharp pattern).</summary>
    Extraction,

    /// <summary>The task is defined by tool definitions. Needle compiles calls directly;
    /// Chrome answers an equivalent <c>toolDecision</c> schema (tool name + free-form
    /// arguments + reasoning), which is a logically equivalent but engine-specific task.</summary>
    ToolSelection,
}

/// <summary>Which engines can execute an example. Engines are always independent.</summary>
public enum ExampleEngines
{
    None = 0,
    Chrome = 1,
    Needle = 2,
    Both = Chrome | Needle,
}

/// <summary>
/// One curated, fully editable playground example. Examples are data, not UI: adding an
/// example means adding a record here, no application-structure change. Input, schema,
/// tools and expected results are all editable in the UI at run time.
/// </summary>
public sealed record PlaygroundExample(
    string Id,
    string Title,
    string Category,
    string Description,
    ExampleMode Mode,
    ExampleEngines Engines,
    string Input,
    string SystemPrompt,
    /// <summary>JSON Schema for <see cref="ExampleMode.Extraction"/> examples (Chrome
    /// responseConstraint + Needle synthetic extract tool + local validation).</summary>
    string? SchemaJson,
    /// <summary>Tool definitions (CactusNeedleSharp wire format) for
    /// <see cref="ExampleMode.ToolSelection"/> examples. Never executed.</summary>
    string? ToolsJson,
    /// <summary>Semantic expectation used for display/comparison only — model output is
    /// never gated on it (comparison is order-insensitive for arrays of primitives).</summary>
    string? ExpectedJson,
    /// <summary>Known qualifications / limitations (cites REFINE-01 R-xx evidence).</summary>
    string Notes)
{
    /// <summary>Structural validation of this example's JSON payloads. Deterministic.</summary>
    public IReadOnlyList<string> Validate()
    {
        var problems = new List<string>();
        if (string.IsNullOrWhiteSpace(Id) || Id != Id.Trim().ToLowerInvariant())
            problems.Add($"{nameof(Id)} must be non-empty, trimmed, lowercase: '{Id}'");
        if (string.IsNullOrWhiteSpace(Title)) problems.Add("Title is required");
        if (string.IsNullOrWhiteSpace(Category)) problems.Add("Category is required");
        if (string.IsNullOrWhiteSpace(Description)) problems.Add("Description is required");
        if (Engines == ExampleEngines.None) problems.Add("at least one engine must be supported");
        // The deliberately empty-input example is the one case where empty text is the point.
        if (string.IsNullOrWhiteSpace(Input) && Id != "invalid-empty-input")
            problems.Add("Input is required");
        if (Mode == ExampleMode.Extraction && string.IsNullOrWhiteSpace(SchemaJson))
            problems.Add("Extraction examples require SchemaJson");
        if (Mode == ExampleMode.ToolSelection && string.IsNullOrWhiteSpace(ToolsJson))
            problems.Add("ToolSelection examples require ToolsJson");
        foreach (var (name, json) in new[] { (nameof(SchemaJson), SchemaJson), (nameof(ToolsJson), ToolsJson), (nameof(ExpectedJson), ExpectedJson) })
        {
            if (json is null) continue;
            try { using var doc = JsonDocument.Parse(json); }
            catch (JsonException e) { problems.Add($"{name} is not valid JSON: {e.Message}"); }
        }
        if (Mode == ExampleMode.ToolSelection && ToolsJson is not null)
        {
            try
            {
                using var doc = JsonDocument.Parse(ToolsJson);
                if (doc.RootElement.ValueKind != JsonValueKind.Array || doc.RootElement.GetArrayLength() == 0)
                    problems.Add("ToolsJson must be a non-empty JSON array");
            }
            catch (JsonException) { /* reported above */ }
        }
        return problems;
    }
}
