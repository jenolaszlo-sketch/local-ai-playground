using LocalAIPlayground.Adapters.Browser;

namespace LocalAIPlayground.Services;

/// <summary>
/// Holds independent availability/initialization state for the two engines.
/// Neither engine is required for the other: Chrome AI status comes from the
/// Prompt API probe, Needle status from the WASM transport initialization.
/// </summary>
public sealed class PlaygroundEngines
{
    private readonly ChromeAiClient _chrome;
    private readonly BrowserNeedleClient _needle;

    public PlaygroundEngines(ChromeAiClient chrome, BrowserNeedleClient needle)
    { _chrome = chrome; _needle = needle; }

    public ChromeProbe? ChromeProbe { get; private set; }
    public string? ChromeError { get; private set; }
    public bool ChromeProbed { get; private set; }

    public string? NeedleStatus { get; private set; } = "not initialized";
    public string? NeedleProvenance { get; private set; }
    public string? NeedleError { get; private set; }
    public bool NeedleReady { get; private set; }

    public async Task ProbeChromeAsync()
    {
        try
        {
            ChromeProbe = await _chrome.ProbeAsync();
            ChromeProbed = true;
        }
        catch (Exception error)
        {
            ChromeError = error.Message;
            ChromeProbed = true;
        }
    }

    public async Task InitializeNeedleAsync()
    {
        NeedleStatus = "initializing (downloading/verifying engine + model on first use)…";
        try
        {
            await _needle.EnsureReadyAsync();
            NeedleProvenance = _needle.ProvenanceJson;
            NeedleStatus = "ready";
            NeedleReady = true;
        }
        catch (Exception error)
        {
            NeedleError = error.Message;
            NeedleStatus = "failed";
        }
    }
}
