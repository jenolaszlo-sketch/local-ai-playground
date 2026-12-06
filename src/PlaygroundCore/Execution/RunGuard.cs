namespace LocalAIPlayground.Core.Execution;

/// <summary>
/// Monotonic token identifying one inference run. A token becomes stale as soon as a newer
/// run starts, the run is cancelled, or the guard is disposed. Asynchronous results must be
/// discarded when their token is no longer current — this is the application's protection
/// against a slow response overwriting a newer one (e.g. after Reset).
/// </summary>
public readonly record struct RunToken(long Id, long Generation)
{
    public bool IsNone => Id == 0;
}

/// <summary>Thread-safe stale-response guard. One instance per engine.</summary>
public sealed class RunGuard
{
    private readonly object _gate = new();
    private long _generation;
    private long _active;
    private long _lastRunId;

    public bool IsActive
    {
        get { lock (_gate) return _active != 0; }
    }

    /// <summary>Start a run: invalidates every previously issued token.</summary>
    public RunToken Begin()
    {
        lock (_gate)
        {
            _generation++;
            _active = ++_lastRunId;
            return new RunToken(_active, _generation);
        }
    }

    /// <summary>True when the token belongs to the current run of the current generation.</summary>
    public bool IsCurrent(RunToken token)
    {
        lock (_gate)
            return token.Id != 0 && token.Id == _active && token.Generation == _generation;
    }

    /// <summary>
    /// Invalidate a run (user cancellation or reset). Returns true when the token was the
    /// active run, false when it was already stale.
    /// </summary>
    public bool Cancel(RunToken token)
    {
        lock (_gate)
        {
            if (token.Id == 0 || token.Id != _active || token.Generation != _generation) return false;
            _active = 0;
            return true;
        }
    }

    /// <summary>
    /// Complete a run normally. Returns true when the token was the active run; the run is
    /// then no longer active, but the generation is unchanged (no newer run was started).
    /// </summary>
    public bool Complete(RunToken token)
    {
        lock (_gate)
        {
            if (token.Id == 0 || token.Id != _active || token.Generation != _generation) return false;
            _active = 0;
            return true;
        }
    }

    /// <summary>Invalidate all outstanding tokens, e.g. on dispose.</summary>
    public void InvalidateAll()
    {
        lock (_gate)
        {
            _active = 0;
            _generation++;
        }
    }
}
