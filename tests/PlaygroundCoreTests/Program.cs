// IMPL-01 — deterministic offline tests for the UI-independent playground core.
// No browser, network or inference: these tests protect catalogue integrity, lifecycle
// honesty, stale-response protection, export shape and comparison semantics.
using System.Text.Json;
using System.Text.Json.Nodes;
using LocalAIPlayground.Core;
using LocalAIPlayground.Core.Comparison;
using LocalAIPlayground.Core.Diagnostics;
using LocalAIPlayground.Core.Engines;
using LocalAIPlayground.Core.Examples;
using LocalAIPlayground.Core.Export;
using LocalAIPlayground.Core.Execution;

var failures = 0;
void Check(string name, bool condition, string detail = "")
{
    Console.WriteLine($"{(condition ? "PASS" : "FAIL")}  {name}{(condition || detail == "" ? "" : $" — {detail}")}");
    if (!condition) failures++;
}

// ---------- §6 example catalogue ----------
var problems = ExampleCatalogue.Validate();
Check("catalogue: structural validation has no problems", problems.Count == 0, string.Join("; ", problems));
Check("catalogue: at least 20 curated examples", ExampleCatalogue.All.Count >= 20, ExampleCatalogue.All.Count.ToString());
Check("catalogue: at least 13 coverage categories", ExampleCatalogue.Coverage.Count >= 13, ExampleCatalogue.Coverage.Count.ToString());
Check("catalogue: every coverage category resolves",
    ExampleCatalogue.Coverage.Values.SelectMany(v => v).All(id => ExampleCatalogue.Find(id) is not null));
Check("catalogue: ids are unique",
    ExampleCatalogue.All.Select(e => e.Id).Distinct(StringComparer.Ordinal).Count() == ExampleCatalogue.All.Count);
Check("catalogue: extraction examples carry a schema and no tools",
    ExampleCatalogue.All.Where(e => e.Mode == ExampleMode.Extraction)
        .All(e => !string.IsNullOrWhiteSpace(e.SchemaJson) && e.ToolsJson is null));
Check("catalogue: tool-selection examples carry tools and no schema",
    ExampleCatalogue.All.Where(e => e.Mode == ExampleMode.ToolSelection)
        .All(e => !string.IsNullOrWhiteSpace(e.ToolsJson) && e.SchemaJson is null));
Check("catalogue: every example has a known engine flag",
    ExampleCatalogue.All.All(e => e.Engines is ExampleEngines.Chrome or ExampleEngines.Needle or ExampleEngines.Both));
Check("catalogue: every example has non-empty notes",
    ExampleCatalogue.All.All(e => !string.IsNullOrWhiteSpace(e.Notes)));
Check("catalogue: every expected result is valid JSON",
    ExampleCatalogue.All.All(e =>
    {
        try { using var _ = JsonDocument.Parse(e.ExpectedJson!); return true; }
        catch (JsonException) { return false; }
    }));
Check("catalogue: required failure/adversarial coverage present",
    ExampleCatalogue.Find("invalid-empty-input") is not null &&
    ExampleCatalogue.Find("adversarial-injection") is not null &&
    ExampleCatalogue.Find("limitation-borders") is not null);
Check("catalogue: tool-decision schema lists every tool plus none",
    ToolDecisionIncludes("tool-hotel-args", "find_hotel") &&
    ToolDecisionIncludes("tool-hotel-args", "none"));

static bool ToolDecisionIncludes(string exampleId, string name)
{
    var example = ExampleCatalogue.Find(exampleId)!;
    var schema = ExampleTasks.BuildToolDecisionSchema(example.ToolsJson!);
    using var doc = JsonDocument.Parse(schema);
    return doc.RootElement.GetProperty("properties").GetProperty("tool").GetProperty("enum")
        .EnumerateArray().Any(v => v.GetString() == name);
}

// ---------- §7 lifecycle ----------
var chrome = new EngineLifecycle(EngineId.Chrome);
var changes = new List<LifecycleChange>();
chrome.Changed += changes.Add;
Check("lifecycle: starts Unknown", chrome.State == EngineState.Unknown);
Check("lifecycle: Unknown -> DownloadRequired", chrome.MarkDownloadRequired("probe: downloadable"));
Check("lifecycle: DownloadRequired -> Downloading", chrome.MarkDownloading("first use"));
Check("lifecycle: Downloading -> Ready", chrome.MarkReady("model ready"));
Check("lifecycle: Ready -> Running", chrome.MarkRunning("run"));
Check("lifecycle: Running -> Cancelled", chrome.MarkCancelled("user aborted"));
Check("lifecycle: Cancelled -> Ready", chrome.MarkReady("reset"));
Check("lifecycle: Ready -> Running again", chrome.MarkRunning("run 2"));
Check("lifecycle: Running -> Ready", chrome.MarkReady("done"));
Check("lifecycle: every real transition raised one event", changes.Count == 8, changes.Count.ToString());
Check("lifecycle: Ready -> Ready is a silent no-op", !chrome.MarkReady("repeat init") && changes.Count == 8);
Check("lifecycle: illegal Ready -> Downloading is refused without throwing",
    !chrome.TryTransition(EngineState.Downloading, "illegal"));
Check("lifecycle: state unchanged after refusal", chrome.State == EngineState.Ready);
Check("lifecycle: Ready -> Failed records the error", chrome.MarkFailed("boom", "InvalidStateError"));
Check("lifecycle: Failed exposes last error", chrome.LastError == "InvalidStateError");
Check("lifecycle: Failed -> Unknown for retry", chrome.ResetForRetry("retry probe"));
Check("lifecycle: Unknown -> Disposed", chrome.MarkDisposed("dispose"));
Check("lifecycle: Disposed is terminal", !chrome.CanTransitionTo(EngineState.Ready));
Check("lifecycle: transition from Disposed throws", Throws(() => chrome.Transition(EngineState.Ready, "illegal")));
var sameStateOk = true;
try { chrome.Transition(EngineState.Disposed, "again"); } catch (InvalidOperationException) { sameStateOk = false; }
Check("lifecycle: transition to same state is idempotent", sameStateOk && chrome.State == EngineState.Disposed);

static bool Throws(Action action)
{
    try { action(); return false; } catch (InvalidOperationException) { return true; }
}

var needle = new EngineLifecycle(EngineId.Needle);
Check("lifecycle: Needle can become Unavailable", needle.MarkUnavailable("WebAssembly blocked"));
Check("lifecycle: Unavailable -> Unknown allowed", needle.ResetForRetry("re-probe"));
Check("lifecycle: Unknown -> Ready for a fully cached engine", needle.MarkReady("artifacts verified"));
Check("lifecycle: any -> Disposed allowed", needle.MarkDisposed("dispose"));

// ---------- §7 stale-response guard ----------
var guard = new RunGuard();
var run1 = guard.Begin();
Check("guard: first token is current", guard.IsCurrent(run1));
var run2 = guard.Begin();
Check("guard: a newer run invalidates the previous token", !guard.IsCurrent(run1));
Check("guard: newest token is current", guard.IsCurrent(run2));
Check("guard: cancelling a stale token returns false", !guard.Cancel(run1));
Check("guard: cancelling the active token returns true", guard.Cancel(run2));
Check("guard: cancelled token is no longer current", !guard.IsCurrent(run2));
Check("guard: no active run after cancel", !guard.IsActive);
var run3 = guard.Begin();
guard.InvalidateAll();
Check("guard: InvalidateAll invalidates everything", !guard.IsCurrent(run3) && !guard.IsActive);
Check("guard: completing a run makes it inactive", guard.Begin() is var runC && guard.Complete(runC) && !guard.IsCurrent(runC));
Check("guard: completing a stale token returns false", !guard.Complete(runC));
var run4 = guard.Begin();
Check("guard: run ids never repeat", run4.Id != run3.Id && run4.Id != run1.Id);

// ---------- §8 diagnostics ----------
var log = new DiagnosticLog(capacity: 3);
var logChanges = 0;
log.Changed += () => logChanges++;
log.Info("probe", "chrome availability=available", EngineId.Chrome);
log.Warn("lifecycle", "transition ignored", EngineId.Chrome, new Dictionary<string, string> { ["from"] = "Ready", ["to"] = "Downloading" });
log.Error("run", "needle rc=-2", EngineId.Needle);
log.Info("app", "fourth entry");
Check("diagnostics: capacity is enforced", log.Count == 3, log.Count.ToString());
Check("diagnostics: oldest entry is dropped", log.Snapshot()[0].Message == "transition ignored");
Check("diagnostics: entries carry engine labels", log.Snapshot()[2].Engine is null);
Check("diagnostics: engine filter works", log.Snapshot(EngineId.Needle).Count == 1);
Check("diagnostics: details survive", log.Snapshot()[0].Details!["from"] == "Ready");
Check("diagnostics: change events fire per add", logChanges == 4, logChanges.ToString());
log.Clear();
Check("diagnostics: clear empties the log", log.Count == 0 && logChanges == 5);

// ---------- §8 export record ----------
var example = ExampleCatalogue.Find("tool-cancel")!;
var record = ExperimentSerializer.Build(
    EngineId.Needle, example, example.Input, example.SystemPrompt, null, example.ToolsJson,
    example.ExpectedJson, ExampleCatalogue.DescribeTask(example, chrome: false),
    "success", "{\"type\":\"call\",\"confidence\":0.897}", JsonNode.Parse("{\"confidence\":0.897}"),
    new RunTiming { InitMs = 6200, InferenceMs = 1900, TotalMs = 8100 },
    new ValidationSummary { Ran = true, Valid = true },
    needle: new NeedleDetails { Confidence = 0.897, Rc = 24, GeneratedTokens = 24, MaxNewTokens = 1024, OutcomeClass = "Success", ToolCount = 1 },
    environment: new EnvironmentSnapshot { UserAgent = "test", Theme = "dark", ViewportWidth = 1440, ViewportHeight = 900 },
    notes: [example.Notes]);
var json = ExperimentSerializer.Serialize(record);
Check("export: writes the app version", json.Contains("\"app_version\": \"1.0.0-impl-01\""));
Check("export: uses snake_case keys", json.Contains("\"generated_at_utc\"") && json.Contains("\"task_description\""));
Check("export: includes the parsed response", json.Contains("\"parsed_response\""));
Check("export: omits absent chrome details", !json.Contains("\"chrome\""));
Check("export: engine is recorded", record.Engine == "needle");
var roundTrip = ExperimentSerializer.Deserialize(json);
Check("export: round-trips scalar fields", roundTrip.Engine == "needle" && roundTrip.Example!.Id == "tool-cancel");
Check("export: round-trips nested details", roundTrip.Needle!.Confidence == 0.897 && roundTrip.Timing.InitMs == 6200);
Check("export: round-trips the parsed JSON tree", JsonNode.DeepEquals(roundTrip.ParsedResponse, record.ParsedResponse));
Check("export: suggested filename is safe",
    ExperimentSerializer.SuggestedFileName(record).StartsWith("lai-needle-tool-cancel-") &&
    ExperimentSerializer.SuggestedFileName(record).EndsWith(".json"));
Check("export: schema version is declared", record.RecordVersion == AppInfo.ExportSchemaVersion);

var chromeRecord = ExperimentSerializer.Build(
    EngineId.Chrome, example, example.Input, example.SystemPrompt, null, example.ToolsJson,
    example.ExpectedJson, ExampleCatalogue.DescribeTask(example, chrome: true),
    "success", "{\"tool\":\"cancel_reservation\"}", JsonNode.Parse("{\"tool\":\"cancel_reservation\"}"),
    new RunTiming { InitMs = 6500, InferenceMs = 800, TotalMs = 7300 },
    chrome: new ChromeDetails { Availability = "available", Temperature = 0, TopK = 3, AbortSupported = true });
Check("export: chrome details only on chrome records",
    chromeRecord.Chrome!.Availability == "available" && chromeRecord.Needle is null);
Check("export: chrome task description is engine-specific",
    chromeRecord.TaskDescription!.Contains("responseConstraint"));

// ---------- §4/§5 capability matrix ----------
Check("capabilities: exactly two engines", EngineCapabilities.All.Count == 2);
var capChrome = EngineCapabilities.For(EngineId.Chrome);
var capNeedle = EngineCapabilities.For(EngineId.Needle);
Check("capabilities: chrome supports conversation and streaming", capChrome.Conversation && capChrome.Streaming);
Check("capabilities: chrome supports user cancellation", capChrome.UserCancellation);
Check("capabilities: chrome has no native tool selection", !capChrome.NativeToolSelection);
Check("capabilities: chrome uses responseConstraint", capChrome.StructuredOutputMechanism.Contains("responseConstraint"));
Check("capabilities: chrome context is recorded", capChrome.ContextTokens == 9216);
Check("capabilities: needle has no conversation/streaming/cancellation",
    !capNeedle.Conversation && !capNeedle.Streaming && !capNeedle.UserCancellation);
Check("capabilities: needle has native tool selection", capNeedle.NativeToolSelection);
Check("capabilities: both support structured output", capChrome.StructuredOutput && capNeedle.StructuredOutput);
Check("capabilities: both record limitations", capChrome.Limitations.Length > 0 && capNeedle.Limitations.Length > 0);
Check("capabilities: needle never fabricates cancellation",
    capNeedle.CancellationMechanism.Contains("never fabricates"));

// ---------- §5.4 expected comparison ----------
Check("compare: object member order is irrelevant",
    ExpectedComparer.Compare("""{"a":1,"b":2}""", """{"b":2,"a":1}""").Match);
Check("compare: primitive array order is irrelevant",
    ExpectedComparer.Compare("""{"countries":["HU","AT","PH"]}""", """{"countries":["PH","HU","AT"]}""").Match);
Check("compare: array of objects stays order-sensitive",
    !ExpectedComparer.Compare("""[{"n":1},{"n":2}]""", """[{"n":2},{"n":1}]""").Match);
Check("compare: numbers compare by value", ExpectedComparer.Compare("""{"n":1}""", """{"n":1.0}""").Match);
Check("compare: wrong scalar is reported", !ExpectedComparer.Compare("""{"unit":"celsius"}""", """{"unit":"fahrenheit"}""").Match);
Check("compare: missing property is reported",
    ExpectedComparer.Compare("""{"a":1}""", """{}""").Differences.Any(d => d.Contains("missing")));
Check("compare: unexpected property is reported",
    ExpectedComparer.Compare("""{"a":1}""", """{"a":1,"b":2}""").Differences.Any(d => d.Contains("unexpected")));
Check("compare: extra array item is reported",
    ExpectedComparer.Compare("""{"a":[1,2]}""", """{"a":[1,2,3]}""").Differences.Any(d => d.Contains("expected 2")));
Check("compare: no expectation always matches", ExpectedComparer.Compare(null, "anything").Match);
Check("compare: empty actual never matches an expectation", !ExpectedComparer.Compare("""{}""", "").Match);
Check("compare: invalid actual JSON is reported", !ExpectedComparer.Compare("""{}""", "not json").Match);

Console.WriteLine();
Console.WriteLine(failures == 0 ? "ALL TESTS PASSED" : $"{failures} TEST(S) FAILED");
return failures == 0 ? 0 : 1;
