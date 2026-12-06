namespace LocalAIPlayground.Core;

/// <summary>Application identity used in diagnostics and exported experiment records.</summary>
public static class AppInfo
{
    /// <summary>Playground application version (IMPL-01).</summary>
    public const string Version = "1.0.0-impl-01";

    /// <summary>Short label shown in the UI header.</summary>
    public const string DisplayName = "Local AI Playground";

    /// <summary>Export schema version for experiment records.</summary>
    public const string ExportSchemaVersion = "1.0";
}
