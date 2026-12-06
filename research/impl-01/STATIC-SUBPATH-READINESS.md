# STATIC-SUBPATH-READINESS — GitHub Pages project-site hosting (§11)

Target: the published `wwwroot` is served by a **plain static host** (GitHub Pages
project site) under the subpath `/local-ai-playground/`, with **no backend and no
special HTTP headers**.

## Configuration

| Item | Value | Where |
|---|---|---|
| base href | `/local-ai-playground/` | `wwwroot/index.html` |
| routing | fragment routing (`#/chat`, `#/examples`, `#/structured`, `#/needle`, `#/compare`, `#/diagnostics`) | `wwwroot/js/lai-routing.js`, `App.razor` |
| Pages bypass | `wwwroot/.nojekyll` (empty file, sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`) | keeps `_framework/` assets verbatim |
| favicon | inline `data:image/svg+xml` URI — no extra request, no 404 | `wwwroot/index.html` |
| import map | empty placeholder in the source, filled by the .NET 10 SDK at publish time with the fingerprinted `_framework` mappings | `wwwroot/index.html` |
| theme | inline pre-paint script, no flash of the wrong theme | `wwwroot/index.html` |
| headers | **none required** — no COOP/COEP (single-threaded WASM), no CSP, no service worker | — |
| backend | **none** — all inference happens in the browser | — |

`verification/serve.mjs` is the reference static host used for verification. It serves
the `wwwroot` under a chosen subpath, can mount a local artifacts directory at
`<base>/artifacts/…`, and (with `CACHEABLE=1`) sets ordinary cache headers for the
immutable `_framework` files. It sends **no custom headers** — the same conditions a
GitHub Pages project site imposes.

## Artifact resolution

The Needle engine (`cactus.js`, `cactus.wasm`, `needle3.cact`) is **not** part of the
published site. At runtime the browser resolves it in this order:

1. `<base>/artifacts/…` — a directory mounted next to the published site (used by the
   local verification host and by any self-hosted mirror);
2. the pinned upstream URLs, if the user allows remote fetches
   (`allowRemote: true` is the explicit opt-in).

Every artifact is verified against a pinned SHA-256 **before** it is used
(`NeedlePins.cs` / `lai-needle.js`), and the verified digest plus byte length are
shown in the UI provenance block and in the diagnostics export.

| Artifact | Bytes | SHA-256 |
|---|---|---|
| `cactus.js` (Cactus 4.1.4 WASM loader) | 62,247 | `707341e44776ab0eb8dfc8f6a579ed5ac41e2ffc6419a18012f61619a6dfc70c` |
| `cactus.wasm` | 1,274,011 | `fae56a5aae883224e8b196d2bc2fcd6ba1db5347ed2fcfd733f545775c7d3be0` |
| `needle3.cact` (Needle 3 weights) | 35,335,380 | `c9d915eca282ed42d1a09b143b592adb4cc6744ffe2d294adf5cfc5548170c38` |

Model weights are never committed (`.gitignore` excludes `artifacts/` and `*.cact`).

## Offline behaviour

After a successful initialisation the artifacts are stored in Cache Storage under
`lai-artifacts-v1`. On the next visit they are read from the cache and **re-verified**
by digest; if the verification fails, the artifact is re-fetched instead of being
trusted. With the network emulated offline the engine still boots and still infers
(this was asserted in the material run: `offline.init.cached === true` and
`offline.complete.ok === true`).

## Verified in the material run (R4)

| Check | Result |
|---|---|
| app boots under `/local-ai-playground/` | ✅ `boots under /local-ai-playground/` |
| `base href` | ✅ exactly `/local-ai-playground/` |
| network responses | 60 total |
| non-200 responses | ✅ 0 |
| requests outside the app origin | ✅ 0 |
| framework responses | 52 |
| artifact responses | 3 (`/artifacts/wasm-4.1.4/cactus.js`, `/artifacts/wasm-4.1.4/cactus.wasm`, `/artifacts/model/needle3.cact`, all 200) |
| console errors | ✅ 0 |
| deep links (`#/needle?example=extract-invoice`) | ✅ restored the example |
| offline re-initialisation | ✅ from cache, digests re-verified, inference succeeded |

## Publish size

| Item | Files | Bytes |
|---|---|---|
| whole publish output | 182 | 17,643,669 |
| `wwwroot` | 178 | 17,161,564 |

Most of it is the .NET 10 Blazor runtime (`_framework/`, fingerprinted). The
application's own code is a few tens of kilobytes; the model weights are the only
large runtime dependency and they are not part of the site.

## Deployment status

**Not deployed.** The commission explicitly excludes deployment: no remote was
created, nothing was pushed, no GitHub Pages site was configured and no tag was
created. What is proven here is *readiness*: the published output works when it is
served by a plain static host under the project subpath.
