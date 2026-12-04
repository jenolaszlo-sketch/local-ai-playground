using System.Text.Json;
using CactusNeedleSharp;

namespace LocalAIPlayground.Adapters.Browser;

/// <summary>
/// Public facade over the vendored (internal) CactusNeedleSharp
/// <c>NeedleArgumentSchema</c> validator, so the app can deterministically check a
/// JSON value against a user-supplied schema. Fail-closed: unsupported schema
/// keywords report "unverifiable" rather than valid.
/// </summary>
public static class SchemaValidator
{
    public static bool Matches(JsonElement value, JsonElement schema) =>
        NeedleArgumentSchema.Matches(value, schema);
}
