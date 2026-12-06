using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using LocalAIPlayground.Core.Engines;
using LocalAIPlayground.Core.Examples;

namespace LocalAIPlayground.Core.Export;

/// <summary>How long each phase took. All values are milliseconds.</summary>
public sealed class RunTiming
{
    /// <summary>Engine initialisation (Chrome: session creation; Needle: boot + load + compile).</summary>
    public double? InitMs { get; set; }

    /// <summary>The inference call itself.</summary>
    public double? InferenceMs { get; set; }

    /// <summary>Observed total from the user action to the finished result.</summary>
    public double? TotalMs { get; set; }

    /// <summary>Where the numbers came from, so they are never mistaken for server timings.</summary>
    public string Clock { get; set; } = "browser performance.now() around the engine call";
}

/// <summary>Input actually submitted, after any edits the user made in the UI.</summary>
public sealed class ExperimentInput
{
    public string? Text { get; set; }
    public string? SystemPrompt { get; set; }
}

/// <summary>Result of the local schema check (JSON Schema subset), if one ran.</summary>
public sealed class ValidationSummary
{
    public bool Ran { get; set; }
    public bool Valid { get; set; }
    public IReadOnlyList<string> Errors { get; set; } = [];
}

/// <summary>Details only the Chrome engine can report.</summary>
public sealed class ChromeDetails
{
    public string? Availability { get; set; }
    public double? Temperature { get; set; }
    public int? TopK { get; set; }
    public bool? AbortSupported { get; set; }
    public bool? DownloadObserved { get; set; }
}

/// <summary>Details only Needle reports (CactusNeedleSharp envelope).</summary>
public sealed class NeedleDetails
{
    /// <summary>Advisory model confidence; never a correctness guarantee (R-08).</summary>
    public double? Confidence { get; set; }

    /// <summary>Return code from the native call: &gt;= 0 tokens generated, &lt; 0 error (R-06).</summary>
    public int? Rc { get; set; }

    public int? GeneratedTokens { get; set; }
    public int? MaxNewTokens { get; set; }
    public string? ErrorCode { get; set; }

    /// <summary>Success | LowConfidence | Suppressed | NoCall | Failed (0.80 boundary inclusive).</summary>
    public string? OutcomeClass { get; set; }

    public bool? WasSuppressed { get; set; }
    public int? ToolCount { get; set; }
}

/// <summary>Browser facts needed to interpret a record later. No personal data.</summary>
public sealed class EnvironmentSnapshot
{
    public string? UserAgent { get; set; }
    public string? Platform { get; set; }
    public string? Language { get; set; }
    public string? Theme { get; set; }
    public int? ViewportWidth { get; set; }
    public int? ViewportHeight { get; set; }
    public double? DevicePixelRatio { get; set; }
    public int? HardwareConcurrency { get; set; }
    public bool? Online { get; set; }
    public string? PageUrl { get; set; }
}

/// <summary>Example identity as recorded in an export (values may have been edited at run time).</summary>
public sealed class ExperimentExample
{
    public string? Id { get; set; }
    public string? Title { get; set; }
    public string? Category { get; set; }
    public string? Mode { get; set; }
}

/// <summary>
/// Self-contained, user-initiated export of one run. The record is deliberately verbose:
/// it contains the exact edited input, the engine-specific task definition, the raw and
/// parsed response, timings and diagnostics summary, so a third party can reproduce the
/// observation without access to this application.
/// </summary>
public sealed class ExperimentRecord
{
    public string RecordVersion { get; set; } = AppInfo.ExportSchemaVersion;
    public string AppVersion { get; set; } = AppInfo.Version;
    public DateTimeOffset GeneratedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public string ExperimentId { get; set; } = Guid.NewGuid().ToString("N");
    public string Engine { get; set; } = "";
    public string? EngineVersion { get; set; }
    public string? TaskDescription { get; set; }
    public ExperimentExample? Example { get; set; }
    public ExperimentInput Input { get; set; } = new();
    public string? SchemaJson { get; set; }
    public string? ToolsJson { get; set; }
    public string? ExpectedJson { get; set; }
    public RunTiming Timing { get; set; } = new();
    public string? Outcome { get; set; }
    public string? RawResponse { get; set; }
    public JsonNode? ParsedResponse { get; set; }
    public ValidationSummary Validation { get; set; } = new();
    public ChromeDetails? Chrome { get; set; }
    public NeedleDetails? Needle { get; set; }
    public EnvironmentSnapshot? Environment { get; set; }
    public IReadOnlyList<string> Notes { get; set; } = [];
}

/// <summary>Stable snake_case serialisation for experiment records.</summary>
public static class ExperimentSerializer
{
    public static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DictionaryKeyPolicy = JsonNamingPolicy.SnakeCaseLower,
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    public static string Serialize(ExperimentRecord record) =>
        JsonSerializer.Serialize(record, Options);

    public static ExperimentRecord Deserialize(string json) =>
        JsonSerializer.Deserialize<ExperimentRecord>(json, Options)
        ?? throw new JsonException("Experiment record JSON deserialised to null.");

    public static ExperimentRecord Build(
        EngineId engine,
        PlaygroundExample? example,
        string input,
        string? systemPrompt,
        string? schemaJson,
        string? toolsJson,
        string? expectedJson,
        string taskDescription,
        string outcome,
        string? rawResponse,
        JsonNode? parsedResponse,
        RunTiming timing,
        ValidationSummary? validation = null,
        ChromeDetails? chrome = null,
        NeedleDetails? needle = null,
        EnvironmentSnapshot? environment = null,
        IEnumerable<string>? notes = null) => new()
        {
            Engine = engine == EngineId.Chrome ? "chrome" : "needle",
            EngineVersion = engine == EngineId.Chrome ? "Chrome built-in LanguageModel (Gemini Nano)" : NeedleVersionLabel,
            Example = example is null ? null : new ExperimentExample
            {
                Id = example.Id,
                Title = example.Title,
                Category = example.Category,
                Mode = example.Mode.ToString(),
            },
            Input = new ExperimentInput { Text = input, SystemPrompt = systemPrompt },
            SchemaJson = schemaJson,
            ToolsJson = toolsJson,
            ExpectedJson = expectedJson,
            TaskDescription = taskDescription,
            Outcome = outcome,
            RawResponse = rawResponse,
            ParsedResponse = parsedResponse,
            Timing = timing,
            Validation = validation ?? new ValidationSummary(),
            Chrome = chrome,
            Needle = needle,
            Environment = environment,
            Notes = notes?.ToArray() ?? [],
        };

    /// <summary>Pinned Needle build label (see research/refinement-01 artefacts).</summary>
    public const string NeedleVersionLabel = "Needle 3 / Cactus WASM 4.1.4 (rev f4ab2741)";

    /// <summary>Filesystem-safe, descriptive export filename.</summary>
    public static string SuggestedFileName(ExperimentRecord record)
    {
        var engine = string.IsNullOrWhiteSpace(record.Engine) ? "engine" : record.Engine;
        var example = record.Example?.Id ?? "run";
        var stamp = record.GeneratedAtUtc.ToLocalTime().ToString("yyyyMMdd-HHmmss");
        return $"lai-{engine}-{example}-{stamp}.json";
    }
}
