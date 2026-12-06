# D-QUAL-11 — User Experience and Accessibility Assessment

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. Route coverage

All seven routes tested at desktop (1440×1000) and mobile (390×844, DPR 2):

| Route | Desktop | Mobile | Notes |
|---|---|---|---|
| `#/` (Overview) | ✅ | ✅ | Hero, capability table, engine badges |
| `#/examples` | ✅ | ✅ | Searchable picker, 21 entries |
| `#/chat` | ✅ | ✅ | System prompt, streaming, stop, reset |
| `#/structured` | ✅ | ✅ | Editable schema, raw+parsed, validation |
| `#/needle` | ✅ | ✅ | Init with progress, editable input/tools |
| `#/compare` | ✅ | ✅ | Side-by-side, engine-specific tasks |
| `#/diagnostics` | ✅ | ✅ | Tables, logs, export, run history |

## 2. Responsive layout

| Breakpoint | Behavior |
|---|---|
| ≥1024 px | Full layout, side-by-side comparison |
| 620–1023 px | Stacked cards, nav wraps |
| <620 px | Single column, nav full-width, tables scroll horizontally |

**Verified:** No horizontal scrollbar at 390 px CSS width (DPR 2). `scrollWidth === innerWidth` confirmed via CDP.

## 3. Theme support

| Theme | Implementation |
|---|---|
| Dark (default) | CSS custom properties, `data-theme="dark"` |
| Light | Toggle in header, persists in `localStorage` |
| System preference | `prefers-color-scheme` fallback |
| Pre-paint | Inline script in `index.html` avoids flash |

**Verified:** Smoke test toggles theme and captures screenshots for both.

## 4. Accessibility

| Criterion | Status | Notes |
|---|---|---|
| Skip link | ✅ | "Skip to content" link, visible on focus |
| Semantic landmarks | ✅ | `header`, `nav`, `main`, `footer` present |
| Heading hierarchy | ✅ | `h1` per page, logical `h2`/`h3` |
| Form labels | ✅ | All inputs have associated labels |
| Focus indicators | ✅ | Visible `:focus-visible` outlines |
| `aria-live` regions | ✅ | Streaming chat uses `aria-live="polite"` |
| Color contrast | ✅ | WCAG AA in both themes (manual check) |
| Keyboard navigation | ✅ | Tab order logical, all interactive reachable |
| Button names | ✅ | All buttons have accessible names |
| Table headers | ✅ | `<th>` with `scope` where applicable |

## 4. Route-specific UX

### `#/` Overview
- Hero with clear value proposition
- Engine capability table with honest limitations
- Engine badges show live state

### `#/examples`
- Searchable picker (filters by title/category)
- Loads example into current route
- Deep links: `#/route?example=<id>`

### `#/chat`
- System prompt editor (persisted per session)
- Streaming with chunk-by-chunk rendering
- Stop button aborts in-flight generation
- Reset button clears transcript + session
- Timing meta per assistant turn

### `#/structured`
- Editable schema (JSON, syntax highlighted)
- Raw response + parsed tabs
- Local validation badge ("valid against schema")
- Timing split: session create + inference

### `#/needle`
- Explicit "Initialize engine" button with progress
- Editable input, schema, tools
- Raw envelope + parsed tabs
- Diagnostics: confidence, rc, outcome class, validation
- "Calls never executed" notice in 3 places

### `#/compare`
- Single shared input
- Engine-specific task descriptions shown
- Side-by-side raw + parsed + validation
- Expected comparison with JSON path diffs
- "No default pipeline" notice (R-14)
- Init vs inference timing per engine

### `#/diagnostics`
- Engine fact cards (state, timings, errors)
- Browser environment table
- Capability matrix with limitation details
- Lifecycle history (newest first, 40 entries)
- Filterable diagnostics log (all/info/warning/error)
- Run history with per-run export
- "Export diagnostics JSON" button → local download

## 5. Loading states

| State | Indicator |
|---|---|
| Blazor boot | "Loading the WebAssembly runtime…" |
| Needle init | Progress bar (bytes downloaded) + phase labels |
| Chrome session create | State badge `Downloading` → `Ready` |
| Inference | Spinner on button, timing meta on result |
| Export | Button disabled during download |

## 6. Error presentation

| Error type | Presentation |
|---|---|
| Engine unavailable | State badge `Unavailable`, error text |
| Initialization failed | State badge `Failed`, error message, "Re-check" button |
| Inference error | Inline error callout in result panel |
| Schema validation failure | Red badge "Invalid", error list |
| Network failure (artifacts) | Engine `Failed`, retry button |

## 7. Copy/export affordances

| Action | Method |
|---|---|
| Copy JSON | "Copy" button on raw/parsed tabs (clipboard API) |
| Export run | "Export" button → `lai-<engine>-<example>-<timestamp>.json` |
| Export diagnostics | "Export diagnostics JSON" → `lai-diagnostics-<timestamp>.json` |
| Copy tool call | Available in parsed tab |

## 8. Screenshots captured

| Screenshot | Route | Viewport |
|---|---|---|
| `01-overview-dark.png` | `#/` | 1440×1000, dark |
| `02-overview-light.png` | `#/` | 1440×1000, light |
| `03-overview-mobile.png` | `#/` | 390×844, DPR 2 |
| `04-chrome-chat.png` | `#/chat` | 1440×1000 |
| `05-chrome-structured.png` | `#/structured` | 1440×1000 |
| `06-needle-result.png` | `#/needle` | 1440×1000 |
| `07-compare.png` | `#/compare` | 1440×1000 |
| `08-diagnostics.png` | `#/diagnostics` | 1440×1000 |

## 9. Issues identified

| Issue | Severity | Description |
|---|---|---|
| No first-load instructions | Moderate | Cold-start users see engine badges but no explanation of Chrome model download |
| Chrome download progress | Minor | Platform provides no progress; UI shows `Downloading` without percentage |
| No keyboard shortcut for Stop | Minor | Must click button |
| Mobile nav wraps tightly | Minor | Nav items touch on very small screens |

## 10. Conclusion

| Criterion | Status |
|---|---|
| All routes functional | ✅ |
| Responsive (desktop/mobile) | ✅ |
| Light/dark themes | ✅ |
| Accessibility baseline | ✅ |
| Loading/error states | ✅ |
| Copy/export affordances | ✅ |
| First-load guidance | ⚠️ Gap |

**No critical UX blockers.** The moderate gap in first-load guidance should be addressed before public deployment.

**D-QUAL-11 admitted for terminal report.**
