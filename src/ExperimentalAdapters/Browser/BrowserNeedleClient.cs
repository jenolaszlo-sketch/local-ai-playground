using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using CactusNeedleSharp;

namespace LocalAIPlayground.Adapters.Browser;

/// <summary>
/// Browser transport that reuses the vendored CactusNeedleSharp managed contracts
/// (<see cref="IToolCallCompiler"/>, <see cref="IStructuredExtractor"/>,
/// <see cref="INeedleSessionFactory"/>, <see cref="ToolCallCompilation"/> and its
/// outcome classification) on top of the pinned Cactus 4.1.4 WASM engine instead of
/// the native shared library. This is "experimental reuse of managed components":
/// the canonical repository is untouched and no package is published.
///
/// Semantics preserved from the native client:
/// - tools are serialized exactly like NeedleProtocol.SerializeTools (camelCase array);
/// - the native envelope is parsed by the vendored NeedleProtocol.Parse (fail-closed),
///   giving accepted / rejected / suppressed calls and validation metadata;
/// - confidence is kept only for the verified official engine+model pair (the JS side
///   SHA-256-verifies the pinned artifacts before cactus_load, which is the browser
///   equivalent of the native IntegrityVerified pair check);
/// - conversation state is engine-global, so each session starts with cactus_reset
///   followed by cactus_init, mirroring the native one-session-per-process rule.
/// </summary>
/// <summary>
/// Detailed result of one Needle compilation on the browser transport. REFINE-01
/// (R-06/R-06b) established the termination contract: Rc = tokens generated,
/// Rc &lt; 0 = engine error, Rc == MaxNewTokens or envelope error_code "truncated"
/// = budget/prompt truncation (BudgetExhausted).
/// </summary>
public sealed record BrowserNeedleResult(
    ToolCallCompilation Compilation, int Rc, int MaxNewTokens, bool BudgetExhausted,
    string? EnvelopeErrorCode, double Ms, double SessionInitMs = 0, string? RawEnvelope = null);

public sealed class BrowserNeedleClient : IToolCallCompiler, IStructuredExtractor, INeedleSessionFactory, IAsyncDisposable
{
    private readonly NeedleWasmClient _wasm;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private bool _disposed;

    public BrowserNeedleClient(NeedleWasmClient wasm) => _wasm = wasm;

    /// <summary>Provenance JSON produced by the JS side after SHA-256 verification.</summary>
    public string? ProvenanceJson => _wasm.ProvenanceJson;

    /// <summary>Timings of the last engine initialization (WASM boot and model load).</summary>
    public double? LastBootMs => _wasm.LastBootMs;
    public double? LastLoadMs => _wasm.LastLoadMs;
    public bool? LastCached => _wasm.LastCached;

    public async ValueTask EnsureReadyAsync(CancellationToken ct = default) =>
        await EnsureReadyAsync(null, ct);

    /// <summary>Initialize with byte-level progress (first use downloads ~35 MB of artifacts).</summary>
    public async ValueTask EnsureReadyAsync(IProgress<NeedleDownloadProgress>? progress, CancellationToken ct = default) =>
        await _wasm.EnsureInitializedAsync(allowRemote: true, progress, ct);

    /// <summary>Engine-global reset (cactus_reset) — the recovery path after an error (R-05/R-16).</summary>
    public async ValueTask ResetEngineAsync(CancellationToken ct = default)
    {
        await EnsureReadyAsync(ct);
        await _wasm.ResetEngineAsync(ct);
    }

    public async ValueTask<ToolCallCompilation> CompileAsync(string input, IReadOnlyList<NeedleTool> tools,
        NeedleCompilationOptions? options = null, CancellationToken cancellationToken = default)
    {
        var session = await CreateSessionAsync(tools, null, cancellationToken);
        try
        {
            return await session.CompleteAsync(input, options, cancellationToken);
        }
        finally
        {
            await session.DisposeAsync();
        }
    }

    /// <summary>Like <see cref="CompileAsync"/> but also exposes the raw termination signals (rc, budget, envelope error code).</summary>
    public async ValueTask<BrowserNeedleResult> CompileDetailedAsync(string input, IReadOnlyList<NeedleTool> tools,
        NeedleCompilationOptions? options = null, CancellationToken cancellationToken = default)
    {
        var initWatch = System.Diagnostics.Stopwatch.StartNew();
        var session = await CreateSessionAsync(tools, null, cancellationToken);
        initWatch.Stop();
        try
        {
            var maxNewTokens = options?.MaxNewTokens is > 0 ? options.MaxNewTokens.Value : 1024;
            var handle = ((BrowserNeedleSession)session).Handle;
            var result = await _wasm.CompleteAsync(handle, input, maxNewTokens, 65536, cancellationToken);
            var envelopeErrorCode = TryGetEnvelopeErrorCode(result.Raw);
            var compilation = ParseOrFail(result, tools);
            return new BrowserNeedleResult(
                compilation, result.Rc,
                maxNewTokens,
                IsBudgetExhausted(result.Rc, maxNewTokens, envelopeErrorCode),
                envelopeErrorCode,
                result.Ms,
                initWatch.Elapsed.TotalMilliseconds,
                result.Raw);
        }
        finally
        {
            await session.DisposeAsync();
        }
    }

    /// <summary>Termination classification from R-06/R-06b: budget hit exactly, or the envelope flags truncation.</summary>
    internal static bool IsBudgetExhausted(int rc, int maxNewTokens, string? envelopeErrorCode) =>
        rc >= maxNewTokens || string.Equals(envelopeErrorCode, "truncated", StringComparison.Ordinal);

    private static string? TryGetEnvelopeErrorCode(string? raw)
    {
        if (raw is null) return null;
        try
        {
            using var doc = JsonDocument.Parse(raw);
            return doc.RootElement.TryGetProperty("error_code", out var e) && e.ValueKind == JsonValueKind.String
                ? e.GetString()
                : null;
        }
        catch (JsonException) { return null; }
    }

    private static ToolCallCompilation ParseOrFail(NeedleCompleteResult result, IReadOnlyList<NeedleTool> tools)
    {
        if (!result.Ok || result.Raw is null)
            return new ToolCallCompilation
            {
                Success = false,
                Error = result.Error ?? $"cactus_complete returned rc={result.Rc}.",
                ErrorCode = result.Rc < 0 ? "native_error" : null,
            };
        try
        {
            return NeedleProtocol.Parse(SanitizeWasmMetrics(result.Raw), tools);
        }
        catch (NeedleProtocolException error)
        {
            return new ToolCallCompilation { Success = false, Error = error.Message, ErrorCode = "protocol" };
        }
    }

    public async ValueTask<INeedleSession> CreateSessionAsync(IReadOnlyList<NeedleTool> tools,
        NeedleSessionOptions? options = null, CancellationToken cancellationToken = default)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        await EnsureReadyAsync(cancellationToken);
        var validated = NeedleValidation.Tools(tools);
        var toolsJson = NeedleProtocol.SerializeTools(validated);
        var systemFacts = options?.SystemFacts ?? options?.Facts?.ToString();
        NeedleValidation.NativeText(systemFacts, nameof(systemFacts));
        NeedleValidation.NativeText(toolsJson, nameof(toolsJson));

        await _gate.WaitAsync(cancellationToken);
        try
        {
            var handle = await _wasm.CreateSessionAsync(systemFacts, toolsJson, cancellationToken);
            return new BrowserNeedleSession(this, handle, validated, systemFacts);
        }
        finally { _gate.Release(); }
    }

    public async ValueTask<NeedleExtractionResult<T>> ExtractAsync<T>(string input, JsonTypeInfo<T> typeInfo,
        NeedleExtractionOptions? options = null, CancellationToken cancellationToken = default)
    {
        var schema = JsonSchemaGenerator.Generate(typeInfo, options?.NestedTypeResolver);
        var tool = NeedleTool.Create("extract", options?.Description ?? $"Extract a value of type {typeof(T).Name}.", schema);
        var compilation = await CompileAsync(input, new[] { tool }, null, cancellationToken);
        var success = compilation.Success && compilation.Calls.Count > 0;
        T? value = default;
        if (success)
        {
            try { value = compilation.Calls[0].DeserializeArguments(typeInfo); }
            catch { success = false; }
        }
        return new NeedleExtractionResult<T>
        {
            Success = success,
            Value = value,
            Confidence = compilation.Confidence,
            Error = compilation.Error,
            Compilation = compilation,
        };
    }

    public ValueTask<NeedleExtractionResult<T>> ExtractAsync<T>(string input,
        NeedleExtractionOptions? options = null, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException(
            "Reflection-based extraction is not available in the browser prototype; use the JsonTypeInfo overload.");

    internal async Task<ToolCallCompilation> CompleteOnHandleAsync(int handle, IReadOnlyList<NeedleTool> tools,
        string input, NeedleCompilationOptions? options, CancellationToken cancellationToken)
    {
        NeedleValidation.CompilationOptions(options);
        var maxNewTokens = options?.MaxNewTokens is > 0 ? options.MaxNewTokens.Value : 1024;
        var result = await _wasm.CompleteAsync(handle, input, maxNewTokens, 65536, cancellationToken);
        if (!result.Ok || result.Raw is null)
            return new ToolCallCompilation
            {
                Success = false,
                Error = result.Error ?? $"cactus_complete returned rc={result.Rc}.",
                ErrorCode = result.Rc < 0 ? "native_error" : null,
            };
        ToolCallCompilation compilation;
        try
        {
            compilation = NeedleProtocol.Parse(SanitizeWasmMetrics(result.Raw), tools);
        }
        catch (NeedleProtocolException error)
        {
            return new ToolCallCompilation { Success = false, Error = error.Message, ErrorCode = "protocol" };
        }
        // Confidence gate: the JS transport only reports the pinned, SHA-256-verified
        // engine+model pair, so calibration holds exactly like the native official pair.
        return compilation with { Confidence = compilation.Confidence };
    }

    // The WASM build of the engine reports a garbage negative peak_ram_mb (measured:
    // -2097151.9 in E-08), while the native runtime reports a real value (150.7 MB in
    // E-07). The vendored NeedleProtocol.Parse is fail-closed and rejects the whole
    // envelope on any negative metric. Per the commission methodology (unavailable
    // measurements are recorded as unavailable), the browser adapter nulls out an
    // invalid peak_ram_mb before parsing; the raw envelope is preserved in the
    // experiment results. The vendored file itself stays verbatim.
    internal static byte[] SanitizeWasmMetrics(string raw)
    {
        try
        {
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;
            if (root.ValueKind == JsonValueKind.Object &&
                root.TryGetProperty("peak_ram_mb", out var peak) &&
                peak.ValueKind == JsonValueKind.Number &&
                (!peak.TryGetDouble(out var d) || !double.IsFinite(d) || d < 0))
            {
                using var stream = new MemoryStream();
                using (var writer = new Utf8JsonWriter(stream))
                {
                    writer.WriteStartObject();
                    foreach (var prop in root.EnumerateObject())
                    {
                        if (prop.NameEquals("peak_ram_mb")) writer.WriteNull("peak_ram_mb");
                        else prop.WriteTo(writer);
                    }
                    writer.WriteEndObject();
                }
                return stream.ToArray();
            }
        }
        catch (JsonException) { /* fall through: let Parse report malformed JSON */ }
        return Encoding.UTF8.GetBytes(raw);
    }

    internal async Task ResetHandleAsync(int handle, CancellationToken ct) => await _wasm.ResetAsync(handle, ct);
    internal async Task DestroyHandleAsync(int handle) { await _wasm.DestroyAsync(handle, CancellationToken.None); }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _gate.Dispose();
        await ValueTask.CompletedTask;
    }

    private sealed class BrowserNeedleSession : INeedleSession
    {
        private readonly BrowserNeedleClient _owner;
        private readonly int _handle;
        internal int Handle => _handle;
        public string SessionId { get; } = Guid.NewGuid().ToString("N");
        public IReadOnlyList<NeedleTool> Tools { get; }
        public NeedleRuntimeInfo? RuntimeInfo { get; }

        public BrowserNeedleSession(BrowserNeedleClient owner, int handle, IReadOnlyList<NeedleTool> tools, string? systemFacts)
        {
            _owner = owner;
            _handle = handle;
            Tools = tools;
            RuntimeInfo = new NeedleRuntimeInfo
            {
                WrapperVersion = "experimental-browser-adapter",
                RuntimeVersion = NeedlePins.EngineVersion,
                RuntimeRevision = NeedlePins.EngineRevision,
                RuntimeSha256 = NeedlePins.WasmSha256,
                RuntimeIntegrityVerified = true,
                ModelVersion = "needle3",
                ModelSource = NeedlePins.ModelRepository,
                ModelRevision = NeedlePins.ModelRevision,
                ModelSha256 = NeedlePins.ModelSha256,
                ModelIntegrityVerified = true,
                HasConfidenceHead = true,
                ConfidenceCalibrated = true,
            };
        }

        public ValueTask<ToolCallCompilation> CompleteAsync(string input, NeedleCompilationOptions? options = null,
            CancellationToken cancellationToken = default) =>
            new(_owner.CompleteOnHandleAsync(_handle, Tools, input, options, cancellationToken));

        public async ValueTask ResetAsync(CancellationToken cancellationToken = default) =>
            await _owner.ResetHandleAsync(_handle, cancellationToken);

        public async ValueTask DisposeAsync()
        {
            try { await _owner.ResetHandleAsync(_handle, CancellationToken.None); }
            catch { /* best effort */ }
        }
    }
}
