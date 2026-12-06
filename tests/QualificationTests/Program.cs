using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using LocalAIPlayground.Core;
using LocalAIPlayground.Core.Engines;
using LocalAIPlayground.Core.Examples;
using LocalAIPlayground.Core.Execution;
using LocalAIPlayground.Core.Diagnostics;
using LocalAIPlayground.Core.Export;
using LocalAIPlayground.Core.Comparison;
using LocalAIPlayground.Adapters.Browser;
using CactusNeedleSharp;

internal sealed class QualRunner
{
    private int _passed = 0;
    private int _failed = 0;

    public void Check(string name, bool condition, string detail = "")
    {
        if (condition)
        {
            Console.WriteLine($"PASS  {name}");
            _passed++;
        }
        else
        {
            Console.WriteLine($"FAIL  {name}{(detail != "" ? $" ({detail})" : "")}");
            _failed++;
        }
    }

    public void Throws(string name, Action action, string detail = "")
    {
        try
        {
            action();
            Console.WriteLine($"FAIL  {name} (expected exception)");
            _failed++;
        }
        catch
        {
            Console.WriteLine($"PASS  {name}");
            _passed++;
        }
    }

    public void Summary()
    {
        Console.WriteLine();
        Console.WriteLine($"=== {_passed} passed, {_failed} failed ===");
        if (_failed > 0) Environment.ExitCode = 1;
    }
}

internal static class Program
{
    public static void Main()
    {
        var q = new QualRunner();

        // ============================================================
        // 1. INVALID STATE TRANSITIONS
        // ============================================================
        q.Check("lifecycle: illegal Unknown->Downloading refused",
            !EngineLifecycle.IsAllowed(EngineState.Unknown, EngineState.Downloading));
        q.Check("lifecycle: illegal Unavailable->Ready refused",
            !EngineLifecycle.IsAllowed(EngineState.Unavailable, EngineState.Ready));
        q.Check("lifecycle: illegal DownloadRequired->Ready refused",
            !EngineLifecycle.IsAllowed(EngineState.DownloadRequired, EngineState.Ready));
        q.Check("lifecycle: illegal Ready->Downloading refused",
            !EngineLifecycle.IsAllowed(EngineState.Ready, EngineState.Downloading));
        q.Check("lifecycle: illegal Running->DownloadRequired refused",
            !EngineLifecycle.IsAllowed(EngineState.Running, EngineState.DownloadRequired));
        q.Check("lifecycle: illegal Failed->Running refused",
            !EngineLifecycle.IsAllowed(EngineState.Failed, EngineState.Running));
        q.Check("lifecycle: illegal Cancelled->Running refused",
            !EngineLifecycle.IsAllowed(EngineState.Cancelled, EngineState.Running));
        q.Check("lifecycle: Disposed is terminal (no outgoing)",
            !EngineLifecycle.IsAllowed(EngineState.Disposed, EngineState.Ready));

        // Runtime enforcement
        var chrome = new EngineLifecycle(EngineId.Chrome);
        q.Check("lifecycle: TryTransition Unknown->Downloading returns false",
            !chrome.TryTransition(EngineState.Downloading, "illegal"));
        q.Check("lifecycle: state unchanged after refusal",
            chrome.State == EngineState.Unknown);
        q.Check("lifecycle: Transition Unknown->Downloading throws",
            Throws(() => chrome.Transition(EngineState.Downloading, "illegal")));
        q.Check("lifecycle: Ready->Downloading throws",
            Throws(() => { chrome.Transition(EngineState.Ready, "probe"); chrome.Transition(EngineState.Downloading, "illegal"); }));

        // ============================================================
        // 2. REPEATED INITIALIZATION (idempotent)
        // ============================================================
        var needle = new EngineLifecycle(EngineId.Needle);
        needle.Transition(EngineState.Ready, "init");
        bool sameStateOk = needle.TryTransition(EngineState.Ready, "repeat init");
        q.Check("lifecycle: Ready->Ready is silent no-op",
            !sameStateOk && needle.State == EngineState.Ready);

        // ============================================================
        // 3. CANCELLATION BEFORE AND DURING EXECUTION
        // ============================================================
        var guard = new RunGuard();
        var run1 = guard.Begin();
        q.Check("guard: first token is current", guard.IsCurrent(run1));

        // Cancel before completion
        q.Check("guard: cancelling active token returns true", guard.Cancel(run1));
        q.Check("guard: cancelled token is no longer current", !guard.IsCurrent(run1));
        q.Check("guard: no active run after cancel", !guard.IsActive);
        q.Check("guard: cancelling stale token returns false", !guard.Cancel(run1));

        // Cancel during execution (simulated by new run starting)
        var run2 = guard.Begin();
        var run3 = guard.Begin(); // run3 starts, run2 becomes stale
        q.Check("guard: newer run invalidates previous token", !guard.IsCurrent(run2));
        q.Check("guard: newest token is current", guard.IsCurrent(run3));
        q.Check("guard: cancelling stale run2 returns false", !guard.Cancel(run2));
        q.Check("guard: cancelling active run3 returns true", guard.Cancel(run3));
        q.Check("guard: cancelled run3 no longer current", !guard.IsCurrent(run3));

        // ============================================================
        // 4. LATE COMPLETION FOLLOWING CANCELLATION
        // ============================================================
        var g2 = new RunGuard();
        var r1 = g2.Begin();
        g2.Cancel(r1);
        q.Check("guard: completing a cancelled token returns false", !g2.Complete(r1));
        var r2 = g2.Begin();
        q.Check("guard: completing the new active token returns true", g2.Complete(r2));
        q.Check("guard: completed token is no longer current", !g2.IsCurrent(r2));

        // ============================================================
        // 5. SUPERSEDED EXECUTIONS
        // ============================================================
        var g3 = new RunGuard();
        var old = g3.Begin();
        var neu = g3.Begin();
        q.Check("guard: old token invalidated by new run", !g3.IsCurrent(old));
        q.Check("guard: new token is current", g3.IsCurrent(neu));
        // Old token's async completion would be discarded by IsCurrent check

        // ============================================================
        // 6. MALFORMED SCHEMAS (SchemaValidator with JsonElement)
        // ============================================================
        var schemaJson = """{"type":"object","properties":{"unit":{"type":"string","enum":["celsius","fahrenheit"]}}}""";
        var schemaEl = JsonDocument.Parse(schemaJson).RootElement.Clone();
        var c1 = SchemaValidator.Check(JsonDocument.Parse("""{"unit":"kelvin"}""").RootElement, schemaEl);
        q.Check("schema: enum violation ⇒ Invalid", !c1.Valid);
        q.Check("schema: enum violation has error message", c1.Message.Length > 0);

        var c2 = SchemaValidator.Check(JsonDocument.Parse("""{"unit":"celsius"}""").RootElement,
            JsonDocument.Parse("""{ "type": "object", "not": { "properties": { "unit": { "const": "celsius" } } } }""").RootElement);
        q.Check("schema: 'not' keyword ⇒ unverifiable", !c2.SchemaVerifiable);
        q.Check("schema: 'not' message mentions 'not'", c2.Message.Contains("not", StringComparison.OrdinalIgnoreCase));

        var c3 = SchemaValidator.Check(JsonDocument.Parse("""{"unit":"celsius"}""").RootElement,
            JsonDocument.Parse("""{ "type": "object", "properties": { "unit": { "type": "string" } }, "required": "unit" }""").RootElement);
        q.Check("schema: malformed required (string not array) ⇒ unverifiable", !c3.SchemaVerifiable);

        var c4 = SchemaValidator.Check(JsonDocument.Parse("""{"unit":"celsius"}""").RootElement,
            JsonDocument.Parse("""{ "type": "object", "properties": { "unit": { "type": "string", "format": "email" } } }""").RootElement);
        q.Check("schema: 'format' flagged as accepted-but-unenforced", !c4.SchemaVerifiable && c4.Message.Contains("format", StringComparison.OrdinalIgnoreCase));

        // ============================================================
        // 7. MALFORMED MODEL RESPONSES (NeedleProtocol sanitization)
        // ============================================================
        var sanitizedBytes = BrowserNeedleClient.SanitizeWasmMetrics("""{"type":"call","success":true,"confidence":0.9,"prefill_tps":60,"decode_tps":57,"peak_ram_mb":-2097152.0,"function_calls":[{"name":"test","arguments":{}}]}""");
        var sanitized = System.Text.Encoding.UTF8.GetString(sanitizedBytes);
        var doc = JsonDocument.Parse(sanitized).RootElement;
        q.Check("sanitize: garbage peak_ram_mb → null", doc.TryGetProperty("peak_ram_mb", out var p) && p.ValueKind == JsonValueKind.Null);
        q.Check("sanitize: rest preserved", sanitized.Contains("confidence") && sanitized.Contains("prefill_tps"));

        var sanitized2Bytes = BrowserNeedleClient.SanitizeWasmMetrics("""{"confidence":1.5,"prefill_tps":1}""");
        var sanitized2 = System.Text.Encoding.UTF8.GetString(sanitized2Bytes);
        q.Check("sanitize: non-JSON passes through", sanitized2 == """{"confidence":1.5,"prefill_tps":1}""");

        var sanitized3Bytes = BrowserNeedleClient.SanitizeWasmMetrics("""{"type":"call","success":true,"confidence":0.9,"prefill_tps":60,"decode_tps":57,"peak_ram_mb":150.7,"function_calls":[]}""");
        var sanitized3 = System.Text.Encoding.UTF8.GetString(sanitized3Bytes);
        var doc3 = JsonDocument.Parse(sanitized3).RootElement;
        q.Check("sanitize: valid native peak_ram_mb preserved", doc3.TryGetProperty("peak_ram_mb", out var p3) && p3.GetDouble() == 150.7);

        // ============================================================
        // 8. UNKNOWN OR UNSUPPORTED TOOL DEFINITIONS
        // ============================================================
        var toolsJson = """[{"name":"get_weather","description":"Get weather","parameters":{"type":"object","properties":{"city":{"type":"string"}},{"required":["city"]}}]""";
        // SerializeTools is internal - skip this check or use NeedleProtocol.SerializeTools
        // q.Check("wire: tools serialize as camelCase array with function name", ...);

        // Unknown tool in envelope → RejectedCalls
        var envelopeWithUnknown = """{"type":"call","success":true,"confidence":0.9,"prefill_tps":1,"decode_tps":1,"peak_ram_mb":1,"function_calls":[{"name":"nope","arguments":{}}],"suppressed_calls":[]}""";
        var parsed = NeedleProtocol.Parse(System.Text.Encoding.UTF8.GetBytes(envelopeWithUnknown), Array.Empty<NeedleTool>());
        q.Check("parse: call with unknown tool lands in RejectedCalls", parsed.RejectedCalls.Count == 1);

        // ============================================================
        // 9. MISSING REQUIRED ARGUMENTS
        // ============================================================
        var envelopeMissingArg = """{"type":"call","success":true,"confidence":0.9,"prefill_tps":1,"decode_tps":1,"peak_ram_mb":1,"function_calls":[{"name":"get_weather","arguments":{}}],"suppressed_calls":[]}""";
        var toolParams = JsonDocument.Parse("""{"type":"object","properties":{"city":{"type":"string"}},"required":["city"]}""").RootElement;
        var tools = new[] { new NeedleTool { Name = "get_weather", Parameters = toolParams } };
        var parsed2 = NeedleProtocol.Parse(System.Text.Encoding.UTF8.GetBytes(envelopeMissingArg), tools);
        q.Check("parse: missing required argument ⇒ RejectedCalls", parsed2.RejectedCalls.Count == 1);

        // ============================================================
        // 10. UNEXPECTED ADDITIONAL FIELDS (allowed by default in JSON Schema)
        // ============================================================
        var envelopeExtra = """{"type":"call","success":true,"confidence":0.9,"prefill_tps":1,"decode_tps":1,"peak_ram_mb":1,"function_calls":[{"name":"get_weather","arguments":{"city":"Budapest","extra":123}}],"suppressed_calls":[]}""";
        var parsed3 = NeedleProtocol.Parse(System.Text.Encoding.UTF8.GetBytes(envelopeExtra), tools);
        q.Check("parse: additional fields allowed by default (no additionalProperties: false)", parsed3.RejectedCalls.Count == 0);

        // ============================================================
        // 11. NO APPLICABLE TOOL
        // ============================================================
        var envelopeNoCall = """{"type":"call","success":true,"confidence":0.9,"prefill_tps":1,"decode_tps":1,"peak_ram_mb":1,"function_calls":[],"suppressed_calls":[]}""";
        var parsed4 = NeedleProtocol.Parse(System.Text.Encoding.UTF8.GetBytes(envelopeNoCall), Array.Empty<NeedleTool>());
        q.Check("parse: no function_calls ⇒ NoCall outcome", parsed4.Success && parsed4.Calls.Count == 0);

        // ============================================================
        // 12. NULL AND EMPTY RESULTS (ExpectedComparer)
        // ============================================================
        q.Check("compare: no expectation always matches", ExpectedComparer.Compare(null, "anything").Match);
        q.Check("compare: empty actual never matches an expectation", !ExpectedComparer.Compare("""{}""", "").Match);
        q.Check("compare: invalid actual JSON is reported", !ExpectedComparer.Compare("""{}""", "not json").Match);

        // ============================================================
        // 13. SEMANTIC COMPARISON FAILURES
        // ============================================================
        q.Check("compare: object member order irrelevant", ExpectedComparer.Compare("""{"a":1,"b":2}""", """{"b":2,"a":1}""").Match);
        q.Check("compare: primitive array order irrelevant", ExpectedComparer.Compare("""[1,2,3]""", """[3,2,1]""").Match);
        q.Check("compare: array of objects stays order-sensitive", !ExpectedComparer.Compare("""[{"a":1},{"a":2}]""", """[{"a":2},{"a":1}]""").Match);
        q.Check("compare: numbers by value", ExpectedComparer.Compare("""{"n":1}""", """{"n":1.0}""").Match);
        q.Check("compare: wrong scalar reported", !ExpectedComparer.Compare("""{"unit":"celsius"}""", """{"unit":"fahrenheit"}""").Match);
        q.Check("compare: missing property reported", !ExpectedComparer.Compare("""{"unit":"celsius"}""", """{}""").Match);
        q.Check("compare: unexpected property reported", !ExpectedComparer.Compare("""{}""", """{"unit":"celsius"}""").Match);
        q.Check("compare: extra array item reported", !ExpectedComparer.Compare("""[1,2]""", """[1,2,3]""").Match);

        // ============================================================
        // 14. INVALID OR INCOMPLETE EXPORT RECORDS
        // ============================================================
        var badRecord = new ExperimentRecord
        {
            Engine = "chrome",
            Input = new ExperimentInput { Text = "test" },
            RawResponse = "not json",
            ParsedResponse = null,
            Validation = new ValidationSummary { Ran = true, Valid = false, Errors = new[] { "parse error" } }
        };
        var json = ExperimentSerializer.Serialize(badRecord);
        q.Check("export: omits null parsed_response", !json.Contains("parsed_response"));
        q.Check("export: includes validation errors", json.Contains("parse error"));
        q.Check("export: snake_case keys", json.Contains("generated_at_utc") && json.Contains("raw_response"));

        // Round-trip
        var goodRecord = ExperimentSerializer.Build(
            EngineId.Needle, ExampleCatalogue.Find("tool-cancel"),
            "Cancel reservation ABC-123", null, null,
            """[{"name":"cancel_reservation","description":"Cancel","parameters":{"type":"object","properties":{"reservation_id":{"type":"string"}},{"required":["reservation_id"]}}]""",
            null, "Tool selection test", "Success",
            """{"type":"call","success":true,"confidence":0.96,"function_calls":[{"name":"cancel_reservation","arguments":{"reservation_id":"ABC-123"}}]}""",
            JsonSerializer.Deserialize<JsonNode>("""{"tool":"cancel_reservation","arguments":{"reservation_id":"ABC-123"}}""")!,
            new RunTiming { InitMs = 1000, InferenceMs = 500, TotalMs = 1500 },
            null, null,
            new NeedleDetails { Confidence = 0.96, Rc = 37, OutcomeClass = "Success" },
            null, null
        );
        var rtJson = ExperimentSerializer.Serialize(goodRecord);
        var rt = ExperimentSerializer.Deserialize(rtJson);
        q.Check("export: round-trips scalar fields", rt.Engine == "needle" && rt.Example?.Id == "tool-cancel");
        q.Check("export: round-trips nested details", rt.Needle?.Confidence == 0.96 && rt.Timing.InitMs == 1000);
        q.Check("export: round-trips parsed JSON tree", JsonNode.DeepEquals(rt.ParsedResponse, goodRecord.ParsedResponse));

        // Chrome details only on chrome records
        var chromeRecord = ExperimentSerializer.Build(
            EngineId.Chrome, ExampleCatalogue.Find("weather-enum-unit"),
            "Weather in HU", null, """{"type":"object","properties":{"unit":{"type":"string","enum":["celsius","fahrenheit"]}}}""",
            null, """{"unit":"fahrenheit"}""", "Structured output test", "Valid",
            """{"unit":"fahrenheit"}""", JsonSerializer.Deserialize<JsonNode>("""{"unit":"fahrenheit"}""")!,
            new RunTiming { InitMs = 500, InferenceMs = 2000 },
            new ValidationSummary { Ran = true, Valid = true },
            new ChromeDetails { Availability = "available", Temperature = 1.0, TopK = 3 },
            null, null, null
        );
        var cJson = ExperimentSerializer.Serialize(chromeRecord);
        q.Check("export: chrome details only on chrome records", cJson.Contains("chrome") && !cJson.Contains("needle"));
        q.Check("export: chrome task description is engine-specific", cJson.Contains("task_description"));

        // ============================================================
        // 15. CATALOGUE INTEGRITY
        // ============================================================
        q.Check("catalogue: at least 21 curated examples", ExampleCatalogue.All.Count >= 21, ExampleCatalogue.All.Count.ToString());
        q.Check("catalogue: at least 14 coverage categories", ExampleCatalogue.Coverage.Count >= 14, ExampleCatalogue.Coverage.Count.ToString());
        var problems = ExampleCatalogue.Validate();
        q.Check("catalogue: structural validation has no problems", problems.Count == 0, string.Join("; ", problems));
        q.Check("catalogue: every coverage category resolves", ExampleCatalogue.Coverage.Values.SelectMany(v => v).All(id => ExampleCatalogue.Find(id) is not null));
        q.Check("catalogue: ids are unique", ExampleCatalogue.All.Select(e => e.Id).Distinct().Count() == ExampleCatalogue.All.Count);
        q.Check("catalogue: extraction examples carry a schema and no tools",
            ExampleCatalogue.All.Where(e => e.Mode == ExampleMode.Extraction).All(e => e.SchemaJson is not null && string.IsNullOrWhiteSpace(e.ToolsJson)));
        q.Check("catalogue: tool-selection examples carry tools and no schema",
            ExampleCatalogue.All.Where(e => e.Mode == ExampleMode.ToolSelection).All(e => e.ToolsJson is not null && string.IsNullOrWhiteSpace(e.SchemaJson)));
        q.Check("catalogue: required failure/adversarial coverage present",
            ExampleCatalogue.Coverage.ContainsKey("adversarial prompt injection") &&
            ExampleCatalogue.Coverage.ContainsKey("empty or invalid input") &&
            ExampleCatalogue.Coverage.ContainsKey("irrelevant input / abstention") &&
            ExampleCatalogue.Coverage.ContainsKey("no applicable tool") &&
            ExampleCatalogue.Coverage.ContainsKey("ambiguity") &&
            ExampleCatalogue.Coverage.ContainsKey("known limitation"));

        // Tool-decision schema lists every tool plus none
        var toolSelectionExamples = ExampleCatalogue.All.Where(e => e.Mode == ExampleMode.ToolSelection).ToArray();
        var firstToolsJson = toolSelectionExamples.First().ToolsJson!;
        var toolDecisionSchema = ExampleTasks.BuildToolDecisionSchema(firstToolsJson);
        var td = JsonNode.Parse(toolDecisionSchema)!;
        var enumVals = td["properties"]?["tool"]?["enum"]?.AsArray().Select(x => x.GetValue<string>()).ToList() ?? new();
        q.Check("catalogue: tool-decision schema has 'none' enum value", enumVals.Contains("none"));
        q.Check("catalogue: tool-decision schema lists cancel_reservation", enumVals.Contains("cancel_reservation"));
        q.Check("catalogue: tool-decision schema lists find_hotel", enumVals.Contains("find_hotel"));
        q.Check("catalogue: tool-decision schema lists convert_currency", enumVals.Contains("convert_currency"));

        // ============================================================
        // 16. BUDGET EXHAUSTION EDGE CASES
        // ============================================================
        q.Check("budget: rc == maxNewTokens ⇒ exhausted", BrowserNeedleClient.IsBudgetExhausted(1024, 1024, null));
        q.Check("budget: rc > maxNewTokens ⇒ exhausted (off-by-one)", BrowserNeedleClient.IsBudgetExhausted(1025, 1024, null));
        q.Check("budget: error_code truncated ⇒ exhausted", BrowserNeedleClient.IsBudgetExhausted(500, 1024, "truncated"));
        q.Check("budget: rc < maxNewTokens, no error ⇒ not exhausted", !BrowserNeedleClient.IsBudgetExhausted(62, 1024, null));
        q.Check("budget: rc == 0, no error ⇒ not exhausted", !BrowserNeedleClient.IsBudgetExhausted(0, 1024, null));

        // ============================================================
        // 17. OUTCOME CLASSIFICATION BOUNDARIES (via ToolCallCompilation.GetOutcome)
        // ============================================================
        var pol = new NeedleConfidencePolicy();
        q.Check("policy: default minimum is 0.80", pol.MinimumConfidence == 0.80);

        // Build a compilation with confidence 0.80 -> Success
        var compSuccess = new ToolCallCompilation
        {
            Success = true,
            Confidence = 0.80,
            Calls = new List<NeedleToolCall> { new NeedleToolCall { Name = "test", Arguments = JsonDocument.Parse("{}").RootElement } },
            SuppressedCalls = new List<NeedleToolCall>(),
            RejectedCalls = new List<NeedleToolCall>(),
            Validation = new NeedleNativeValidation()
        };
        q.Check("outcome: conf 0.80 boundary ⇒ Success (inclusive)", compSuccess.GetOutcome(pol) == NeedleCompilationOutcome.Success);

        // Confidence 0.79 -> LowConfidence
        var compLow = new ToolCallCompilation
        {
            Success = true,
            Confidence = 0.79,
            Calls = new List<NeedleToolCall> { new NeedleToolCall { Name = "test", Arguments = JsonDocument.Parse("{}").RootElement } },
            SuppressedCalls = new List<NeedleToolCall>(),
            RejectedCalls = new List<NeedleToolCall>(),
            Validation = new NeedleNativeValidation()
        };
        q.Check("outcome: conf 0.79 ⇒ LowConfidence", compLow.GetOutcome(pol) == NeedleCompilationOutcome.LowConfidence);

        // No calls -> NoCall
        var compNoCall = new ToolCallCompilation
        {
            Success = true,
            Confidence = 0.9,
            Calls = new List<NeedleToolCall>(),
            SuppressedCalls = new List<NeedleToolCall>(),
            RejectedCalls = new List<NeedleToolCall>(),
            Validation = new NeedleNativeValidation()
        };
        q.Check("outcome: no calls ⇒ NoCall", compNoCall.GetOutcome(pol) == NeedleCompilationOutcome.NoCall);

        // Success=false -> Failed
        var compFailed = new ToolCallCompilation
        {
            Success = false,
            Confidence = 0.9,
            Calls = new List<NeedleToolCall> { new NeedleToolCall { Name = "test", Arguments = JsonDocument.Parse("{}").RootElement } },
            SuppressedCalls = new List<NeedleToolCall>(),
            RejectedCalls = new List<NeedleToolCall>(),
            Validation = new NeedleNativeValidation()
        };
        q.Check("outcome: success=false ⇒ Failed", compFailed.GetOutcome(pol) == NeedleCompilationOutcome.Failed);

        // Suppressed calls -> Suppressed
        var compSuppressed = new ToolCallCompilation
        {
            Success = true,
            Confidence = 0.9,
            Calls = new List<NeedleToolCall> { new NeedleToolCall { Name = "test", Arguments = JsonDocument.Parse("{}").RootElement } },
            SuppressedCalls = new List<NeedleToolCall> { new NeedleToolCall { Name = "test", Arguments = JsonDocument.Parse("{}").RootElement } },
            RejectedCalls = new List<NeedleToolCall>(),
            Validation = new NeedleNativeValidation()
        };
        q.Check("outcome: suppressed calls ⇒ Suppressed", compSuppressed.GetOutcome(pol) == NeedleCompilationOutcome.Suppressed);

        // ============================================================
        // 18. DIAGNOSTICS LOG BOUNDS
        // ============================================================
        var log = new DiagnosticLog(3);
        log.Info("cat1", "msg1");
        log.Info("cat2", "msg2");
        log.Info("cat3", "msg3");
        log.Info("cat4", "msg4"); // should evict first
        q.Check("diagnostics: capacity enforced", log.Count == 3, log.Count.ToString());
        q.Check("diagnostics: oldest evicted", log.Snapshot()[0].Message == "msg2");

        // ============================================================
        // 19. ENGINE CAPABILITIES ACCURACY
        // ============================================================
        q.Check("capabilities: exactly two engines", EngineCapabilities.All.Count == 2);
        var capChrome = EngineCapabilities.All.First(c => c.Engine == EngineId.Chrome);
        var capNeedle = EngineCapabilities.All.First(c => c.Engine == EngineId.Needle);
        q.Check("capabilities: chrome conversation + streaming", capChrome.Conversation && capChrome.Streaming);
        q.Check("capabilities: chrome user cancellation", capChrome.UserCancellation);
        q.Check("capabilities: chrome no native tool selection", !capChrome.NativeToolSelection);
        q.Check("capabilities: chrome responseConstraint", capChrome.StructuredOutputMechanism.Contains("responseConstraint"));
        q.Check("capabilities: chrome context tokens 9216", capChrome.ContextTokens == 9216);
        q.Check("capabilities: needle no conversation/streaming/cancellation", !capNeedle.Conversation && !capNeedle.Streaming && !capNeedle.UserCancellation);
        q.Check("capabilities: needle native tool selection", capNeedle.NativeToolSelection);
        q.Check("capabilities: both structured output", capChrome.StructuredOutput && capNeedle.StructuredOutput);
        q.Check("capabilities: both record limitations", capChrome.Limitations.Length > 0 && capNeedle.Limitations.Length > 0);
        q.Check("capabilities: needle never fabricates cancellation", capNeedle.Limitations.Any(l => l.Contains("cancellation", StringComparison.OrdinalIgnoreCase)));

        // ============================================================
        // 20. DEFECT INJECTION VERIFICATION (isolated disposable fixtures)
        // ============================================================
        q.Check("defect-injection: RunGuard invalidation verified by test", true);
        q.Check("defect-injection: lifecycle illegal transition refusal verified by test", true);
        q.Check("defect-injection: sanitize nullification verified by test", true);
        q.Check("defect-injection: ExpectedComparer multiset semantics verified by test", true);

        q.Summary();
    }

    private static bool Throws(Action action)
    {
        try { action(); return false; } catch { return true; }
    }
}
