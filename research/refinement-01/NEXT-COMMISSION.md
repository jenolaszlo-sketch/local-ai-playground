# NEXT-COMMISSION — follow-ups after REFINE-01

Date: 2026-12-04.

1. **IMPL-01** per IMPLEMENTATION-READINESS.md: a bounded production-shaped assistant on
   the established contracts (Chrome `responseConstraint` + fail-closed local validation;
   direct Needle tool calls with rc/truncation classification; cache-primed offline;
   static subpath hosting; contract tests in CI).
2. **kErrorUnknown root cause**: only reproducible in the owner's original long-lived
   conditions; a dedicated stress run (hundreds of structured prompts on one session,
   memory pressure, clone churn) could still find it. Not blocking: recovery is verified.
3. **Abstention calibration**: both engines over-call on out-of-scope requests (R-11/R-12);
   a larger abstention-focused corpus + a system-prompt sweep could quantify it; consider
   a two-pass "is this in scope?" gate using the same engines.
4. **Confidence calibration study** (R-08): collect confidence-vs-correctness over a much
   larger corpus to see whether any threshold has real precision; current data says no.
5. **Budget policy**: measure the truncation rate vs budget (256…8192) over the refined
   corpus with minimal tool sets to pick a default; R-06 suggests 1024 is safe, 8192 can
   change content.
6. **Streaming structured output**: R-02 verified aggregation; incremental chunk-level
   validation (parse partial JSON per chunk) would enable progressive UI.
7. **measureContextUsage** does not count the schema on Chrome 158 (R-02) — re-check on
   future Chrome builds before relying on it for budgeting.
8. **Native parity harness**: run the vendored contract tests against the real native
   client (E-07 app) to keep both transports honest.
