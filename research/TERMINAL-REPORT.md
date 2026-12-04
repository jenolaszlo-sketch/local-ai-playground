# TERMINAL-REPORT — LOCAL-AI-PLAYGROUND-FEAS-01

Date: 2026-12-04. Workspace: `D:\projects\local-ai-playground` (canonical,
local-only; no remotes configured; nothing pushed anywhere).

## Scope executed

Evidence-driven feasibility of browser-native AI for the playground:
Chrome Prompt API + CactusNeedleSharp/Needle 3 in WASM + Blazor WASM on .NET 10 +
static GitHub Pages hosting. Experiments E-01…E-11 per `EXPERIMENT-PLAN.md`, run
against the real installed Chrome 158.0.8127.88 (CDP, experimental profile under
`D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\`) and a native .NET baseline (NuGet
CactusNeedleSharp 0.3.0). No production changes, no publishing, no deployment, no
remote creation; no generated tool call was ever executed; model weights never
entered version control.

## Findings (sealed evidence in `experiments/results/`, summarized in EXPERIMENT-RESULTS.md)

1. **Chrome Prompt API works** in the installed build with the on-device model already
   available (no redownload): `availability()="available"`, schema-constrained output
   via `responseConstraint` 19/19 valid, ~2.8 s/item, streaming TTFB 410 ms,
   offline-capable from the profile (E-10). `responseJSONSchema` is silently ignored
   on 158; `kErrorUnknown` not reproduced (negative result).
2. **Needle 3 runs genuinely in WASM** using the upstream pinned Cactus 4.1.4
   wasm pair + pinned needle3.cact (SHA-256 verified in-browser): same envelopes,
   calls, suppressions and confidence as the native library (E-05 vs E-07), ~3×
   slower than native (single-threaded, no COOP/COEP needed), token-budget
   truncation on long-reasoning items (boundary measured to 8192 tokens).
3. **Blazor WASM prototype on .NET 10 works** and reuses the vendored
   CactusNeedleSharp managed contracts through browser adapters (Alternative A).
4. **Static hosting under the Pages subpath works** (E-11 sealed run): published
   app boots from `/local-ai-playground/`, fragment routing for deep links, importmap
   placeholder required, artifacts fetched + hash-verified at runtime, zero non-200
   except favicon. Offline inference verified via Cache Storage (E-10).
5. Four-config comparison on the 19-item corpus: B (Chrome schema) 7/17 semantic
   matches, C (Needle) 6/17, A 2/14, D 2/17 — schema-constrained Chrome and Needle
   tool compilation are the two viable structured paths; D (Chrome→Needle piping)
   adds nothing.

## Integrity and hygiene checks at seal time

- Canonical repos unchanged: `C:\Users\Laszlos\source\repos\CactusNeedleSharp`
  @ `a6be373` (main, clean) and `C:\Users\Laszlos\source\repos\policy-playground`
  @ `442a131` — verified via `git status`/`git log` at seal time (no modifications,
  no new commits).
- This repo: local git identity `jenol <jenolaszlo-sketch@users.noreply.github.com>`,
  branch `main`, **no remotes** (`git remote -v` empty), single local commit with
  all evidence; `.gitignore` excludes `artifacts/`, `*.cact`, `bin/`, `obj/`.
- All engine/model artifacts hash-verified against the CactusNeedleSharp 0.3.0 pins
  (`research/UPSTREAM.md`); upstream licenses Apache-2.0 captured in
  `research/licenses/`.
- Evidence sealed with `research/EVIDENCE-MANIFEST.sha256` (SHA-256 of every evidence
  file; verify with `Get-FileHash` / `sha256sum -c` style check).
- No credentials, tokens, or profile data committed (the experimental Chrome profile
  lives only under `D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\`).

## Terminal disposition

Scale used (exactly one selected):

- **A** — feasible as commissioned; proceed directly to a production commission.
- **B** — feasible for the commissioned playground scope with recorded limitations;
  a follow-up commission is required for the items in NEXT-COMMISSION.md.
- **C** — not feasible; stop.

### Disposition: **B**

Justification: every building block was demonstrated end-to-end with real artifacts
in the real browser (E-01/E-02/E-05/E-06/E-09/E-10/E-11, native cross-check E-07),
and static Pages hosting is viable without COOP/COEP. The recorded limitations are
material but bounded and none is a blocker for a playground: Needle truncates on
long-reasoning items below 8192 tokens and its confidence usually lands below the
0.80 gate (LowConfidence even when correct); Chrome 158 ignores
`responseJSONSchema`; the on-device model is ~4 GB per profile; WASM is ~3× slower
than native; `peak_ram_mb` is unavailable in WASM. These are exactly the follow-up
items in `NEXT-COMMISSION.md`, so the honest terminal disposition is **B**.
