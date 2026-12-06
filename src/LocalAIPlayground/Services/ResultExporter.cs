using System.Text.Json;
using LocalAIPlayground.Core.Export;

namespace LocalAIPlayground.Services;

/// <summary>
/// Keeps a small in-memory history of runs for the diagnostics page and performs
/// user-initiated exports. Records are serialised by <see cref="ExperimentSerializer"/>;
/// nothing is sent anywhere unless the user downloads a file.
/// </summary>
public sealed class ResultExporter
{
    private readonly BrowserEnvironment _environment;
    private readonly List<ExperimentRecord> _history = new();
    private const int MaxHistory = 20;

    public ResultExporter(BrowserEnvironment environment) => _environment = environment;

    public IReadOnlyList<ExperimentRecord> History => _history;

    public event Action? Changed;

    public void Add(ExperimentRecord record)
    {
        _history.Insert(0, record);
        while (_history.Count > MaxHistory) _history.RemoveAt(_history.Count - 1);
        Changed?.Invoke();
    }

    public Task ExportAsync(ExperimentRecord record) =>
        _environment.DownloadJsonAsync(ExperimentSerializer.SuggestedFileName(record), ExperimentSerializer.Serialize(record))
            .AsTask();

    public Task ExportPayloadAsync(string filename, object payload) =>
        _environment.DownloadJsonAsync(filename, JsonSerializer.Serialize(payload, ExperimentSerializer.Options)).AsTask();

    public Task ExportTextAsync(string filename, string text, string mime = "text/plain;charset=utf-8") =>
        _environment.DownloadTextAsync(filename, text, mime).AsTask();

    public string Serialize(ExperimentRecord record) => ExperimentSerializer.Serialize(record);

    public static EnvironmentSnapshot ToSnapshot(BrowserEnvInfo env) => new()
    {
        UserAgent = env.UserAgent,
        Platform = env.Platform,
        Language = env.Language,
        Theme = env.Theme,
        ViewportWidth = env.ViewportWidth,
        ViewportHeight = env.ViewportHeight,
        DevicePixelRatio = env.DevicePixelRatio,
        HardwareConcurrency = env.HardwareConcurrency,
        Online = env.Online,
        PageUrl = env.PageUrl,
    };
}
