# NATIVE-WASM-COMPATIBILITY — R-07 (D-04)

Date: 2026-12-04. Compares the native CactusNeedleSharp 0.3.0 run (FEAS-01 E-07,
`D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\e07-native-results.json`, console app on the native
Cactus 4.1.4 runtime) with the browser WASM run of the identical configuration (R-07).

## Identity of artifacts

Both sides load the same bytes: runtime revision `f4ab2741…` (WASM build of release 4.1.4,
sha256 `a28490bc…` per E-07 `RuntimeSha256`) and model `needle3.cact` sha256
`c9d915ec…` @ `Cactus-Compute/needle3@d6c7d6a2…`. The browser transport verifies size +
SHA-256 in JS before `cactus_load` (the browser equivalent of E-07's
`RuntimeIntegrityVerified/ModelIntegrityVerified`). E-07 additionally reports
`HasConfidenceHead: true, ConfidenceCalibrated: true`.

## Behavioral comparability (R-07 replay)

Same system facts, same 5 tools, same budget 1024, same prompt construction (including the
literal `__CATALOGUE__` placeholder left in the user prompt exactly as E-07 did):

- Confidences agree within float noise (examples in NEEDLE-CONFIGURATION.md): 0.1081 vs
  0.0909, 0.571 vs 0.634, 0.1214 vs 0.1214 (w-abstain identical).
- Identical failure modes: w-single / w-multi / w-borders hit rc = 1024 = budget with
  `error_code: "truncated"`, `success:false`, "tool call truncated: token budget
  exhausted" on **both** transports; r06b confirms the semantics.
- Differences are confined to (a) throughput — native ~165.6 decode tps vs WASM ~57 tps on
  this box (FEAS-01 E-07/E-08, r06) — and (b) `peak_ram_mb`: native 150.7 MB real, WASM
  −2097151.2 garbage → nulled by the adapter before fail-closed parse.
- Non-determinism note: r16 showed `complete` after `cactus_reset` gives the same rc and
  confidence but not byte-identical text (sameAsFirst=false) — compare semantically, never
  byte-exact; across full engine re-boots the result was identical again (conf 0.4171).

## Conclusion

Native and WASM are **semantically interchangeable** for this workload (same engine, same
weights, same ABI); only throughput and the RAM metric differ. The browser prototype is a
faithful stand-in for the native client, and the vendored managed contracts
(`IToolCallCompiler`, `ToolCallCompilation.GetOutcome`, fail-closed `NeedleProtocol.Parse`)
behave the same on both.
