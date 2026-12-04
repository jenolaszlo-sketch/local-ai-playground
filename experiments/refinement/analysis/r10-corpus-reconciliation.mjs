// R-10 — reconcile the original 19-case FEAS-01 corpus (e09 four configs).
// Recomputes per-config scored/matched counts and per-item outcomes from the raw
// e09 result file, and checks them against the FEAS-01 terminal-report
// denominators (A 2/14, B 7/17, C 6/17, D 2/17). Read-only analysis.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const e09 = JSON.parse(readFileSync(join(root, 'experiments/results/e09-four-configs-2026-12-04T03-22-25-470Z.json'), 'utf8')).result;

const feasDenominators = { A: [2, 14], B: [7, 17], C: [6, 17], D: [2, 17] };
const out = { experiment: 'r10-corpus-reconciliation', source: 'experiments/results/e09-four-configs-2026-12-04T03-22-25-470Z.json', configs: {} };

for (const cfg of ['A', 'B', 'C', 'D']) {
  const items = e09.configs[cfg];
  const scored = items.filter((i) => i.score && typeof i.score.match === 'boolean');
  const matches = scored.filter((i) => i.score.match);
  const byCategory = {};
  for (const i of items) {
    const c = i.category ?? '?';
    byCategory[c] = byCategory[c] ?? { n: 0, match: 0 };
    byCategory[c].n++;
    if (i.score?.match) byCategory[c].match++;
  }
  const [feasMatches, feasScored] = feasDenominators[cfg];
  out.configs[cfg] = {
    items: items.length,
    scored: scored.length,
    matches: matches.length,
    feasReported: { matches: feasMatches, scored: feasScored },
    matchesFeasReport: matches.length === feasMatches && scored.length === feasScored,
    meanMs: Math.round(items.reduce((a, i) => a + (i.ms ?? 0), 0) / items.length * 10) / 10,
    byCategory,
    mismatches: items.filter((i) => i.score && !i.score.match)
      .map((i) => ({ id: i.id, category: i.category, detail: i.score.detail, actual: i.actual ?? null })),
  };
}

// confidence vs correctness on the Needle configs (raw signal used by R-08)
for (const cfg of ['C', 'D']) {
  const pairs = e09.configs[cfg]
    .filter((i) => i.envelope?.confidence != null && i.score && typeof i.score.match === 'boolean')
    .map((i) => ({ id: i.id, conf: i.envelope.confidence, match: i.score.match, err: i.envelope.error_code ?? null }));
  out.configs[cfg].confidenceMatchPairs = pairs;
}

mkdirSync(join(root, 'experiments/refinement/results'), { recursive: true });
const outFile = join(root, 'experiments/refinement/results', `r10-corpus-reconciliation-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(outFile, JSON.stringify({ experiment: 'r10-corpus-reconciliation', at: new Date().toISOString(), ...out }, null, 2));

for (const cfg of ['A', 'B', 'C', 'D']) {
  const c = out.configs[cfg];
  console.log(`${cfg}: ${c.matches}/${c.scored} matches (FEAS reported ${c.feasReported.matches}/${c.feasReported.scored}) matchFeas=${c.matchesFeasReport} meanMs=${c.meanMs}`);
  for (const [cat, v] of Object.entries(c.byCategory)) console.log(`   ${cat}: ${v.match}/${v.n}`);
}
console.log('saved', outFile);
