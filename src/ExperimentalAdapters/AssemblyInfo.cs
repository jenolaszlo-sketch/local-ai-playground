using System.Runtime.CompilerServices;

// REFINE-01: deterministic contract tests (tests/AdapterContractTests) exercise the
// internal fail-closed parsing/sanitization surface directly. Mocked envelopes are
// used only for these unit tests, never as capability evidence.
[assembly: InternalsVisibleTo("AdapterContractTests")]
