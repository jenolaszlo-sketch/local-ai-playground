using System.Text.Json;
using Microsoft.JSInterop;

namespace LocalAIPlayground.Adapters.Browser;

/// <summary>DTOs mirroring the window.laiChrome JS interop surface (wwwroot/js/lai-chrome.js).</summary>
public sealed record ChromeProbe(bool Present, string? Availability, string[]? StaticMembers, string[]? PrototypeMembers, string? Error);
public sealed record ChromeCreateResult(bool Ok, int Handle, double CreateMs, string? Error);
public sealed record ChromePromptResult(bool Ok, string? Text, double Ms, int Chunks, string? Error);
public sealed record ChromeContextInfo(double? ContextUsage, double? ContextWindow);
public sealed record ChromeCloneResult(bool Ok, int Handle, string? Error);

/// <summary>
/// Result of a schema-constrained prompt. REFINE-01 (R-02) established that on Chrome 158
/// the enforced option is <c>responseConstraint</c> (per-call, prompt()/promptStreaming());
/// <c>responseJSONSchema</c> is silently ignored and create()-time schema options are not
/// enforced, so this client always sends the per-call <c>responseConstraint</c>.
/// </summary>
public sealed record ChromeStructuredResult(
    bool Ok, string? Text, double Ms, string? ParsedJson,
    bool? SchemaValid, string? ValidationMessage, string? Error);

/// <summary>
/// Minimal JS-interop client for Chrome's built-in Prompt API. Browser-specific
/// details stay here; application code only sees this managed surface.
/// Session handles are integers owned by the JS side; disposal goes through
/// <see cref="ChromeAiSession.DestroyAsync"/> so no JS object leaks.
/// </summary>
public sealed class ChromeAiClient
{
    private readonly IJSRuntime _js;
    public ChromeAiClient(IJSRuntime js) => _js = js;

    public async ValueTask<ChromeProbe> ProbeAsync() =>
        await _js.InvokeAsync<ChromeProbe>("laiChrome.probe");

    /// <summary>availability() with the same options that will be used for prompting (per Chrome docs).</summary>
    public async ValueTask<string> AvailabilityAsync(object? options = null, CancellationToken cancellationToken = default)
    {
        try
        {
            return await _js.InvokeAsync<string>("laiChrome.availability", options, cancellationToken);
        }
        catch (JSException e)
        {
            return $"{e.Message}";
        }
    }

    public async ValueTask<ChromeAiSession> CreateSessionAsync(
        string? systemPrompt = null, double? temperature = null, int? topK = null,
        CancellationToken cancellationToken = default)
    {
        var result = await _js.InvokeAsync<ChromeCreateResult>("laiChrome.create",
            new { systemPrompt, temperature, topK }, cancellationToken);
        if (!result.Ok) throw new InvalidOperationException($"LanguageModel.create failed: {result.Error}");
        return new ChromeAiSession(_js, result.Handle, result.CreateMs);
    }

    internal static ValueTask<ChromePromptResult> PromptRawAsync(IJSRuntime js, int handle, string input, object? options, CancellationToken ct) =>
        js.InvokeAsync<ChromePromptResult>("laiChrome.prompt", handle, input, options, ct);
}

public sealed class ChromeAiSession : IAsyncDisposable
{
    private readonly IJSRuntime _js;
    public int Handle { get; }
    public double CreateMs { get; }
    internal ChromeAiSession(IJSRuntime js, int handle, double createMs)
    { _js = js; Handle = handle; CreateMs = createMs; }

    public ValueTask<ChromePromptResult> PromptAsync(string input, CancellationToken ct = default) =>
        ChromeAiClient.PromptRawAsync(_js, Handle, input, null, ct);

    public ValueTask<ChromePromptResult> PromptAsync(string input, object options, CancellationToken ct = default) =>
        ChromeAiClient.PromptRawAsync(_js, Handle, input, options, ct);

    /// <summary>
    /// Schema-constrained prompt using the option Chrome 158 actually enforces
    /// (<c>responseConstraint</c>; see R-02/R-03). Parses and locally validates the
    /// response against <paramref name="schema"/> (deterministic, fail-closed).
    /// </summary>
    public async ValueTask<ChromeStructuredResult> PromptStructuredAsync(string input, JsonElement schema, CancellationToken ct = default)
    {
        var r = await ChromeAiClient.PromptRawAsync(_js, Handle, input, new { responseConstraint = schema }, ct);
        if (!r.Ok || r.Text is null)
            return new ChromeStructuredResult(r.Ok, r.Text, r.Ms, null, null, null, r.Error);
        string? parsed = null;
        bool? valid = null;
        string? message = null;
        try
        {
            using var doc = JsonDocument.Parse(r.Text);
            parsed = JsonSerializer.Serialize(doc.RootElement, new JsonSerializerOptions { WriteIndented = true });
            var check = SchemaValidator.Check(doc.RootElement, schema);
            valid = check.Valid;
            message = check.Message;
        }
        catch (JsonException e)
        {
            valid = false;
            message = $"response is not JSON: {e.Message}";
        }
        return new ChromeStructuredResult(true, r.Text, r.Ms, parsed, valid, message, null);
    }

    /// <summary>measureContextUsage, optionally with a responseConstraint (counts toward context unless omitted).</summary>
    public async ValueTask<double?> MeasureContextUsageAsync(string input, object? options = null, CancellationToken ct = default)
    {
        try
        {
            return await _js.InvokeAsync<double?>("laiChrome.measureContextUsage", Handle, input, options, ct);
        }
        catch (JSException)
        {
            return null;
        }
    }

    public async ValueTask<ChromePromptResult> PromptStreamingAsync(string input, Action<string> onChunk, CancellationToken ct = default)
    {
        var callback = DotNetObjectReference.Create(new StreamCallback(onChunk));
        try
        {
            return await _js.InvokeAsync<ChromePromptResult>("laiChrome.promptStream", Handle, input, null, callback, ct);
        }
        finally { callback.Dispose(); }
    }

    public async ValueTask<ChromeContextInfo> ContextAsync(CancellationToken ct = default) =>
        await _js.InvokeAsync<ChromeContextInfo>("laiChrome.context", Handle, ct);

    public async ValueTask<ChromeCloneResult> CloneAsync(CancellationToken ct = default) =>
        await _js.InvokeAsync<ChromeCloneResult>("laiChrome.clone", Handle, ct);

    public async ValueTask DestroyAsync()
    {
        try { await _js.InvokeVoidAsync("laiChrome.destroy", Handle); }
        catch (JSDisconnectedException) { /* runtime already gone */ }
    }

    /// <summary>
    /// Abort the in-flight prompt of this session (FEAS-01 E-01: the Prompt API honours
    /// AbortSignal and rejects with AbortError). The session remains usable afterwards.
    /// </summary>
    public async ValueTask AbortAsync()
    {
        try { await _js.InvokeVoidAsync("laiChrome.abort", Handle); }
        catch (JSDisconnectedException) { /* runtime already gone */ }
    }

    public async ValueTask DisposeAsync() => await DestroyAsync();

    private sealed class StreamCallback
    {
        private readonly Action<string> _onChunk;
        public StreamCallback(Action<string> onChunk) => _onChunk = onChunk;
        [JSInvokable] public void OnChunk(string chunk) => _onChunk(chunk);
    }
}
