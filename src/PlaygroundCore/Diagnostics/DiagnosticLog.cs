using System.Collections.ObjectModel;
using LocalAIPlayground.Core.Engines;

namespace LocalAIPlayground.Core.Diagnostics;

public enum DiagnosticLevel
{
    Info,
    Warning,
    Error,
}

/// <summary>One diagnostic entry. Details are key/value strings so they serialise simply.</summary>
public sealed record DiagnosticEntry(
    DateTimeOffset AtUtc,
    DiagnosticLevel Level,
    EngineId? Engine,
    string Category,
    string Message,
    IReadOnlyDictionary<string, string>? Details = null)
{
    public string TimeText => AtUtc.ToLocalTime().ToString("HH:mm:ss.fff");

    public string EngineText => Engine?.ToString() ?? "app";
}

/// <summary>
/// Bounded, thread-safe in-memory diagnostics log. It records what actually happened
/// (probes, lifecycle transitions, timings, failures) so a user can export a reproducible
/// record. The log never contains model output beyond what the user already sees, and the
/// application sends nothing anywhere unless the user saves the export themselves.
/// </summary>
public sealed class DiagnosticLog
{
    private readonly object _gate = new();
    private readonly LinkedList<DiagnosticEntry> _entries = new();
    private readonly int _capacity;

    public DiagnosticLog(int capacity = 1000)
    {
        if (capacity < 1) throw new ArgumentOutOfRangeException(nameof(capacity));
        _capacity = capacity;
    }

    public int Capacity => _capacity;

    public int Count
    {
        get { lock (_gate) return _entries.Count; }
    }

    /// <summary>Raised after an entry is added or the log is cleared.</summary>
    public event Action? Changed;

    public DiagnosticEntry Add(DiagnosticLevel level, string category, string message,
        EngineId? engine = null, IReadOnlyDictionary<string, string>? details = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(category);
        ArgumentException.ThrowIfNullOrWhiteSpace(message);

        var entry = new DiagnosticEntry(DateTimeOffset.UtcNow, level, engine, category, message, details);
        lock (_gate)
        {
            _entries.AddLast(entry);
            while (_entries.Count > _capacity) _entries.RemoveFirst();
        }
        Changed?.Invoke();
        return entry;
    }

    public DiagnosticEntry Info(string category, string message, EngineId? engine = null,
        IReadOnlyDictionary<string, string>? details = null) =>
        Add(DiagnosticLevel.Info, category, message, engine, details);

    public DiagnosticEntry Warn(string category, string message, EngineId? engine = null,
        IReadOnlyDictionary<string, string>? details = null) =>
        Add(DiagnosticLevel.Warning, category, message, engine, details);

    public DiagnosticEntry Error(string category, string message, EngineId? engine = null,
        IReadOnlyDictionary<string, string>? details = null) =>
        Add(DiagnosticLevel.Error, category, message, engine, details);

    /// <summary>Snapshot in chronological order (safe to enumerate while new entries arrive).</summary>
    public IReadOnlyList<DiagnosticEntry> Snapshot()
    {
        lock (_gate) return new ReadOnlyCollection<DiagnosticEntry>(_entries.ToArray());
    }

    public IReadOnlyList<DiagnosticEntry> Snapshot(EngineId engine) =>
        Snapshot().Where(e => e.Engine == engine).ToArray();

    public void Clear()
    {
        lock (_gate) _entries.Clear();
        Changed?.Invoke();
    }
}
