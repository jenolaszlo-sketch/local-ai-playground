using Microsoft.JSInterop;

namespace LocalAIPlayground.Adapters.Browser;

/// <summary>DTOs mirroring the window.laiNeedle JS interop surface (wwwroot/js/lai-needle.js).</summary>
public sealed record NeedleInitResult(bool Ok, double BootMs, double LoadMs, string? ProvenanceJson, string? Error);
public sealed record NeedleSessionResult(bool Ok, int Handle, double Ms, string? Error);

/// <summary>
/// One cactus_complete call. REFINE-01 (R-06/R-06b): Rc is the number of tokens actually
/// generated (Rc &lt; 0 = engine error, message in Raw/Error); Rc == MaxNewTokens means the
/// output hit the token budget; <see cref="Truncated"/> is true when the envelope reports
/// error_code "truncated" (prompt- or output-side) or the budget was hit exactly.
/// OutCapacity too small fails closed with rc=-1 and a clear message.
/// </summary>
public sealed record NeedleCompleteResult(bool Ok, int Rc, string? Raw, double Ms, string? Error, bool Truncated, int MaxNewTokens);
public sealed record NeedleSimpleResult(bool Ok, string? Error);

/// <summary>
/// Low-level JS-interop client for the pinned Cactus 4.1.4 WASM engine running in a
/// Web Worker (same six ABI exports as the native CactusNeedleSharp binding).
/// Artifact SHA-256 verification against <see cref="NeedlePins"/> happens in JS
/// before the model bytes are handed to cactus_load.
/// </summary>
public sealed class NeedleWasmClient
{
    private readonly IJSRuntime _js;
    private bool _initialized;
    public string? ProvenanceJson { get; private set; }

    public NeedleWasmClient(IJSRuntime js) => _js = js;

    public async ValueTask EnsureInitializedAsync(bool allowRemote = true, CancellationToken ct = default)
    {
        if (_initialized) return;
        var result = await _js.InvokeAsync<NeedleInitResult>("laiNeedle.initialize",
            new { allowRemote, engineVersion = NeedlePins.EngineVersion }, ct);
        if (!result.Ok) throw new InvalidOperationException($"Needle WASM initialization failed: {result.Error}");
        ProvenanceJson = result.ProvenanceJson;
        _initialized = true;
    }

    public async ValueTask<int> CreateSessionAsync(string? systemFacts, string toolsJson, CancellationToken ct = default)
    {
        var result = await _js.InvokeAsync<NeedleSessionResult>("laiNeedle.createSession", systemFacts, toolsJson, ct);
        if (!result.Ok) throw new InvalidOperationException($"cactus_init failed: {result.Error}");
        return result.Handle;
    }

    public async ValueTask<NeedleCompleteResult> CompleteAsync(int handle, string input, int maxNewTokens, int outCapacity = 65536, CancellationToken ct = default) =>
        await _js.InvokeAsync<NeedleCompleteResult>("laiNeedle.complete", handle, input, maxNewTokens, outCapacity, ct);

    public async ValueTask ResetAsync(int handle, CancellationToken ct = default) =>
        await _js.InvokeAsync<NeedleSimpleResult>("laiNeedle.reset", handle, ct);

    /// <summary>Engine-global cactus_reset (recovery path); clears all session handles.</summary>
    public async ValueTask ResetEngineAsync(CancellationToken ct = default) =>
        await _js.InvokeAsync<NeedleSimpleResult>("laiNeedle.resetEngine", ct);

    public async ValueTask DestroyAsync(int handle, CancellationToken ct = default)
    {
        try { await _js.InvokeVoidAsync("laiNeedle.destroySession", handle, ct); }
        catch (JSDisconnectedException) { }
    }
}
