# D-QUAL-14 — Independent Findings Register

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## Findings summary

| Severity | Count |
|---|---|
| Critical | 0 |
| Major | 0 |
| Moderate | 4 |
| Minor | 6 |
| Observation | 5 |
| **Total** | **15** |

## Findings detail

### QUAL-01: No Chrome download progress indicator (Moderate)
- **Component:** Chrome engine initialization
- **Reproduction:** Fresh Chrome profile, navigate to app, observe engine badge
- **Expected:** Progress indicator during ~4 GB model download
- **Observed:** Badge shows `Downloading` with no percentage or bytes
- **Evidence:** D-QUAL-06, smoke test Chrome state transitions
- **Scope:** First-time users on cold Chrome profile
- **Remediation:** Document as platform limitation; add "download may take several minutes" notice
- **Publication-blocking:** No (platform limitation, documented)

### QUAL-02: No first-load instructions (Moderate)
- **Component:** Overview page (`#/`)
- **Reproduction:** Fresh profile, navigate to app before any engine ready
- **Expected:** Guidance on what to expect (Chrome download, Needle init)
- **Observed:** Engine badges show states but no explanatory text
- **Evidence:** D-QUAL-11, manual inspection
- **Scope:** All first-time visitors
- **Remediation:** Add collapsible "First visit?" section explaining Chrome/Needle initialization
- **Publication-blocking:** No (usability, not functional)

### QUAL-03: Cold-start Chrome model download time (Moderate)
- **Component:** Chrome Prompt API
- **Reproduction:** Fresh Chrome profile, no on-device model
- **Expected:** Reasonable time to first inference
- **Observed:** ~8 minutes for 4 GB model download on test network
- **Evidence:** D-QUAL-06 cold-start test
- **Scope:** Users without on-device model in profile
- **Remediation:** Document expected download time; consider background pre-download hint
- **Publication-blocking:** No (platform behavior, documented)

### QUAL-04: No Chrome→Needle pipeline (Observation)
- **Component:** Comparison lab
- **Reproduction:** Navigate to `#/compare`, observe notice
- **Expected:** Clear statement that no pipeline exists
- **Observed:** Dedicated "Why there is no default pipeline" section citing R-14
- **Evidence:** D-QUAL-11, `Compare.razor`
- **Scope:** Comparison lab users
- **Remediation:** None needed — correctly implemented and documented
- **Publication-blocking:** No

### QUAL-05: Calls never executed notice (Observation)
- **Component:** Needle playground, result panel, run history
- **Reproduction:** Run Needle inference, observe UI
- **Expected:** Clear statement that calls are never executed
- **Observed:** Notice in 3 places; no execution endpoint in codebase
- **Evidence:** D-QUAL-11, `Needle.razor`, `ResultPanel.razor`
- **Scope:** Needle users
- **Remediation:** None needed — correctly implemented

### QUAL-06: Confidence labeled advisory (Observation)
- **Component:** Needle result panel, comparison lab, exports
- **Reproduction:** Run Needle inference, observe confidence display
- **Expected:** Clear label that confidence is advisory
- **Observed:** "Advisory confidence" label; outcome class uses 0.80 policy
- **Evidence:** D-QUAL-11, `ResultPanel.razor`, `ExperimentRecord.cs`
- **Scope:** Needle users
- **Remediation:** None needed — correctly implemented

### QUAL-07: No first-load Chrome progress (Minor)
- **Component:** Chrome engine badge
- **Reproduction:** Fresh profile, watch Chrome badge during model download
- **Expected:** Some progress indication
- **Observed:** Static `Downloading` text
- **Evidence:** D-QUAL-06, QUAL-01
- **Scope:** Cold-start users
- **Remediation:** Document as platform limitation
- **Publication-blocking:** No

### QUAL-08: No keyboard shortcut for Stop (Minor)
- **Component:** Chat page (`#/chat`)
- **Reproduction:** Start streaming generation, try keyboard
- **Expected:** `Esc` or `Ctrl+C` aborts generation
- **Observed:** Must click Stop button
- **Evidence:** D-QUAL-11, manual test
- **Scope:** Keyboard users
- **Remediation:** Add `Esc` handler to abort current generation
- **Publication-blocking:** No

### QUAL-09: Mobile nav items touch on small screens (Minor)
- **Component:** Header navigation
- **Reproduction:** Viewport < 400 px
- **Expected:** Adequate touch targets
- **Observed:** Nav items have minimal padding
- **Evidence:** D-QUAL-11, mobile screenshot
- **Scope:** Mobile users
- **Remediation:** Increase touch target padding in media query
- **Publication-blocking:** No

### QUAL-10: App shell not cached for offline (Observation)
- **Component:** Service worker / Cache Storage
- **Reproduction:** Go offline after first load, reload
- **Expected:** App shell loads from cache
- **Observed:** Only Needle artifacts in Cache Storage; app shell needs HTTP cache
- **Evidence:** D-QUAL-06, QUAL-10
- **Scope:** Offline users
- **Remediation:** Document limitation; consider service worker for app shell
- **Publication-blocking:** No

### QUAL-11: No service worker for app shell (Observation)
- **Component:** Offline capability
- **Reproduction:** Go offline, reload
- **Expected:** Full offline operation
- **Observed:** Needle works offline; app shell fails without HTTP cache
- **Evidence:** D-QUAL-06
- **Scope:** Offline users
- **Remediation:** Document; future enhancement
- **Publication-blocking:** No

### QUAL-12: Single-user, single-tab design (Observation)
- **Component:** Architecture
- **Reproduction:** Open multiple tabs
- **Expected:** Independent state per tab
- **Observed:** Each tab has independent engine state, history, diagnostics
- **Evidence:** Architecture, `EngineRegistry` scoped to component
- **Scope:** Multi-tab users
- **Remediation:** Document as designed behavior
- **Publication-blocking:** No

### QUAL-13: Chrome auto-update during commission (Observation)
- **Component:** Test environment
- **Reproduction:** Compare IMPL-01 runs (Chrome 158.0.8127.88) vs QUAL-01 (158.0.8127.108)
- **Expected:** Consistent behavior
- **Observed:** No behavior difference detected; version recorded in receipts
- **Evidence:** IMPL-01-R4 receipt vs QUAL-01 smoke
- **Scope:** Future qualification runs
- **Remediation:** Record Chrome version in all runs; pin Chrome version for CI
- **Publication-blocking:** No

### QUAL-14: Workstation memory floor stopped IMPL-01 runs (Observation)
- **Component:** Workstation toolkit governance
- **Reproduction:** IMPL-01-R2/R3 stopped at 768 MiB free physical
- **Expected:** Runs complete
- **Observed:** Chrome model load + normal Chrome session exceeded host floor
- **Evidence:** IMPL-01-R2/R3 receipts, D-QUAL-07
- **Scope:** Future material runs on this host
- **Remediation:** Pre-warm browser outside registered run; close normal Chrome
- **Publication-blocking:** No (governance, not product)

### QUAL-15: No actual GitHub Pages deployment tested (Observation)
- **Component:** Static distribution
- **Reproduction:** Attempt to deploy to Pages
- **Expected:** Live site verified
- **Observed:** Not deployed per commission scope; local emulation only
- **Evidence:** D-QUAL-08
- **Scope:** Future PUB-01 commission
- **Remediation:** PUB-01 commission will perform actual deployment
- **Publication-blocking:** No (explicitly out of scope)

## Summary by severity

| Severity | Count | Publication-blocking |
|---|---|---|
| Critical | 0 | 0 |
| Major | 0 | 0 |
| Moderate | 3 | 0 |
| Minor | 4 | 0 |
| Observation | 8 | 0 |

**No publication-blocking findings.** All findings are either platform limitations, documented constraints, or minor usability issues that do not prevent public distribution within the declared capability profile.

## Recommendation

Proceed to **PUB-01** (actual GitHub Pages deployment and hosted smoke verification) with the following pre-conditions:
1. Add first-load guidance to Overview page
2. Add `Esc` handler for Stop button
3. Increase mobile nav touch targets
4. Document cold-start Chrome download time
5. Record Chrome version in deployment metadata

**D-QUAL-14 admitted for terminal report.**
