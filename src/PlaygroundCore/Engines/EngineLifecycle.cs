namespace LocalAIPlayground.Core.Engines;

/// <summary>The two independent local engines. They are never chained by the application.</summary>
public enum EngineId
{
    /// <summary>Chrome built-in Prompt API (Gemini Nano).</summary>
    Chrome,

    /// <summary>Cactus Needle 3 running in WebAssembly.</summary>
    Needle,
}

/// <summary>
/// Observable lifecycle state of one engine. The UI renders exactly these states; the
/// application never infers a state it has not observed (e.g. it does not claim a model
/// is cached before <c>availability()</c> says so).
/// </summary>
public enum EngineState
{
    /// <summary>A probe has not completed yet. Initial state of every engine.</summary>
    Unknown,

    /// <summary>Probe completed: the engine cannot run in this browser/environment.</summary>
    Unavailable,

    /// <summary>Supported, but a model or WASM artifact must be downloaded before first use.</summary>
    DownloadRequired,

    /// <summary>A download is in progress. Progress is only reported where the platform exposes it.</summary>
    Downloading,

    /// <summary>Initialised and idle; ready to accept a run.</summary>
    Ready,

    /// <summary>An inference is currently executing.</summary>
    Running,

    /// <summary>The last operation failed. The previous error is retained for display.</summary>
    Failed,

    /// <summary>The last operation was cancelled by the user.</summary>
    Cancelled,

    /// <summary>Resources were released. Terminal until re-probed/reinitialised.</summary>
    Disposed,
}

/// <summary>Immutable description of one lifecycle transition.</summary>
public sealed record LifecycleChange(
    EngineId Engine,
    EngineState From,
    EngineState To,
    string Reason,
    DateTimeOffset AtUtc,
    string? Error = null);

/// <summary>
/// Thread-safe lifecycle state machine for one engine. Transitions are explicit and
/// validated: an invalid transition throws instead of silently corrupting the UI state.
/// Repeating the current state is a no-op (repeated initialisation must not reset state).
/// </summary>
public sealed class EngineLifecycle
{
    private static readonly IReadOnlyDictionary<EngineState, EngineState[]> Allowed =
        new Dictionary<EngineState, EngineState[]>
        {
            [EngineState.Unknown] = [EngineState.Unavailable, EngineState.DownloadRequired, EngineState.Ready, EngineState.Disposed],
            [EngineState.Unavailable] = [EngineState.Unknown, EngineState.Disposed],
            [EngineState.DownloadRequired] = [EngineState.Downloading, EngineState.Disposed],
            [EngineState.Downloading] = [EngineState.Ready, EngineState.Failed, EngineState.Cancelled, EngineState.Disposed],
            [EngineState.Ready] = [EngineState.Running, EngineState.Failed, EngineState.Disposed],
            [EngineState.Running] = [EngineState.Ready, EngineState.Failed, EngineState.Cancelled, EngineState.Disposed],
            [EngineState.Failed] = [EngineState.Unknown, EngineState.DownloadRequired, EngineState.Downloading, EngineState.Disposed],
            [EngineState.Cancelled] = [EngineState.Ready, EngineState.Unknown, EngineState.Disposed],
            [EngineState.Disposed] = [],
        };

    private readonly object _gate = new();
    private EngineState _state = EngineState.Unknown;
    private string? _lastError;

    public EngineLifecycle(EngineId engine) => Engine = engine;

    public EngineId Engine { get; }

    public EngineState State
    {
        get { lock (_gate) return _state; }
    }

    public string? LastError
    {
        get { lock (_gate) return _lastError; }
    }

    /// <summary>Raised after every real transition (never for a same-state no-op).</summary>
    public event Action<LifecycleChange>? Changed;

    public static bool IsAllowed(EngineState from, EngineState to) =>
        from == to || (Allowed.TryGetValue(from, out var targets) && targets.Contains(to));

    public bool CanTransitionTo(EngineState to) => IsAllowed(State, to);

    /// <summary>
    /// Attempt a transition. Returns false when the transition is invalid; a same-state
    /// request is a successful no-op that raises no event.
    /// </summary>
    public bool TryTransition(EngineState to, string reason, string? error = null)
    {
        LifecycleChange? change;
        lock (_gate)
        {
            if (_state == to) return false;
            if (!IsAllowed(_state, to)) return false;
            change = new LifecycleChange(Engine, _state, to, reason, DateTimeOffset.UtcNow, error);
            _state = to;
            if (to == EngineState.Failed) _lastError = error ?? reason;
            else if (to is EngineState.Ready or EngineState.Running) _lastError = null;
        }
        Changed?.Invoke(change);
        return true;
    }

    /// <summary>Transition or throw. Use for programming errors, not user-visible failures.</summary>
    public void Transition(EngineState to, string reason, string? error = null)
    {
        if (State == to) return; // idempotent by design
        if (!TryTransition(to, reason, error))
            throw new InvalidOperationException(
                $"Illegal {Engine} lifecycle transition {State} -> {to} ({reason}).");
    }

    // Convenience helpers — each is a validated transition, never an unguarded assignment.

    public bool MarkUnavailable(string reason) => TryTransition(EngineState.Unavailable, reason);
    public bool MarkDownloadRequired(string reason) => TryTransition(EngineState.DownloadRequired, reason);
    public bool MarkDownloading(string reason) => TryTransition(EngineState.Downloading, reason);
    public bool MarkReady(string reason) => TryTransition(EngineState.Ready, reason);
    public bool MarkRunning(string reason) => TryTransition(EngineState.Running, reason);
    public bool MarkFailed(string reason, string? error = null) => TryTransition(EngineState.Failed, reason, error);
    public bool MarkCancelled(string reason) => TryTransition(EngineState.Cancelled, reason);
    public bool MarkDisposed(string reason) => TryTransition(EngineState.Disposed, reason);

    /// <summary>Return to the un-probed state after a failed probe so it can be retried.</summary>
    public bool ResetForRetry(string reason) => TryTransition(EngineState.Unknown, reason);
}
