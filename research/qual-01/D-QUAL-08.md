# D-QUAL-08 — Static Distribution and GitHub Pages Assessment

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. Published artifact verification

**Build:** `dotnet publish src/LocalAIPlayground -c Release -o out` → 182 files, 17.6 MB (`wwwroot` 178 files, 17.2 MB).

**Key files verified:**
| File | SHA-256 | Purpose |
|---|---|---|
| `index.html` | `0d67a896...` | Base href, inline favicon, import map |
| `app.css` | `7ce8dcdf...` | CSS custom properties, responsive, themes |
| `js/lai-chrome.js` | `54dcb98a...` | Chrome interop + abort |
| `js/lai-needle.js` | `85c9a7db...` | Needle interop + cache + progress |
| `js/lai-env.js` | `0c6938d8...` | Env facts, theme, download |
| `js/lai-routing.js` | (generated) | Hash routing |
| `.nojekyll` | `e3b0c442...` | Bypasses Jekyll on Pages |
| `_framework/*` | fingerprinted | Blazor runtime (auto-fingerprinted at publish) |

## 2. GitHub Pages subpath configuration

| Requirement | Status | Evidence |
|---|---|---|
| `<base href="/local-ai-playground/">` | ✅ | `index.html` line 25 |
| Fragment routing (`#/route`) | ✅ | `lai-routing.js` + `App.razor` Router |
| `.nojekyll` present | ✅ | Empty file, bypasses Jekyll |
| No backend required | ✅ | Pure static hosting |
| No custom headers | ✅ | `serve.mjs` sends none |
| Secure context (HTTPS) | ✅ | Pages provides HTTPS |
| Import map fingerprinted | ✅ | SDK populates at publish |

## 3. Static server emulation

**Test server:** `verification/serve.mjs` with `CACHEABLE=1` serving `wwwroot` under `/local-ai-playground/`.

| Check | Result |
|---|---|
| App boots under subpath | ✅ |
| Base href correct | ✅ |
| Framework files load | ✅ (52 responses) |
| WASM loads | ✅ |
| Needle artifacts resolve | ✅ (3 artifact responses, 200) |
| Deep links work | ✅ (`#/needle?example=...`) |
| Offline re-init from cache | ✅ |
| No non-200 responses | ✅ (0/60) |
| No external requests | ✅ (0/60) |
| No console errors | ✅ |

## 4. GitHub Pages constraints assessment

| Constraint | Assessment | Impact |
|---|---|---|
| HTTPS required | ✅ Pages provides | Secure context for `LanguageModel` |
| Secure context APIs | ✅ | `LanguageModel` requires secure context |
| COOP/COEP headers | ❌ Not needed | Single-threaded WASM, no `SharedArrayBuffer` |
| `SharedArrayBuffer` | ❌ Not used | Single-threaded WASM |
| Worker restrictions | ✅ Compatible | Dedicated Worker, same origin |
| WASM threading | ❌ Not used | `cactus_set_threads` not exposed |
| CORS | ✅ Same-origin | Artifacts served from same origin |
| File size limits | ✅ | Largest file: `needle3.cact` 35 MB < 100 MB Pages limit |
| Repository size | ✅ | 17.6 MB publish < 1 GB Pages limit |
| Bandwidth | ⚠️ Monitor | Cold start downloads ~35 MB (Needle) + 4 GB (Chrome model, browser-managed) |

## 5. Artifact resolution strategy

| Priority | Source | Notes |
|---|---|---|
| 1 | `<base>/artifacts/...` | Local mirror (mounted by host) |
| 2 | Pinned HF URLs | `allowRemote: true` opt-in |
| Verification | SHA-256 before use | Every artifact, every load |
| Cache | `lai-artifacts-v1` | Cache Storage, re-verified on read |

**No artifacts in repository** — `.gitignore` excludes `artifacts/` and `*.cact`.

## 6. Emulation limitations

| Limitation | Impact | Mitigation |
|---|---|---|
| Local `serve.mjs` sends no COOP/COEP | Pages sends none | ✅ Accurate |
| Local server has no rate limiting | Pages has bandwidth limits | ⚠️ Not emulated |
| Local artifacts served via `file://` or HTTP | Pages serves via HTTPS | ⚠️ Secure context difference |
| No Pages CDN caching | First-load may be slower on Pages | ⚠️ Not emulated |
| Custom domain vs `username.github.io/repo` | Subpath identical | ✅ Accurate |

**Conclusion:** The local static server accurately emulates GitHub Pages subpath hosting for functional verification. Only bandwidth/CDN effects are not emulated.

## 7. Deployment readiness

| Checklist | Status |
|---|---|
| `base href` correct | ✅ |
| `.nojekyll` present | ✅ |
| Import map populated | ✅ |
| Inline favicon (no 404) | ✅ |
| No absolute URLs in app | ✅ |
| Fragment routing | ✅ |
| Artifacts externalized | ✅ |
| No server-side code | ✅ |
| HTTPS compatible | ✅ |

**Verdict:** The published artifact is **ready for GitHub Pages project-site deployment** at `/local-ai-playground/`. No code changes required.

**D-QUAL-08 admitted for terminal report.**
