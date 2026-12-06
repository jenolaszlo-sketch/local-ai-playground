using Microsoft.JSInterop;

namespace LocalAIPlayground.Services;

/// <summary>Browser facts used by diagnostics and experiment exports. No personal data.</summary>
public sealed record BrowserEnvInfo(
    string? UserAgent,
    string? Platform,
    string? Language,
    string? Theme,
    int? ViewportWidth,
    int? ViewportHeight,
    double? DevicePixelRatio,
    int? HardwareConcurrency,
    bool? Online,
    string? PageUrl);

/// <summary>
/// Thin wrapper over <c>wwwroot/js/lai-env.js</c>: environment snapshot, theme and local
/// file download. The application never uploads anything; downloads are user-initiated.
/// </summary>
public sealed class BrowserEnvironment
{
    private readonly IJSRuntime _js;
    public BrowserEnvironment(IJSRuntime js) => _js = js;

    public async ValueTask<BrowserEnvInfo> GetAsync()
    {
        try { return await _js.InvokeAsync<BrowserEnvInfo>("lai.env"); }
        catch (JSException) { return new BrowserEnvInfo(null, null, null, null, null, null, null, null, null, null); }
    }

    public async ValueTask<string> GetThemeAsync()
    {
        try { return await _js.InvokeAsync<string>("lai.theme.get"); }
        catch (JSException) { return "dark"; }
    }

    public async ValueTask<string> SetThemeAsync(string theme)
    {
        try { return await _js.InvokeAsync<string>("lai.theme.set", theme); }
        catch (JSException) { return theme; }
    }

    public async ValueTask<string> ToggleThemeAsync()
    {
        var current = await GetThemeAsync();
        return await SetThemeAsync(current == "light" ? "dark" : "light");
    }

    public async ValueTask DownloadJsonAsync(string filename, string json) =>
        await _js.InvokeVoidAsync("lai.download", filename, json, "application/json;charset=utf-8");

    public async ValueTask DownloadTextAsync(string filename, string text, string mime = "text/plain;charset=utf-8") =>
        await _js.InvokeVoidAsync("lai.download", filename, text, mime);

    public async ValueTask<bool> CopyAsync(string text)
    {
        try { return await _js.InvokeAsync<bool>("lai.copy", text); }
        catch (JSException) { return false; }
    }
}