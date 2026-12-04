# R-01 — BASELINE ADMISSION (LOCAL-AI-PLAYGROUND-REFINE-01)

Date: 2026-12-04. Admission check executed before any refinement change.

## Feasibility baseline verified against the actual repository

| Property | Expected (FEAS-01 seal) | Observed | Match |
|---|---|---|---|
| Canonical workspace | `D:\projects\local-ai-playground` | same | ✅ |
| Branch | `main` | `main` | ✅ |
| Commit | `ebbb2d5` | `ebbb2d5e06d89d12f8f99283e4744a76e8dfda2d` (full hash resolved) | ✅ |
| Tracked files | 110 | 110 (`git ls-files`) | ✅ |
| Evidence manifest entries | 109 | 109 lines in `research/EVIDENCE-MANIFEST.sha256` | ✅ |
| Manifest mismatches | 0 | 0 (every entry re-hashed with SHA-256) | ✅ |
| Remote repositories | none | `git remote -v` empty | ✅ |
| Worktree | clean | `git status --porcelain` empty | ✅ |
| Terminal disposition | B | recorded in `research/TERMINAL-REPORT.md` @ ebbb2d5 | ✅ |
| Git identity (repo-local) | `jenol <jenolaszlo-sketch@users.noreply.github.com>` | same | ✅ |

FEAS-01 evidence was additionally verified **directly against the Git baseline**:
`git show ebbb2d5:research/EVIDENCE-MANIFEST.sha256` matches the working-tree manifest,
and the FEAS-01 result files are unchanged at that commit. Historical evidence is
intact and remains the recoverable record of FEAS-01; this commission adds new
evidence under `research/refinement-01/` and `experiments/refinement/` with `R-`
identifiers and never rewrites FEAS-01 files or commits.

## Protected canonical repositories (admission state recorded)

| Repository | Previously recorded | Observed now | State |
|---|---|---|---|
| `C:\Users\Laszlos\source\repos\CactusNeedleSharp` | `a6be373` | `a6be37359a181489566172dfe9df2468c1f5894f` (unchanged) | clean, `main` |
| `C:\Users\Laszlos\source\repos\policy-playground` | `442a131` | `442a131a9d0d30ea4c49901c5f4295aab0fea3b2` (unchanged) | clean |

Neither repository advanced since FEAS-01; no differences to record. They remain
read-only inputs; this commission does not modify them.

## Runtime environment at admission

- Chrome 158.0.8127.88 on CDP port 9333 (experimental profile under
  `D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\chrome-profile`).
- Harness static server on `http://127.0.0.1:8321` (root `experiments/`, artifacts
  mount at `/artifacts/*`), Blazor app server on `http://127.0.0.1:8322` under
  `/local-ai-playground/` — both HTTP 200 at admission.
- .NET SDK 10.0.401, Node v24.21.0, PowerShell 5.1 (workstation policy).

## Refinement evidence layout (new, separate from FEAS-01)

```
research/refinement-01/          refinement documents + EVIDENCE-MANIFEST.sha256
experiments/refinement/
  corpus/                        refined corpus fixtures (categories A–E)
  harness/exp/                   R-xx experiment modules (new identifiers)
  results/                       raw machine-readable refinement results
verification/                    drivers (extended, FEAS-01 drivers unchanged)
src/                             adapter refinements (Git history preserves originals)
tests/                           deterministic regression tests
```

FEAS-01 identifiers (E-01…E-11, files under `experiments/results/`,
`research/*.md`) are retained unchanged as historical evidence.
