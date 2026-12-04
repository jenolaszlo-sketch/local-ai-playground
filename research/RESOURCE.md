# RESOURCE — sizes, memory, CPU, timings (all measured on this workstation)

Workstation: Windows x64, 18 logical cores (`hardwareConcurrency=18`),
`deviceMemory=16 GB` (15.5 GB total RAM, ~3.4 GB free at run time — model workloads
were therefore run **sequentially**, never simultaneously), Chrome 158.0.8127.88,
.NET SDK 10.0.401, Node v24.21.0, Python 3.14.8, PowerShell 5.1 only.

## Download / storage footprint

| Artifact | Size | Where |
|---|---|---|
| Chrome on-device model `weights.bin` (v2025.8.8.1141) | ~4,072 MB | Chrome profile (`OptGuideOnDeviceModel`) — already present, **no redownload** |
| `cactus.js` (engine glue) | 62,247 B | pinned HF, hash-verified |
| `cactus.wasm` (engine) | 1,274,011 B | pinned HF, hash-verified |
| `needle3.cact` (model) | 35,335,380 B (~35 MB) | pinned HF, hash-verified; **never committed** |
| Blazor published `wwwroot` | ~7.5 MB total, of which `dotnet.native.wasm` 2,832 KB, System.Private.CoreLib 1,612 KB; `.gz`/`.br` alongside | publish output (disposable) |

Disk policy: all disposable clones/artifacts/profiles under
`D:\temp\LOCAL-AI-PLAYGROUND-FEAS-01\` (C: 50 GiB sustainable target respected;
D: had 190 GB free). Nothing was written into the canonical repos.

## Memory

- Browser JS heap around Needle: 2 MB → 36 MB after engine init, unchanged after a
  compilation (the 35 MB model lives in the worker's WASM heap) — E-08.
- Needle `peak_ram_mb`: **unavailable in WASM** (garbage negative value, recorded as
  unavailable); **native reports 150.7 MB** for the same t-hotel compilation (E-07).
- Chrome AI: model resident in the profile; prompts ran with ~3.4 GB system RAM free.

## Latency (median-ish measured values)

| Operation | Browser | Native (E-07) |
|---|---|---|
| Chrome `LanguageModel.create` | 7.2 s first, 8 ms–1.06 s after (12.7 s in E-06 run) | — |
| Chrome prompt, corpus item (free text) | ~2.4–4.1 s (mean 3.3 s, config A) | — |
| Chrome prompt, schema-constrained (config B) | 2.4–3.9 s (mean 2.8 s) | — |
| Chrome streaming TTFB / total | 410 ms / 3.48 s (identical final text) | — |
| Needle engine boot (worker + glue + wasm) | ~130 ms | — |
| `cactus_load` (35 MB model) | 75–90 ms | (native load inside client create) |
| `cactus_init` (5 tools) | ~6.2 s | — |
| Needle compile, short tool item (t-hotel @1024) | ~1.2–1.5 s | 465 ms |
| Needle compile, truncated item @1024 | ~19–20 s | ~7.0 s |
| Needle decode throughput | ~57–71 tps (single-threaded WASM) | **165.6 tps** |

## CPU / parallelism

- WASM engine is single-threaded by construction (no pthreads in the glue) → ~3×
  slower than the native library on this 18-core box; on a phone-class device expect
  the WASM numbers.
- All model workloads were run sequentially per the RAM constraint; Chrome AI and
  Needle never ran at the same time.
