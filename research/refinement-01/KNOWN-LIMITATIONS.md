# KNOWN-LIMITATIONS — REFINE-01 (consolidated, with evidence)

Date: 2026-12-04. FEAS-01 `research/KNOWN-LIMITATIONS.md` remains valid and unchanged; this
list adds the refinement findings.

1. **Chrome schema enforcement is grammatical, not semantic** (R-03): contradicting or
   "ignore instructions" prompts still produce schema-valid output, sometimes semantically
   wrong (enum `red` for a yellow wall; hallucinated object fields). Mitigation: local
   validation + human-visible raw output; never treat schema-valid as correct.
2. **`responseJSONSchema` is silently ignored on Chrome 158** and create()-time schema
   options are not enforced; unknown options are silently ignored too (R-02) — a typo'd
   option fails silent. Mitigation: adapter sends exactly `responseConstraint` and
   validates responses.
3. **Only the core JSON-Schema subset is enforced**; `not/if-then/contains/uniqueItems/
   propertyNames/dependentRequired` are rejected with NotSupportedError, `format/$ref/
   oneOf/…` are accepted but unenforced (R-04). `$ref` can degrade output to garbage.
4. **Needle confidence is advisory, not a correctness gate** (R-08): on the 19-case corpus
   max confidence was 0.675 (nothing reached the 0.80 policy), and confidence did not
   separate correct from incorrect. Outcome classes (Suppressed/NoCall/LowConfidence) are
   the reliable abstention signal.
5. **Token-budget truncation is real** (R-06/R-06b): `rc >= maxNewTokens` or
   `error_code "truncated"`; with an oversized tool set (9 tools) several items truncated
   at 1024–4096. Use minimal tool sets; treat truncation as a distinct, visible outcome.
6. **Chrome→Needle intermediate-text pipelines lose information** (R-14): direct Needle
   beat the pipeline on r-d1/r-d2. Do not interpose Chrome text.
7. **Chrome abstention is weak** (R-10/R-11/R-12): out-of-scope requests often produce a
   call anyway (restaurant booking → find_flights in one run). Needle's suppression is more
   reliable on hesitant/missing-arg phrasing.
8. **Reasoning-assisted prompting did not help** group C on either engine (R-13);
   step-by-step prompting made Needle worse on r-c3.
9. **kErrorUnknown was not reproduced** in 20 long-lived structured prompts (R-05) plus
   FEAS-01's 12; recovery (destroy + create) is verified regardless.
10. **Model download ~4 GB per Chrome profile**; first use needs network + user activation.
11. **WASM `peak_ram_mb` is invalid** (−2097151.x) — sanitized to null; native reports real
    values. Throughput: native ~165 vs WASM ~57 decode tps on this box.
12. **Engine accepts malformed tools silently** (R-16, rc 11) — the managed adapter must
    validate tools (it does).
13. **Needle generation is not byte-deterministic across resets** (R-16) — compare
    semantically.
14. **Single-run scoring on a small fixed corpus** (R-11 methodology) — not a general
    capability estimate.
15. Static hosting still 404s `/favicon.ico`; no COOP/COEP headers on ordinary static
    hosts (secure context comes from localhost/HTTPS, not from headers we control).
