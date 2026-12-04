# NEXT-COMMISSION — proposed follow-up scope

Based on the sealed evidence (disposition B), a follow-up commission should cover:

1. **Token-budget strategy for Needle**: prompt/tool-shape changes that cut reasoning
   length (shorter catalogue, few-shot, `maxNewTokens` sweep 1024–8192 with early
   stop), and a client-side policy for `truncated` (retry with a larger budget once,
   then report). Measure whether any weather item can complete ≤4096 tokens.
2. **Confidence calibration**: with the official engine+model pair verified, collect
   confidence distributions per item and calibrate the 0.80 gate (native
   `ConfidenceCalibrated=true` semantics) instead of a fixed threshold.
3. **Chrome AI hardening**: pin `responseConstraint` as the only structured-output
   path on Chrome 158; add a deterministic post-parse validation step (already
   vendored); decide the abstention contract for non-weather questions.
4. **Hybrid routing**: use Chrome free text for prose and Needle for tool
   compilation (config C beat D; D added nothing) — prototype the Compare page into a
   real router with recorded per-config latency.
5. **Pages deployment dry-run**: publish to a scratch Pages repo (or a local subpath
   mirror as in E-11) including `.nojekyll`, `404.html`, favicon, gzip; verify
   first-load size and offline behaviour from Cache Storage; confirm no COOP/COEP.
6. **Multi-engine session hygiene**: Needle `cactus_init` ~6.2 s per session in the
   browser — measure a persistent-session design vs the current reset-per-item rule.
7. **kErrorUnknown watch**: keep the bounded long-lived-session probe in CI on new
   Chrome builds; if it ever reproduces, capture the exact session age/prompt count.
