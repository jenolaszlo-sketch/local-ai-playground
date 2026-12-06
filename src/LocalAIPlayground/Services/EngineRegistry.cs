using System.Diagnostics;
using System.Text.Json;
using LocalAIPlayground.Adapters.Browser;
using LocalAIPlayground.Core.Diagnostics;
using LocalAIPlayground.Core.Engines;
using LocalAIPlayground.Core.Execution;

namespace LocalAIPlayground.Services;

/// <summary>One message in the Chrome conversation transcript.</summary>
public sealed class ChatTurn
{
    public string Role { get; init; } = "user";
    public string Text { get; set; } = "";
    public double? Ms { get; set; }
    public bool IsError { get; set; }
    public DateTimeOffset AtUtc { get; init; } = DateTimeOffset.UtcNow;
    public bool IsUser => Role == "user";
    public string Label => IsUser ? "You" : "Chrome";
}

/// <summary>
/// Single source of truth for both engines: lifecycle state, probe/initialisation facts,
/// the persistent Chrome chat session, stale-response guards and the diagnostics log.
/// The two engines are independent; nothing in here chains Chrome output into Needle.
/// </summary>
public sealed class EngineRegistry : IAsyncDisposable
{
    private readonly ChromeAiClient _chrome;
    private readonly BrowserNeedleClient _needle;
    private readonly BrowserEnvironment _environment;
    private readonly DiagnosticLog _diagnostics = new(1000);
    private readonly RunGuard _chromeGuard = new();
    private readonly RunGuard _needleGuard = new();
    private readonly List<LifecycleChange> _lifecycleHistory = new();
    private readonly List<ChatTurn> _chatTurns = new();
    private ChromeAiSession? _chatSession;
    private string? _chatConfigKey;
    private RunToken _activeChromeToken;
    private RunToken _activeNeedleToken;
    private bool _needleInitialized;

    public EngineRegistry(ChromeAiClient chrome, BrowserNeedleClient needle, BrowserEnvironment environment)
    {
        _chrome = chrome;
        _needle = needle;
        _environment = environment;
        ChromeLifecycle.Changed += OnLifecycleChanged;
        NeedleLifecycle.Changed += OnLifecycleChanged;
    }

    public EngineLifecycle ChromeLifecycle { get; } = new(EngineId.Chrome);
    public EngineLifecycle NeedleLifecycle { get; } = new(EngineId.Needle);
    public DiagnosticLog Diagnostics => _diagnostics;
    public IReadOnlyList<LifecycleChange> LifecycleHistory => _lifecycleHistory;
    public IReadOnlyList<ChatTurn> ChatTurns => _chatTurns;

    public ChromeProbe? ChromeProbe { get; private set; }
    public string? ChromeAvailability { get; private set; }
    public string? ChromeError { get; private set; }
    public bool ChromeProbed { get; private set; }
    public double? ChromeSessionCreateMs { get; private set; }

    public string? NeedleProvenance { get; private set; }
    public string? NeedleError { get; private set; }
    public bool NeedleInitialized => _needleInitialized;
    public double? NeedleInitMs { get; private set; }
    public double? NeedleBootMs { get; private set; }
    public double? NeedleLoadMs { get; private set; }
    public bool? NeedleCached { get; private set; }
    public string? NeedleProgressPhase { get; private set; }
    public long NeedleProgressLoaded { get; private set; }
    public long NeedleProgressTotal { get; private set; }

    public string NeedleProgressText
    {
        get
        {
            if (NeedleProgressPhase is null) return "";
            var phase = NeedleProgressPhase switch
            {
                "engine-js" => "engine glue",
                "engine-wasm" => "engine WASM",
                "model" => "model weights",
                _ => NeedleProgressPhase,
            };
            var percent = NeedleProgressTotal > 0
                ? $" {(int)Math.Clamp(NeedleProgressLoaded * 100 / NeedleProgressTotal, 0, 100)}%"
                : "";
            return $"downloading {phase}{percent}";
        }
    }

    /// <summary>Raised whenever observable application state changes.</summary>
    public event Action? Changed;

    public EngineLifecycle Lifecycle(EngineId engine) =>
        engine == EngineId.Chrome ? ChromeLifecycle : NeedleLifecycle;

    // ---------------- Chrome ----------------

    /// <summary>Probe the Prompt API and map its availability onto the lifecycle.</summary>
    public async Task ProbeChromeAsync()
    {
        if (ChromeLifecycle.State is EngineState.Failed or EngineState.Unavailable or EngineState.Disposed)
            ResetForRetry(ChromeLifecycle);
        _diagnostics.Info("chrome", "probing LanguageModel.availability()", EngineId.Chrome);
        try
        {
            var probe = await _chrome.ProbeAsync();
            ChromeProbe = probe;
            ChromeProbed = true;
            ChromeError = probe.Present ? null : probe.Error;
            ChromeAvailability = probe.Availability;
            if (!probe.Present)
            {
                MoveTo(ChromeLifecycle, EngineState.Unavailable, probe.Error ?? "LanguageModel is not present");
                return;
            }
            ApplyChromeAvailability(probe.Availability);
        }
        catch (Exception e)
        {
            ChromeProbed = true;
            ChromeError = e.Message;
            MoveTo(ChromeLifecycle, EngineState.Failed, "probe failed", e.Message);
            _diagnostics.Error("chrome", $"probe failed: {e.Message}", EngineId.Chrome);
        }
        finally { Raise(); }
    }

    private void ApplyChromeAvailability(string? availability)
    {
        var value = availability?.Trim().ToLowerInvariant();
        switch (value)
        {
            case "available":
            case "readily-available":
                MoveTo(ChromeLifecycle, EngineState.Ready, $"availability={availability}");
                break;
            case "downloadable":
            case "after-download":
                MoveTo(ChromeLifecycle, EngineState.DownloadRequired, $"availability={availability}");
                break;
            case "downloading":
                MoveTo(ChromeLifecycle, EngineState.Downloading, $"availability={availability}");
                break;
            default:
                MoveTo(ChromeLifecycle, EngineState.Unavailable, $"availability={availability ?? "null"}");
                break;
        }
    }

    /// <summary>Re-read availability without creating a session (cheap, used by the UI).</summary>
    public async Task<string?> RefreshChromeAvailabilityAsync()
    {
        ChromeAvailability = await _chrome.AvailabilityAsync();
        ApplyChromeAvailability(ChromeAvailability);
        Raise();
        return ChromeAvailability;
    }

    private async Task EnsureChromeReadyForRunAsync()
    {
        if (ChromeLifecycle.State is EngineState.Unknown or EngineState.Unavailable or EngineState.Failed)
            await ProbeChromeAsync();
        if (ChromeLifecycle.State == EngineState.Unavailable)
            throw new InvalidOperationException($"Chrome Prompt API is unavailable: {ChromeError ?? ChromeAvailability ?? "LanguageModel not present"}");
        if (ChromeLifecycle.State == EngineState.DownloadRequired)
            MoveTo(ChromeLifecycle, EngineState.Downloading, "first use: creating a session downloads the model");
    }

    /// <summary>Create a transient Chrome session (structured/compare). Caller disposes it.</summary>
    public async ValueTask<ChromeAiSession> CreateChromeSessionAsync(
        string? systemPrompt, double? temperature, int? topK = null, CancellationToken ct = default)
    {
        await EnsureChromeReadyForRunAsync();
        try
        {
            var session = await _chrome.CreateSessionAsync(systemPrompt, temperature, topK, ct);
            ChromeSessionCreateMs = session.CreateMs;
            if (ChromeLifecycle.State == EngineState.Downloading)
                MoveTo(ChromeLifecycle, EngineState.Ready, "model download completed; session ready");
            else
                MoveTo(ChromeLifecycle, EngineState.Ready, "session created");
            _diagnostics.Info("chrome", $"session created in {session.CreateMs:0} ms", EngineId.Chrome,
                new Dictionary<string, string> { ["temperature"] = temperature?.ToString() ?? "default", ["topK"] = topK?.ToString() ?? "default" });
            Raise();
            return session;
        }
        catch (Exception e)
        {
            MoveTo(ChromeLifecycle, EngineState.Failed, "session creation failed", e.Message);
            _diagnostics.Error("chrome", $"session creation failed: {e.Message}", EngineId.Chrome);
            throw;
        }
    }

    /// <summary>Reuse the chat session while its configuration is unchanged.</summary>
    public async ValueTask<ChromeAiSession> GetOrCreateChatSessionAsync(string systemPrompt, double? temperature, int? topK = null)
    {
        var key = $"{systemPrompt}\u0001{temperature?.ToString(System.Globalization.CultureInfo.InvariantCulture)}\u0001{topK}";
        if (_chatSession is not null && _chatConfigKey == key) return _chatSession;
        await DestroyChatSessionAsync("configuration changed");
        _chatSession = await CreateChromeSessionAsync(systemPrompt, temperature, topK);
        _chatConfigKey = key;
        return _chatSession;
    }

    public bool ChatSessionReady => _chatSession is not null;

    public async ValueTask<ChromeContextInfo?> GetChatContextAsync() =>
        _chatSession is null ? null : await _chatSession.ContextAsync();

    public void AddChatTurn(ChatTurn turn)
    {
        _chatTurns.Add(turn);
        Raise();
    }

    public void NotifyChatUpdated() => Raise();

    public async Task AbortChatAsync()
    {
        var token = _activeChromeToken;
        if (token.Id != 0) _chromeGuard.Cancel(token);
        if (_chatSession is not null)
        {
            try { await _chatSession.AbortAsync(); } catch { /* session may be gone */ }
        }
        if (ChromeLifecycle.State == EngineState.Running)
            MoveTo(ChromeLifecycle, EngineState.Cancelled, "user aborted the chat response");
        _diagnostics.Warn("chrome", "chat response aborted by the user", EngineId.Chrome);
        Raise();
    }

    /// <summary>Cancel the active Chrome run regardless of which page started it.</summary>
    public bool CancelChromeRun(string reason)
    {
        var token = _activeChromeToken;
        if (token.Id == 0 || !_chromeGuard.Cancel(token)) return false;
        MoveTo(ChromeLifecycle, EngineState.Cancelled, reason);
        _diagnostics.Warn("chrome", $"run cancelled: {reason}", EngineId.Chrome);
        Raise();
        return true;
    }

    public async Task ResetChatAsync()
    {
        _chromeGuard.InvalidateAll();
        _activeChromeToken = default;
        await DestroyChatSessionAsync("user reset");
        _chatTurns.Clear();
        if (ChromeLifecycle.State is EngineState.Running or EngineState.Cancelled or EngineState.Failed)
            MoveTo(ChromeLifecycle, EngineState.Ready, "chat reset");
        Raise();
    }

    private async Task DestroyChatSessionAsync(string reason)
    {
        if (_chatSession is null) return;
        try { await _chatSession.DestroyAsync(); } catch { /* already gone */ }
        _chatSession = null;
        _chatConfigKey = null;
        _diagnostics.Info("chrome", $"chat session destroyed ({reason})", EngineId.Chrome);
    }

    public RunToken BeginChromeRun(string purpose)
    {
        if (ChromeLifecycle.State is EngineState.Failed or EngineState.Cancelled)
            MoveTo(ChromeLifecycle, EngineState.Ready, "retry after previous failure/cancellation");
        if (ChromeLifecycle.State == EngineState.DownloadRequired)
            MoveTo(ChromeLifecycle, EngineState.Downloading, "first use");
        if (ChromeLifecycle.State != EngineState.Running)
            MoveTo(ChromeLifecycle, EngineState.Running, purpose);
        var token = _chromeGuard.Begin();
        _activeChromeToken = token;
        _diagnostics.Info("chrome", $"run started: {purpose}", EngineId.Chrome);
        Raise();
        return token;
    }

    public bool IsChromeTokenCurrent(RunToken token) => _chromeGuard.IsCurrent(token);

    /// <summary>Complete a Chrome run. Outcome: success | failed | cancelled.</summary>
    public bool CompleteChromeRun(RunToken token, string outcome)
    {
        if (!_chromeGuard.Complete(token)) return false;
        if (_activeChromeToken == token) _activeChromeToken = default;
        var target = outcome switch
        {
            "failed" => EngineState.Failed,
            "cancelled" => EngineState.Cancelled,
            _ => EngineState.Ready,
        };
        MoveTo(ChromeLifecycle, target, $"run {outcome}");
        _diagnostics.Add(target == EngineState.Failed ? DiagnosticLevel.Error : DiagnosticLevel.Info,
            "chrome", $"run finished: {outcome}", EngineId.Chrome);
        Raise();
        return true;
    }

    // ---------------- Needle ----------------

    /// <summary>
    /// Initialize the pinned WASM engine. Progress is reported only while artifacts are
    /// downloaded; cached artifacts are re-verified and complete instantly.
    /// </summary>
    public async Task<bool> InitializeNeedleAsync()
    {
        if (_needleInitialized)
        {
            MoveTo(NeedleLifecycle, EngineState.Ready, "already initialized");
            return true;
        }
        NeedleError = null;
        NeedleProgressPhase = null;
        MoveTo(NeedleLifecycle, EngineState.Downloading, "fetching and verifying pinned artifacts");
        _diagnostics.Info("needle", "initializing engine (fetch + SHA-256 verify before load)", EngineId.Needle);
        var progress = new Progress<NeedleDownloadProgress>(p =>
        {
            NeedleProgressPhase = p.Phase;
            NeedleProgressLoaded = p.Loaded;
            NeedleProgressTotal = p.Total;
            Raise();
        });
        try
        {
            var watch = Stopwatch.StartNew();
            await _needle.EnsureReadyAsync(progress);
            watch.Stop();
            _needleInitialized = true;
            NeedleInitMs = watch.Elapsed.TotalMilliseconds;
            NeedleBootMs = _needle.LastBootMs;
            NeedleLoadMs = _needle.LastLoadMs;
            NeedleCached = _needle.LastCached;
            NeedleProvenance = _needle.ProvenanceJson;
            NeedleProgressPhase = null;
            MoveTo(NeedleLifecycle, EngineState.Ready, "artifacts verified; engine loaded");
            _diagnostics.Info("needle", $"engine ready in {NeedleInitMs:0} ms", EngineId.Needle,
                new Dictionary<string, string>
                {
                    ["bootMs"] = NeedleBootMs?.ToString("0") ?? "n/a",
                    ["loadMs"] = NeedleLoadMs?.ToString("0") ?? "n/a",
                    ["cached"] = NeedleCached?.ToString() ?? "n/a",
                });
            return true;
        }
        catch (Exception e)
        {
            NeedleError = e.Message;
            NeedleProgressPhase = null;
            MoveTo(NeedleLifecycle, EngineState.Failed, "initialization failed", e.Message);
            _diagnostics.Error("needle", $"initialization failed: {e.Message}", EngineId.Needle);
            return false;
        }
        finally { Raise(); }
    }

    public async Task ResetNeedleEngineAsync()
    {
        try
        {
            await _needle.ResetEngineAsync();
            _diagnostics.Info("needle", "engine state reset (cactus_reset)", EngineId.Needle);
        }
        catch (Exception e)
        {
            _diagnostics.Warn("needle", $"engine reset failed: {e.Message}", EngineId.Needle);
            throw;
        }
        finally { Raise(); }
    }

    public RunToken BeginNeedleRun(string purpose)
    {
        if (NeedleLifecycle.State is EngineState.Failed or EngineState.Cancelled)
            MoveTo(NeedleLifecycle, EngineState.Ready, "retry after previous failure");
        if (NeedleLifecycle.State != EngineState.Running)
            MoveTo(NeedleLifecycle, EngineState.Running, purpose);
        var token = _needleGuard.Begin();
        _activeNeedleToken = token;
        _diagnostics.Info("needle", $"run started: {purpose}", EngineId.Needle);
        Raise();
        return token;
    }

    public bool IsNeedleTokenCurrent(RunToken token) => _needleGuard.IsCurrent(token);

    public bool CompleteNeedleRun(RunToken token, string outcome)
    {
        if (!_needleGuard.Complete(token)) return false;
        if (_activeNeedleToken == token) _activeNeedleToken = default;
        var target = outcome == "failed" ? EngineState.Failed : EngineState.Ready;
        MoveTo(NeedleLifecycle, target, $"run {outcome}");
        _diagnostics.Add(target == EngineState.Failed ? DiagnosticLevel.Error : DiagnosticLevel.Info,
            "needle", $"run finished: {outcome}", EngineId.Needle);
        Raise();
        return true;
    }

    // ---------------- shared ----------------

    public Task<BrowserEnvInfo> GetEnvironmentAsync() => _environment.GetAsync().AsTask();

    private static void MoveTo(EngineLifecycle lifecycle, EngineState target, string reason, string? error = null)
    {
        if (lifecycle.State == target) return;
        if (lifecycle.TryTransition(target, reason, error)) return;
        // Most legal paths are direct; if not, re-evaluate through Unknown (allowed from
        // every non-terminal state) instead of guessing a multi-hop path.
        if (lifecycle.State != EngineState.Unknown) lifecycle.TryTransition(EngineState.Unknown, "re-evaluate");
        lifecycle.TryTransition(target, reason, error);
    }

    private static void ResetForRetry(EngineLifecycle lifecycle)
    {
        if (lifecycle.State == EngineState.Disposed) return;
        lifecycle.TryTransition(EngineState.Unknown, "re-probe");
    }

    private void OnLifecycleChanged(LifecycleChange change)
    {
        lock (_lifecycleHistory)
        {
            _lifecycleHistory.Add(change);
            while (_lifecycleHistory.Count > 200) _lifecycleHistory.RemoveAt(0);
        }
        _diagnostics.Add(change.To == EngineState.Failed ? DiagnosticLevel.Error : DiagnosticLevel.Info,
            "lifecycle", $"{change.From} -> {change.To}: {change.Reason}", change.Engine,
            change.Error is null ? null : new Dictionary<string, string> { ["error"] = change.Error });
        Raise();
    }

    private void Raise() => Changed?.Invoke();

    public async ValueTask DisposeAsync()
    {
        await DestroyChatSessionAsync("application disposed");
        _chromeGuard.InvalidateAll();
        _needleGuard.InvalidateAll();
    }
}
