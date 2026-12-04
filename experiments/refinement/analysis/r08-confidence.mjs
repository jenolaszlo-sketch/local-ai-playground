// R-08 — Needle confidence/outcome semantics. Correlates model-reported
// confidence with actual correctness on the FEAS-01 corpus (e09 configs C/D,
// 19 items each) and labels outcomes at candidate thresholds 0.5 / 0.8 / 0.9
// (the vendored policy minimum is 0.80). Read-only analysis over raw results.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const e09 = JSON.parse(readFileSync(join(root, 'experiments/results/e09-four-configs-2026-12-04T03-22-25-470Z.json'), 'utf8')).result;
const r11files = process.argv[2] ? [process.argv[2]] : [];

function pairsFromE09(cfg) {
  return e09.configs[cfg]
    .filter((i) => i.envelope?.confidence != null && i.score && typeof i.score.match === 'boolean')
    .map((i) => ({ src: `e09-${cfg}`, id: i.id, conf: i.envelope.confidence, correct: i.score.match, truncated: i.envelope.error_code === 'truncated' }));
}

const pairs = [...pairsFromE09('C'), ...pairsFromE09('D')];

// also include refined-corpus Needle runs if a file was passed
const r11extra = [];
for (const f of r11files) {
  const j = JSON.parse(readFileSync(f, 'utf8')).result;
  for (const it of j.configs?.['R-C'] ?? []) {
    if (it.envelope?.confidence != null) r11extra.push({ src: 'r11-R-C', id: it.id, conf: it.envelope.confidence, truncated: it.envelope.error_code === 'truncated' });
  }
}

function stats(ps) {
  const confs = ps.map((p) => p.conf).sort((a, b) => a - b);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return {
    n: ps.length,
    confMin: confs[0], confMax: confs[confs.length - 1], confMean: Math.round(mean(confs) * 10000) / 10000,
    correctMeanConf: Math.round(mean(ps.filter((p) => p.correct).map((p) => p.conf)) * 10000) / 10000 || null,
    incorrectMeanConf: Math.round(mean(ps.filter((p) => !p.correct).map((p) => p.conf)) * 10000) / 10000 || null,
    truncated: ps.filter((p) => p.truncated).length,
  };
}

function thresholdTable(ps, t) {
  const labeled = ps.filter((p) => p.conf >= t);
  const correct = labeled.filter((p) => p.correct).length;
  return {
    threshold: t,
    labeledCount: labeled.length,
    coverage: Math.round((labeled.length / ps.length) * 1000) / 10,
    precisionWhenLabeled: labeled.length ? Math.round((correct / labeled.length) * 1000) / 10 : null,
    correctTotal: ps.filter((p) => p.correct).length,
    n: ps.length,
  };
}

const out = {
  experiment: 'r08-confidence-semantics',
  at: new Date().toISOString(),
  sources: ['experiments/results/e09-four-configs-2026-12-04T03-22-25-470Z.json (configs C, D)', ...r11files],
  policyMinimum: 0.80,
  overall: stats(pairs),
  thresholds: [0.5, 0.8, 0.9].map((t) => thresholdTable(pairs, t)),
  perSource: Object.fromEntries(['e09-C', 'e09-D'].map((s) => [s, stats(pairs.filter((p) => p.src === s))])),
  samples: pairs.slice(0, 50),
};

mkdirSync(join(root, 'experiments/refinement/results'), { recursive: true });
const outFile = join(root, 'experiments/refinement/results', `r08-confidence-semantics-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(outFile, JSON.stringify(out, null, 2));

console.log('n =', out.overall.n, 'conf mean', out.overall.confMean, 'min', out.overall.confMin, 'max', out.overall.confMax);
console.log('correct mean conf:', out.overall.correctMeanConf, ' incorrect mean conf:', out.overall.incorrectMeanConf, ' truncated:', out.overall.truncated);
for (const t of out.thresholds) console.log(`threshold ${t}: labeled ${t.labeledCount}/${t.n} (${t.coverage}%), precision when labeled ${t.precisionWhenLabeled}%`);
console.log('per source:', JSON.stringify(out.perSource));
console.log('saved', outFile);
