using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace LocalAIPlayground.Core.Comparison;

/// <summary>Outcome of a semantic comparison between an expected and an actual JSON document.</summary>
public sealed record ComparisonResult(bool Match, IReadOnlyList<string> Differences)
{
    public static ComparisonResult Equal { get; } = new(true, []);
}

/// <summary>
/// Semantic JSON comparison used by the comparison lab. Expectations are not byte-exact:
/// object member order is irrelevant, and arrays of primitives are compared as multisets
/// (the engines legitimately emit countries in a different order). Arrays of objects stay
/// order-sensitive. Numbers compare by value, not by textual representation.
/// This type never gates a run — it only labels a result for the reader.
/// </summary>
public static class ExpectedComparer
{
    public static ComparisonResult Compare(string? expectedJson, string? actualJson)
    {
        if (string.IsNullOrWhiteSpace(expectedJson))
            return new ComparisonResult(true, []);
        if (string.IsNullOrWhiteSpace(actualJson))
            return new ComparisonResult(false, ["actual response is empty"]);

        JsonNode? expected, actual;
        try { expected = JsonNode.Parse(expectedJson); }
        catch (JsonException e) { return new ComparisonResult(false, [$"expected JSON is invalid: {e.Message}"]); }
        try { actual = JsonNode.Parse(actualJson); }
        catch (JsonException e) { return new ComparisonResult(false, [$"actual JSON is invalid: {e.Message}"]); }

        var differences = new List<string>();
        CompareNodes(expected, actual, "$", differences);
        return differences.Count == 0 ? ComparisonResult.Equal : new ComparisonResult(false, differences);
    }

    public static ComparisonResult Compare(JsonNode? expected, JsonNode? actual) =>
        Compare(expected?.ToJsonString(), actual?.ToJsonString());

    private static void CompareNodes(JsonNode? expected, JsonNode? actual, string path, List<string> differences)
    {
        if (expected is null && actual is null) return;
        if (expected is null) { differences.Add($"{path}: expected null, got {Describe(actual)}"); return; }
        if (actual is null) { differences.Add($"{path}: expected {Describe(expected)}, got null"); return; }

        if (expected is JsonObject eo)
        {
            if (actual is not JsonObject ao) { differences.Add($"{path}: expected object, got {Describe(actual)}"); return; }
            foreach (var (key, value) in eo)
            {
                if (!ao.TryGetPropertyValue(key, out var actualValue))
                    differences.Add($"{path}.{key}: missing in actual");
                else
                    CompareNodes(value, actualValue, $"{path}.{key}", differences);
            }
            foreach (var key in ao.Select(p => p.Key).Where(k => !eo.ContainsKey(k)))
                differences.Add($"{path}.{key}: unexpected property in actual");
            return;
        }

        if (expected is JsonArray ea)
        {
            if (actual is not JsonArray aa) { differences.Add($"{path}: expected array, got {Describe(actual)}"); return; }
            if (IsPrimitiveArray(ea) && IsPrimitiveArray(aa))
            {
                ComparePrimitiveMultiset(ea, aa, path, differences);
                return;
            }
            if (ea.Count != aa.Count)
            {
                differences.Add($"{path}: expected {ea.Count} item(s), got {aa.Count}");
                return;
            }
            for (var i = 0; i < ea.Count; i++)
                CompareNodes(ea[i], aa[i], $"{path}[{i}]", differences);
            return;
        }

        // Scalars.
        if (expected.GetValueKind() != actual.GetValueKind())
        {
            // Number kinds are interchangeable by value (1 vs 1.0).
            if (IsNumber(expected) && IsNumber(actual))
            {
                CompareNumbers(expected, actual, path, differences);
                return;
            }
            differences.Add($"{path}: expected {Describe(expected)}, got {Describe(actual)}");
            return;
        }

        if (IsNumber(expected))
        {
            CompareNumbers(expected, actual, path, differences);
            return;
        }

        if (!JsonNode.DeepEquals(expected, actual))
            differences.Add($"{path}: expected {Describe(expected)}, got {Describe(actual)}");
    }

    private static bool IsNumber(JsonNode node)
    {
        var kind = node.GetValueKind();
        return kind is JsonValueKind.Number;
    }

    private static bool IsPrimitiveArray(JsonArray array) =>
        array.All(item => item is null || item.GetValueKind() is not (JsonValueKind.Object or JsonValueKind.Array));

    private static void ComparePrimitiveMultiset(JsonArray expected, JsonArray actual, string path, List<string> differences)
    {
        if (expected.Count != actual.Count)
        {
            differences.Add($"{path}: expected {expected.Count} item(s), got {actual.Count}");
            return;
        }

        var remaining = actual.Select(a => a?.ToJsonString() ?? "null").ToList();
        foreach (var item in expected)
        {
            var token = item?.ToJsonString() ?? "null";
            var match = remaining.FindIndex(r => ScalarTokensEqual(token, r));
            if (match >= 0) remaining.RemoveAt(match);
            else differences.Add($"{path}: missing expected item {token}");
        }
        foreach (var extra in remaining)
            differences.Add($"{path}: unexpected item {extra}");
    }

    private static bool ScalarTokensEqual(string a, string b)
    {
        if (a == b) return true;
        if (decimal.TryParse(a, NumberStyles.Float, CultureInfo.InvariantCulture, out var da) &&
            decimal.TryParse(b, NumberStyles.Float, CultureInfo.InvariantCulture, out var db))
            return da == db;
        return false;
    }

    private static void CompareNumbers(JsonNode expected, JsonNode actual, string path, List<string> differences)
    {
        if (decimal.TryParse(expected.ToJsonString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var de) &&
            decimal.TryParse(actual.ToJsonString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var da))
        {
            if (de != da) differences.Add($"{path}: expected {de}, got {da}");
            return;
        }
        if (!JsonNode.DeepEquals(expected, actual))
            differences.Add($"{path}: expected {Describe(expected)}, got {Describe(actual)}");
    }

    private static string Describe(JsonNode? node)
    {
        if (node is null) return "null";
        var text = node.ToJsonString();
        return text.Length <= 120 ? text : text[..117] + "...";
    }
}
