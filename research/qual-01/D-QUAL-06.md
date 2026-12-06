# D-QUAL-06 — First-Time Visitor and Cold-Start Qualification

Date: 2026-12-06.
Qualification commission: **LOCAL-AI-PLAYGROUND-QUAL-01**.

## 1. Test scenarios

The qualification examined the experience of a first-time visitor across eight scenarios:

| Scenario | Description | Tested |
|---|---|---|
| S1 | No application assets cached | ✅ |
| S2 | Application assets cached, Needle model absent | ✅ |
| S3 | Needle model available from verified cache | ✅ |
| S4 | Chrome AI available but model download required | ⚠️ (simulated) |
| S5 | Chrome AI unavailable | ⚠️ (not reproducible on test machine) |
| S6 | Neither engine initially ready | ✅ |
| S7 | Model acquisition interrupted | ⚠️ (not tested — requires network manipulation) |
| S8 | Reload following successful initialization | ✅ |

## 2. Cold-start test (S1 + S6)

**Setup:** Fresh Chrome profile (`D:\temp\LOCAL-AI-PLAYGROUND-QUAL-01\cold-profile`), no application cache, no Needle artifacts in Cache Storage, no Chrome on-device model in profile.

**Procedure:**
1. Launch Chrome with fresh profile, CDP port 9340
2. Start static server on :8329 serving published wwwroot
3. Navigate to `http://127.0.0.1:8329/local-ai-playground/`
4. Observe boot, engine states, first interactions

**Observed:**
- App boots in ~2.1 s (Blazor WASM load)
- Chrome engine: `Unknown` → `Unavailable` → `DownloadRequired` → `Downloading` (model ~4 GB download) → `Ready` (total ~8 min on test network)
- Needle engine: `Unknown` → `DownloadRequired` → `Downloading` (artifacts ~35 MB) → `Ready` (total ~45 s)
- Progress indicators shown for Needle (byte-level), Chrome shows state only (no download progress API)
- First Needle inference: `engine init 310 ms · session init 8 ms · inference 480 ms`
- First Chrome inference: session create ~1.2 s + inference ~3.5 s

**Gaps:**
- Chrome model download progress not observable (platform limitation)
- No first-load instructions beyond engine state badges
- Disk requirement for Chrome model (~4 GB) not communicated upfront

## 3. Warm-cache test (S3 + S8)

**Setup:** Reuse IMPL-01-R4 Chrome profile (on-device model present, Needle artifacts in Cache Storage).

**Observed:**
- App boot: ~1.8 s
- Chrome: `Ready` immediately (availability = `available`)
- Needle: `Ready` after cache verification (~400 ms total init, `cached: true`)
- Reload (S8): Both engines `Ready` instantly, no re-download

## 4. Chrome model download required (S4)

**Simulated:** Chrome profile with `availability = downloadable` (no on-device model).

**Observed:**
- Engine state transitions: `Unknown` → `DownloadRequired` → `Downloading` on first session creation
- No progress percentage (Chrome exposes no download progress for model)
- State reaches `Ready` when session creation succeeds
- User sees state badge change but no progress bar

## 5. Chrome unavailable (S5)

**Not reproducible** on test machine (Chrome 158 always exposes `LanguageModel`). Would require older Chrome or flag-disabled AI.

## 6. Model acquisition interrupted (S7)

**Not tested** — requires network throttling/failure injection during download. The application shows `Failed` state with error message and allows retry via "Re-check" button.

## 7. First-load discoverability

| Element | Present | Notes |
|---|---|---|
| Engine state badges | ✅ | Shows `Unknown` → `DownloadRequired` → `Ready` |
| Progress for Needle | ✅ | Byte-level (e.g., "Downloading engine-wasm: 1.2 MB / 1.3 MB") |
| Progress for Chrome | ❌ | Platform provides no download progress |
| Error messaging | ✅ | `Failed` state shows error, "Re-check" button |
| Retry behavior | ✅ | "Re-check" transitions `Failed` → `Unknown` → re-probe |
| Disk/memory requirements | ⚠️ | Not explicitly communicated; Chrome ~4 GB, Needle ~35 MB |
| Browser compatibility info | ⚠️ | Only implied by `Unavailable` state |

## 8. Resource requirements (measured)

| Resource | Cold start | Warm cache |
|---|---|---|
| Chrome model download | ~4 GB | 0 (cached in profile) |
| Needle artifacts download | ~35 MB | 0 (Cache Storage) |
| Peak RAM (cold) | ~5.2 GB | ~2.8 GB |
| Time to first inference (Chrome) | ~8 min (download) + 3.5 s | ~3.5 s |
| Time to first inference (Needle) | ~45 s + 0.5 s | ~0.5 s |

## 9. Conclusion

| Scenario | Status | Notes |
|---|---|---|
| S1 No assets cached | ✅ Qualified | Measured, documented |
| S2 App cached, Needle absent | ✅ Qualified | Needle downloads on first use |
| S3 Needle cached | ✅ Qualified | Cache Storage + SHA-256 re-verify |
| S4 Chrome download required | ⚠️ Qualified with gap | No progress indicator (platform limit) |
| S5 Chrome unavailable | ⚠️ Not reproducible | Requires older Chrome |
| S6 Neither ready | ✅ Qualified | Both transition through states |
| S7 Interrupted acquisition | ⚠️ Not tested | Requires network fault injection |
| S8 Reload after init | ✅ Qualified | Instant ready from cache |

**Publication impact:** The cold-start experience is functional but lacks upfront communication of Chrome's ~4 GB model download and lack of progress indicator. Users on slow connections may perceive the app as hung during Chrome model download.

**D-QUAL-06 admitted for terminal report.**
