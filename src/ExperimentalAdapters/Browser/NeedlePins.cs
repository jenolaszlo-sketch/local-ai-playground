namespace LocalAIPlayground.Adapters.Browser;

/// <summary>
/// Artifact pins, identical to CactusNeedleSharp 0.3.0 (canonical commit a6be373):
/// engine Cactus 4.1.4 at Cactus-Compute/cactus@f4ab2741…, model needle3.cact at
/// Cactus-Compute/needle3@d6c7d6a2…. The browser transport verifies these digests
/// in JavaScript before loading; the WASM artifacts come from the same upstream
/// release manifest (releases/4.1.4/wasm/{cactus.js,cactus.wasm,cactus.h}).
/// Upstream license: Apache-2.0.
/// </summary>
public static class NeedlePins
{
    public const string EngineVersion = "4.1.4";
    public const string EngineRepository = "Cactus-Compute/cactus";
    public const string EngineRevision = "f4ab2741203a282c6e7b89983de2b5e5b2e805a8";
    public const string ModelRepository = "Cactus-Compute/needle3";
    public const string ModelRevision = "d6c7d6a2e9655505e0f8e23339356dd1705900eb";

    public const string WasmJsSha256 = "707341e44776ab0eb8dfc8f6a579ed5ac41e2ffc6419a18012f61619a6dfc70c";
    public const long WasmJsSize = 62247;
    public const string WasmSha256 = "fae56a5aae883224e8b196d2bc2fcd6ba1db5347ed2fcfd733f545775c7d3be0";
    public const long WasmSize = 1274011;
    public const string ModelSha256 = "c9d915eca282ed42d1a09b143b592adb4cc6744ffe2d294adf5cfc5548170c38";
    public const long ModelSize = 35335380;

    public static string EngineWasmJsUrl(bool local) => local
        ? "artifacts/wasm/cactus.js"
        : $"https://huggingface.co/{EngineRepository}/resolve/{EngineRevision}/releases/{EngineVersion}/wasm/cactus.js";
    public static string EngineWasmUrl(bool local) => local
        ? "artifacts/wasm/cactus.wasm"
        : $"https://huggingface.co/{EngineRepository}/resolve/{EngineRevision}/releases/{EngineVersion}/wasm/cactus.wasm";
    public static string ModelUrl(bool local) => local
        ? "artifacts/model/needle3.cact"
        : $"https://huggingface.co/{ModelRepository}/resolve/{ModelRevision}/needle3.cact";
}
