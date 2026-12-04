using Microsoft.JSInterop;

namespace LocalAIPlayground.Adapters.Browser;

/// <summary>DTOs mirroring the window.laiChrome JS interop surface (wwwroot/js/lai-chrome.js).</summary>
public sealed record ChromeProbe(bool Present, string? Availability, string[]? StaticMembers, string[]? PrototypeMembers, string? Error);
public sealed record ChromeCreateResult(bool Ok, int Handle, double CreateMs, string? Error);
public sealed record ChromePromptResult(bool Ok, string? Text, double Ms, int Chunks, string? Error);
public sealed record ChromeContextInfo(double? ContextUsage, double? ContextWindow);
public sealed record ChromeCloneResult(bool Ok, int Handle, string? Error);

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

    public async ValueTask DisposeAsync() => await DestroyAsync();

    private sealed class StreamCallback
    {
        private readonly Action<string> _onChunk;
        public StreamCallback(Action<string> onChunk) => _onChunk = onChunk;
        [JSInvokable] public void OnChunk(string chunk) => _onChunk(chunk);
    }
}
