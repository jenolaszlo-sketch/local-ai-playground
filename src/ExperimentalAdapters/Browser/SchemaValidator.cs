using System.Text.Json;
using CactusNeedleSharp;

namespace LocalAIPlayground.Adapters.Browser;

/// <summary>Result of a deterministic schema check: whether the value matches, and
/// whether the schema itself is fully inside the subset that both the Chrome
/// Prompt API (R-04: llguidance grammar) and the vendored Needle validator enforce.</summary>
public sealed record SchemaCheck(bool Valid, bool SchemaVerifiable, string Message);

/// <summary>
/// Public facade over the vendored (internal) CactusNeedleSharp
/// <c>NeedleArgumentSchema</c> validator, so the app can deterministically check a
/// JSON value against a user-supplied schema. Fail-closed: unsupported schema
/// keywords report "unverifiable" rather than valid.
///
/// REFINE-01 (R-04) established empirically on Chrome 158 which keywords the
/// browser's grammar actually enforces vs rejects vs silently accepts; the
/// <see cref="UnsupportedKeywords"/> set mirrors the constructs that are rejected
/// (NotSupportedError) or accepted-but-unenforced on the device model.
/// </summary>
public static class SchemaValidator
{
    // Keywords Chrome 158 rejects outright (NotSupportedError, R-04) or that fall
    // outside the enforced core subset; a schema containing them is "unverifiable"
    // for deterministic local validation.
    private static readonly HashSet<string> UnsupportedKeywords = new(StringComparer.Ordinal)
    {
        "$ref", "$defs", "definitions", "anyOf", "oneOf", "allOf", "not",
        "if", "then", "else", "contains", "minContains", "maxContains",
        "uniqueItems", "dependentRequired", "dependentSchemas", "propertyNames",
        "patternProperties", "prefixItems", "unevaluatedProperties", "unevaluatedItems",
    };

    // Keywords Chrome 158 accepts but does not enforce (R-04): kept out of the
    // "fully verifiable" set as well, but reported separately.
    private static readonly HashSet<string> UnenforcedKeywords = new(StringComparer.Ordinal)
    {
        "format", "multipleOf", "contentEncoding", "contentMediaType", "examples", "default", "title", "description",
    };

    public static bool Matches(JsonElement value, JsonElement schema) =>
        NeedleArgumentSchema.Matches(value, schema);

    /// <summary>
    /// Checks <paramref name="value"/> against <paramref name="schema"/> and reports
    /// which schema keywords are outside the locally enforceable subset. Deterministic;
    /// no inference involved.
    /// </summary>
    public static SchemaCheck Check(JsonElement value, JsonElement schema)
    {
        var unsupported = new List<string>();
        var unenforced = new List<string>();
        CollectKeywords(schema, unsupported, unenforced, depth: 0);

        // Malformed required (R-04: browser rejects required-as-string) also makes
        // the schema unverifiable locally.
        var malformed = HasMalformedRequired(schema, depth: 0);

        var valid = Matches(value, schema);
        var verifiable = unsupported.Count == 0 && unenforced.Count == 0 && !malformed;
        var message = verifiable
            ? (valid ? "valid against the supplied schema (schema validity does not imply semantic correctness)"
                     : "INVALID against the supplied schema")
            : $"value {(valid ? "matches" : "does not match")}; schema uses keywords outside the enforced subset " +
              $"[rejected/unverifiable: {string.Join(", ", unsupported)}; accepted-but-unenforced: {string.Join(", ", unenforced)}]" +
              (malformed ? "; malformed required (not an array)" : "");
        return new SchemaCheck(valid, verifiable, message);
    }

    private static void CollectKeywords(JsonElement schema, List<string> unsupported, List<string> unenforced, int depth)
    {
        if (depth > 16 || schema.ValueKind != JsonValueKind.Object) return;
        foreach (var prop in schema.EnumerateObject())
        {
            if (UnsupportedKeywords.Contains(prop.Name) && !unsupported.Contains(prop.Name)) unsupported.Add(prop.Name);
            if (UnenforcedKeywords.Contains(prop.Name) && !unenforced.Contains(prop.Name)) unenforced.Add(prop.Name);
            if (prop.Name is "properties" && prop.Value.ValueKind == JsonValueKind.Object)
                foreach (var p in prop.Value.EnumerateObject()) CollectKeywords(p.Value, unsupported, unenforced, depth + 1);
            else if (prop.Name is "items" or "additionalProperties" or "additionalItems")
                CollectKeywords(prop.Value, unsupported, unenforced, depth + 1);
        }
    }

    private static bool HasMalformedRequired(JsonElement schema, int depth)
    {
        if (depth > 16 || schema.ValueKind != JsonValueKind.Object) return false;
        foreach (var prop in schema.EnumerateObject())
        {
            if (prop.Name == "required" && prop.Value.ValueKind != JsonValueKind.Array) return true;
            if (prop.Name is "properties" && prop.Value.ValueKind == JsonValueKind.Object)
                foreach (var p in prop.Value.EnumerateObject())
                    if (HasMalformedRequired(p.Value, depth + 1)) return true;
            else if (prop.Name is "items" or "additionalProperties")
                if (HasMalformedRequired(prop.Value, depth + 1)) return true;
        }
        return false;
    }
}
