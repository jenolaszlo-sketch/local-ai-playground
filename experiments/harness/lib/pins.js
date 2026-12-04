// Pinned artifact provenance for CactusNeedleSharp 0.3.0 (Needle 3).
// Source of truth: canonical repo CactusNeedleSharp @ a6be373,
// src/CactusNeedleSharp/Artifacts/HuggingFaceNeedleArtifactProvider.cs and
// docs/cactus-native-4.1.4-manifest.json (manifest sha256
// ab948753f08e54d2b24dd04830dcb984885524ab3bd1e9da3bf207276ab62eb6).
// Upstream license: Apache-2.0 (Cactus-Compute/cactus, Cactus-Compute/needle3).

const ENGINE_REV = 'f4ab2741203a282c6e7b89983de2b5e5b2e805a8';
const MODEL_REV = 'd6c7d6a2e9655505e0f8e23339356dd1705900eb';
const HF = 'https://huggingface.co';

export const PINS = {
  engine: {
    name: 'Cactus',
    version: '4.1.4',
    repository: 'Cactus-Compute/cactus',
    revision: ENGINE_REV,
    license: 'Apache-2.0',
    wasm: {
      js: {
        local: '/artifacts/wasm-4.1.4/cactus.js',
        remote: `${HF}/Cactus-Compute/cactus/resolve/${ENGINE_REV}/releases/4.1.4/wasm/cactus.js`,
        size: 62247,
        sha256: '707341e44776ab0eb8dfc8f6a579ed5ac41e2ffc6419a18012f61619a6dfc70c',
      },
      wasm: {
        local: '/artifacts/wasm-4.1.4/cactus.wasm',
        remote: `${HF}/Cactus-Compute/cactus/resolve/${ENGINE_REV}/releases/4.1.4/wasm/cactus.wasm`,
        size: 1274011,
        sha256: 'fae56a5aae883224e8b196d2bc2fcd6ba1db5347ed2fcfd733f545775c7d3be0',
      },
      header: {
        local: '/artifacts/wasm-4.1.4/cactus.h',
        remote: `${HF}/Cactus-Compute/cactus/resolve/${ENGINE_REV}/releases/4.1.4/wasm/cactus.h`,
        size: 1721,
        sha256: '9be7eb25b1d89180495d04a0d2c27053f282dac85add50cacc48d73302819d9d',
      },
    },
  },
  model: {
    name: 'needle3.cact',
    version: 'needle3 @ ' + MODEL_REV,
    repository: 'Cactus-Compute/needle3',
    revision: MODEL_REV,
    license: 'Apache-2.0',
    local: '/artifacts/model/needle3.cact',
    remote: `${HF}/Cactus-Compute/needle3/resolve/${MODEL_REV}/needle3.cact`,
    size: 35335380,
    sha256: 'c9d915eca282ed42d1a09b143b592adb4cc6744ffe2d294adf5cfc5548170c38',
  },
};

export async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Fetches an artifact from the local static server first (offline-capable),
// falling back to the pinned Hugging Face URL, and verifies size + SHA-256
// against the pins above. Returns { bytes, source, sha256, size, verified }.
// When cacheName is given, a Cache Storage entry for the URL is tried first
// (E-10 offline phase); cached bytes are still hash-verified before use.
export async function fetchVerifiedArtifact(spec, { allowRemote = true, cacheName = null } = {}) {
  const errors = [];
  const verify = async (bytes, source) => {
    const sha256 = await sha256Hex(bytes);
    const verified = bytes.length === spec.size && sha256 === spec.sha256;
    if (!verified) errors.push(`${source}: size=${bytes.length}/${spec.size} sha256=${sha256} MISMATCH`);
    else return { bytes, source, sha256, size: bytes.length, verified };
    return null;
  };
  if (cacheName && typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(cacheName);
      const hit = await cache.match(spec.local);
      if (hit) {
        const bytes = new Uint8Array(await hit.arrayBuffer());
        const ok = await verify(bytes, `cache:${spec.local}`);
        if (ok) return ok;
      } else {
        errors.push(`cache:${spec.local}: no entry`);
      }
    } catch (err) {
      errors.push(`cache:${spec.local}: ${err.message}`);
    }
  }
  for (const url of [spec.local, ...(allowRemote ? [spec.remote] : [])]) {
    if (!url) continue;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const ok = await verify(bytes, url);
      if (ok) return ok;
    } catch (err) {
      errors.push(`${url}: ${err.message}`);
    }
  }
  throw new Error(`Artifact verification failed for ${spec.local}: ${errors.join('; ')}`);
}
