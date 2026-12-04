// R-09 / R-19 — deterministic contract regression tests for the experimental adapters.
// Zero network, zero inference: mocked JSON envelopes are fixtures for fail-closed
// parsing/sanitization unit tests only. Run: dotnet run --project tests/AdapterContractTests
using System.Text.Json;
using CactusNeedleSharp;
using LocalAIPlayground.Adapters.Browser;

var failures = 0;
void Check(string name, bool condition, string detail = "")
{
    Console.WriteLine($"{(condition ? "PASS" : "FAIL")}  {name}{(condition || detail == "" ? "" : $" — {detail}")}");
    if (!condition) failures++;
}

static JsonElement Schema(string json) { using var d = JsonDocument.Parse(json); return d.RootElement.Clone(); }

var weatherTool = NeedleTool.Create("get_weather", "Weather for ISO alpha-2 countries.",
    Schema("""{ "type": "object", "properties": { "countries": { "type": "array", "items": { "type": "string", "pattern": "^[A-Z]{2}$" } }, "unit": { "type": "string", "enum": ["celsius","fahrenheit"] } }, "required": ["countries","unit"], "additionalProperties": false }"""));

// ---------- R-09: NeedleProtocol.Parse is fail-closed ----------
string Envelope(string inner) =>
    "{\"type\":\"call\",\"success\":true,\"function_calls\":[{\"name\":\"get_weather\",\"arguments\":{\"countries\":[\"HU\"],\"unit\":\"celsius\"}}],\"suppressed_calls\":[],\"validation\":{\"ungrounded\":[],\"negation\":false}," + inner + "}";

var good = Envelope(""" "confidence":0.9,"prefill_tps":60.0,"decode_tps":57.0,"peak_ram_mb":150.7 """);
var parsed = NeedleProtocol.Parse(System.Text.Encoding.UTF8.GetBytes(good), new[] { weatherTool });
Check("parse: valid envelope parses", parsed.Success && parsed.Calls.Count == 1 && parsed.Confidence == 0.9 && parsed.PeakRamMegabytes == 150.7);
Check("parse: accepted call matches tool schema", parsed.Calls[0].Name == "get_weather");

bool Throws(string json)
{
    try { NeedleProtocol.Parse(System.Text.Encoding.UTF8.GetBytes(json), new[] { weatherTool }); return false; }
    catch (NeedleProtocolException) { return true; }
}
Check("parse: negative peak_ram_mb rejected (fail-closed)", Throws(Envelope(""" "confidence":0.9,"peak_ram_mb":-2097151.9,"prefill_tps":60.0,"decode_tps":57.0 """)));
Check("parse: confidence > 1 rejected", Throws(Envelope(""" "confidence":1.5,"prefill_tps":1.0,"decode_tps":1.0,"peak_ram_mb":1.0 """)));
Check("parse: negative confidence rejected", Throws(Envelope(""" "confidence":-0.1,"prefill_tps":1.0,"decode_tps":1.0,"peak_ram_mb":1.0 """)));
Check("parse: NaN metric rejected", Throws(Envelope(""" "confidence":0.5,"prefill_tps":-5.0,"decode_tps":1.0,"peak_ram_mb":1.0 """)));
Check("parse: non-JSON rejected", Throws("this is not json"));
Check("parse: duplicate properties rejected", Throws("""{"type":"call","type":"call","success":true,"function_calls":[],"suppressed_calls":[]}"""));
Check("parse: incomplete envelope rejected (success without function_calls)", Throws("""{"type":"call","success":true}"""));
Check("parse: call with unknown tool lands in RejectedCalls", NeedleProtocol.Parse(System.Text.Encoding.UTF8.GetBytes(Envelope(""" "confidence":0.9,"prefill_tps":1.0,"decode_tps":1.0,"peak_ram_mb":1.0 """).Replace("get_weather", "nope")), Array.Empty<NeedleTool>()).RejectedCalls.Count == 1);

// ---------- R-09: SanitizeWasmMetrics (WASM garbage peak_ram_mb) ----------
var wasmGarbage = Envelope(""" "confidence":0.5,"prefill_tps":60.0,"decode_tps":57.0,"peak_ram_mb":-2097151.9 """);
var sanitized = System.Text.Encoding.UTF8.GetString(BrowserNeedleClient.SanitizeWasmMetrics(wasmGarbage));
using (var doc = JsonDocument.Parse(sanitized))
    Check("sanitize: garbage WASM peak_ram_mb nulled", doc.RootElement.GetProperty("peak_ram_mb").ValueKind == JsonValueKind.Null);
Check("sanitize: rest of envelope preserved", sanitized.Contains("\"confidence\":0.5") && sanitized.Contains("\"decode_tps\":57"));
var nativeOk = Envelope(""" "confidence":0.5,"prefill_tps":60.0,"decode_tps":57.0,"peak_ram_mb":150.7 """);
using (var doc = JsonDocument.Parse(System.Text.Encoding.UTF8.GetString(BrowserNeedleClient.SanitizeWasmMetrics(nativeOk))))
    Check("sanitize: valid native peak_ram_mb preserved", doc.RootElement.GetProperty("peak_ram_mb").GetDouble() == 150.7);
Check("sanitize: non-JSON passes through untouched", System.Text.Encoding.UTF8.GetString(BrowserNeedleClient.SanitizeWasmMetrics("not json")) == "not json");

// ---------- R-06: termination / budget classification ----------
Check("budget: rc == maxNewTokens ⇒ exhausted", BrowserNeedleClient.IsBudgetExhausted(1024, 1024, null));
Check("budget: rc > budget ⇒ exhausted (off-by-one observed in R-11 r-e4)", BrowserNeedleClient.IsBudgetExhausted(1025, 1024, null));
Check("budget: error_code truncated ⇒ exhausted", BrowserNeedleClient.IsBudgetExhausted(500, 1024, "truncated"));
Check("budget: rc < budget, no error ⇒ not exhausted", !BrowserNeedleClient.IsBudgetExhausted(62, 1024, null));

// ---------- outcome policy (vendored GetOutcome, min confidence 0.80) ----------
ToolCallCompilation Comp(bool success, double? conf, int calls = 1, int suppressed = 0) => new()
{
    Success = success,
    ResponseType = "call",
    Calls = calls == 0 ? Array.Empty<NeedleToolCall>() : new[] { new NeedleToolCall { Name = "get_weather", Arguments = Schema("""{"countries":["HU"],"unit":"celsius"}""") } },
    SuppressedCalls = suppressed == 0 ? Array.Empty<NeedleToolCall>() : new[] { new NeedleToolCall { Name = "get_weather", Arguments = Schema("""{"countries":["HU"],"unit":"celsius"}""") } },
    Confidence = conf,
};
Check("outcome: conf 0.80 boundary ⇒ Success (policy minimum)", Comp(true, 0.80).GetOutcome() == NeedleCompilationOutcome.Success);
Check("outcome: conf 0.79 ⇒ LowConfidence", Comp(true, 0.79).GetOutcome() == NeedleCompilationOutcome.LowConfidence);
Check("outcome: no calls ⇒ NoCall", Comp(true, 0.9, calls: 0).GetOutcome() == NeedleCompilationOutcome.NoCall);
Check("outcome: success=false ⇒ Failed", Comp(false, null).GetOutcome() == NeedleCompilationOutcome.Failed);
Check("outcome: suppressed calls ⇒ Suppressed", Comp(true, 0.9, suppressed: 1).GetOutcome() == NeedleCompilationOutcome.Suppressed);
Check("policy default minimum is 0.80", new NeedleConfidencePolicy().MinimumConfidence == 0.80);

// ---------- SchemaValidator (deterministic, fail-closed; R-04 subset) ----------
var schema = Schema("""{ "type": "object", "properties": { "unit": { "type": "string", "enum": ["celsius","fahrenheit"] } }, "required": ["unit"], "additionalProperties": false }""");
var c1 = SchemaValidator.Check(Schema("""{"unit":"celsius"}"""), schema);
Check("schema: valid value + core schema ⇒ Valid & Verifiable", c1 is { Valid: true, SchemaVerifiable: true });
var c2 = SchemaValidator.Check(Schema("""{"unit":"kelvin"}"""), schema);
Check("schema: enum violation ⇒ Invalid", !c2.Valid);
var c3 = SchemaValidator.Check(Schema("""{"unit":"celsius"}"""), Schema("""{ "type": "object", "not": { "properties": { "unit": { "const": "celsius" } } } }"""));
Check("schema: 'not' keyword ⇒ unverifiable (browser rejects it, R-04)", !c3.SchemaVerifiable && c3.Message.Contains("not"));
var c4 = SchemaValidator.Check(Schema("""{"unit":"celsius"}"""), Schema("""{ "type": "object", "properties": { "unit": { "type": "string" } }, "required": "unit" }"""));
Check("schema: malformed required ⇒ unverifiable", !c4.SchemaVerifiable);
var c5 = SchemaValidator.Check(Schema("""{"unit":"celsius"}"""), Schema("""{ "type": "object", "properties": { "unit": { "type": "string", "format": "email" } } }"""));
Check("schema: 'format' flagged as accepted-but-unenforced (R-04)", !c5.SchemaVerifiable && c5.Message.Contains("format"));

// ---------- pins unchanged (guard against accidental pin edits) ----------
Check("pins: engine wasm.js sha256", NeedlePins.WasmJsSha256 == "707341e44776ab0eb8dfc8f6a579ed5ac41e2ffc6419a18012f61619a6dfc70c");
Check("pins: engine wasm sha256", NeedlePins.WasmSha256 == "fae56a5aae883224e8b196d2bc2fcd6ba1db5347ed2fcfd733f545775c7d3be0");
Check("pins: model sha256", NeedlePins.ModelSha256 == "c9d915eca282ed42d1a09b143b592adb4cc6744ffe2d294adf5cfc5548170c38");
Check("pins: model size", NeedlePins.ModelSize == 35335380);
Check("pins: engine version/revision", NeedlePins.EngineVersion == "4.1.4" && NeedlePins.EngineRevision == "f4ab2741203a282c6e7b89983de2b5e5b2e805a8");

// ---------- tool serialization stays in the wire format ----------
var wire = NeedleProtocol.SerializeTools(new[] { weatherTool });
Check("wire: tools serialize as camelCase array with function name", wire.Contains("\"name\":\"get_weather\"") && wire.TrimStart().StartsWith('['));

Console.WriteLine(failures == 0 ? "\nALL TESTS PASSED" : $"\n{failures} TEST(S) FAILED");
return failures == 0 ? 0 : 1;
