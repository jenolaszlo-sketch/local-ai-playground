// Static file server for experiment harness pages, mimicking the constraints of
// ordinary static hosting (e.g. GitHub Pages): correct MIME types, NO custom
// headers (no COOP/COEP), optional repository-style subpath prefix, and a
// /__result endpoint where harness pages POST machine-readable experiment
// results (written to experiments/results/<name>.jsonl).
//
// Usage: node serve.mjs <rootDir> <port> [subpath] [resultsDir]

import { createServer } from 'node:http';
import { readFile, mkdir, appendFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

// Mounts: /artifacts/* is served from ARTIFACTS_DIR (kept outside the repo so
// model weights never enter version control).
const root = process.argv[2];
const port = Number(process.argv[3] ?? 8321);
const subpath = (process.argv[4] ?? '').replace(/\/+$/, '');
const resultsDir = process.argv[5] ?? new URL('../experiments/results', import.meta.url).pathname;
const artifactsDir = process.env.ARTIFACTS_DIR ?? null;
// CACHEABLE=1 mimics long-lived static-host caching for fingerprinted framework files
// and pinned artifacts (used by the cache/offline phase of impl01-smoke.mjs).
const cacheable = process.env.CACHEABLE === '1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.cact': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

await mkdir(resultsDir, { recursive: true });

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    let path = decodeURIComponent(url.pathname);
    if (subpath && path.startsWith(subpath)) path = path.slice(subpath.length) || '/';
    if (path === '/__result' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      const record = JSON.parse(body);
      const name = String(record.experiment ?? 'unknown').replace(/[^a-zA-Z0-9_.-]/g, '_');
      await appendFile(join(resultsDir, `${name}.jsonl`), body + '\n');
      res.writeHead(204).end();
      return;
    }
    if (path === '/' || path === '') path = '/index.html';
    let baseDir = root;
    if (artifactsDir && path.startsWith('/artifacts/')) {
      baseDir = artifactsDir;
      path = path.slice('/artifacts'.length);
    }
    const filePath = normalize(join(baseDir, path));
    if (!filePath.startsWith(normalize(baseDir))) {
      res.writeHead(403).end('forbidden');
      return;
    }
    const data = await readFile(filePath);
    const immutable = cacheable && (path.startsWith('/_framework/') || path.startsWith('/artifacts/'));
    res.writeHead(200, {
      'Content-Type': MIME[extname(filePath)] ?? 'application/octet-stream',
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-store',
    });
    res.end(data);
  } catch (err) {
    res.writeHead(err.code === 'ENOENT' ? 404 : 500).end(String(err.code ?? err));
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`serving ${root} at http://127.0.0.1:${port}${subpath || '/'} (no custom headers)`);
});
