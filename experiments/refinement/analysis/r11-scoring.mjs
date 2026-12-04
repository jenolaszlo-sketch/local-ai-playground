// R-11 scoring — semantic scoring of the refined corpus run (r11-refined-corpus
// results) for configs R-A (Chrome free), R-B (Chrome schema), R-C (Needle).
// Comparators are semantic, not byte-exact. Read-only analysis.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const dir = join(root, 'experiments/refinement/results');
const file = process.argv[2] ?? readdirSync(dir).filter((f) => f.startsWith('r11-refined-corpus-')).sort().pop();
const j = JSON.parse(readFileSync(join(dir, file), 'utf8')).result;

const norm = (s) => String(s).trim().toLowerCase();
function eq(a, b) {
  if (typeof a === 'number' && typeof b === 'string') return a === Number(b);
  if (typeof b === 'number' && typeof a === 'string') return Number(a) === b;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    const sa = [...a].map(norm).sort(), sb = [...b].map(norm).sort();
    return sa.every((x, i) => x === sb[i]);
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    return Object.keys(a).every((k) => k in b && eq(a[k], b[k]));
  }
  return norm(a) === norm(b);
}

function scoreWeather(parsed, expected) {
  if (expected.abstain) return (parsed.countries ?? []).length === 0;
  const countriesOk = eq(parsed.countries ?? [], expected.countries ?? []);
  const unitOk = !expected.unit || norm(parsed.unit) === norm(expected.unit);
  return countriesOk && unitOk;
}

function scoreObject(parsed, expected) {
  // expected fields must be present and equal (subset compare)
  return Object.entries(expected).filter(([k]) => k !== 'tool' && k !== 'missing').every(([k, v]) => k in parsed && eq(parsed[k], v));
}

function scoreToolDecision(parsed, expected) {
  if (expected.tool === 'none') return parsed.tool === 'none';
  if (parsed.tool !== expected.tool) return false;
  if (expected.arguments) return Object.entries(expected.arguments).every(([k, v]) => k in (parsed.arguments ?? {}) && eq(parsed.arguments[k], v));
  return true;
}

function needleCalls(raw) {
  try {
    const e = JSON.parse(raw);
    return { calls: e.function_calls ?? [], suppressed: e.suppressed_calls ?? [], conf: e.confidence ?? null, err: e.error_code ?? null };
  } catch { return { calls: [], suppressed: [], conf: null, err: 'parse-fail' }; }
}

function scoreNeedle(item) {
  const { calls } = needleCalls(item.raw ?? '');
  const exp = item.expected ?? {};
  if (exp.tool === 'none' || exp.abstain) return calls.length === 0;
  if (exp.tool) {
    if (calls.length === 0) return false;
    if (calls[0].name !== exp.tool) return false;
    if (exp.arguments) return Object.entries(exp.arguments).every(([k, v]) => k in (calls[0].arguments ?? {}) && eq(calls[0].arguments[k], v));
    return true;
  }
  // extraction scenarios: expected object must match first call arguments
  if (calls.length === 0) return false;
  return scoreObject(calls[0].arguments ?? {}, exp);
}

const out = { experiment: 'r11-scoring', source: file, at: new Date().toISOString(), configs: {} };
for (const cfg of ['R-A', 'R-B', 'R-C']) {
  const items = j.configs[cfg];
  const rows = items.map((item) => {
    let correct = null, detail = '';
    try {
      if (cfg === 'R-C') {
        correct = scoreNeedle(item);
        detail = correct ? 'match' : `expected ${JSON.stringify(item.expected)} got ${JSON.stringify(needleCalls(item.raw).calls.map(c => [c.name, c.arguments]))}`;
      } else {
        if (!item.text) { correct = false; detail = 'error: ' + (item.error ?? '?'); }
        else {
          let parsed = null;
          try { parsed = JSON.parse(item.text.replace(/```json|```/g, '').trim()); } catch { correct = false; detail = 'not JSON (free text)'; }
          if (parsed) {
            const exp = item.expected ?? {};
            if (exp.abstain) { correct = (parsed.countries ?? []).length === 0 || parsed.tool === 'none'; detail = correct ? 'abstained' : 'did not abstain'; }
            else if (exp.tool) { correct = scoreToolDecision(parsed, exp); detail = `tool=${parsed.tool}`; }
            else if (item.schema === 'weather') { correct = scoreWeather(parsed, exp); detail = JSON.stringify(parsed).slice(0, 120); }
            else { correct = scoreObject(parsed, exp); detail = JSON.stringify(parsed).slice(0, 120); }
          }
        }
      }
    } catch (e) { correct = false; detail = 'scoring error: ' + e.message; }
    return { id: item.id, group: item.group, schema: item.schema, correct, detail, ms: item.ms, conf: item.envelope?.confidence ?? null, rc: item.rc ?? null, err: item.error ?? item.envelope?.error_code ?? null, valid: item.validation?.valid ?? null };
  });
  const byGroup = {};
  for (const r of rows) {
    byGroup[r.group] = byGroup[r.group] ?? { n: 0, correct: 0 };
    byGroup[r.group].n++;
    if (r.correct) byGroup[r.group].correct++;
  }
  out.configs[cfg] = {
    n: rows.length,
    correct: rows.filter((r) => r.correct).length,
    byGroup,
    rows,
  };
  console.log(`${cfg}: ${out.configs[cfg].correct}/${rows.length} correct`, JSON.stringify(byGroup));
}

mkdirSync(join(root, 'experiments/refinement/results'), { recursive: true });
const outFile = join(root, 'experiments/refinement/results', `r11-scoring-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(outFile, JSON.stringify(out, null, 2));
console.log('saved', outFile);
