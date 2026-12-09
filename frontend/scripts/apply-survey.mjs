// Merges a shared gate survey (JSON from the app's survey tool) into src/data/gates.json.
//   node scripts/apply-survey.mjs path/to/gates-survey.json [--write]
// Without --write it only prints what would change.
import { readFileSync, writeFileSync } from 'node:fs';

const [, , file, flag] = process.argv;
if (!file) {
  console.error('usage: node scripts/apply-survey.mjs <survey.json> [--write]');
  process.exit(1);
}
const target = new URL('../src/data/gates.json', import.meta.url);
const gates = JSON.parse(readFileSync(target, 'utf8'));
const survey = JSON.parse(readFileSync(file, 'utf8'));
if (!Array.isArray(survey)) throw new Error('the survey file must be a JSON array');

let changed = 0;
for (const p of survey) {
  if (typeof p.lat !== 'number' || typeof p.lng !== 'number' || !p.stationId || !p.gate) {
    console.warn('skipped (bad entry):', JSON.stringify(p).slice(0, 80));
    continue;
  }
  const g = gates.gates.find((x) => x.stationId === p.stationId && x.gate === p.gate);
  if (!g) {
    console.warn(`skipped: no ${p.stationId} gate ${p.gate} in gates.json`);
    continue;
  }
  // a better (smaller ±m) point already in the file is kept
  if (g.approx === false && g.accuracyM != null && p.accuracyM != null && g.accuracyM < p.accuracyM) {
    console.log(`kept existing ${p.stationId} ${p.gate} (±${g.accuracyM} m beats ±${p.accuracyM} m)`);
    continue;
  }
  console.log(`${p.stationId} ${p.gate}: ${g.lat},${g.lng} -> ${p.lat},${p.lng} (±${p.accuracyM} m)${p.landmark ? ` landmark "${p.landmark}"` : ''}`);
  Object.assign(g, {
    lat: p.lat,
    lng: p.lng,
    approx: false,
    accuracyM: p.accuracyM ?? null,
    surveyedAt: p.surveyedAt ?? null,
    entryExit: p.entryExit ?? null,
    hasLift: p.hasLift ?? g.hasLift,
    hasEscalator: p.hasEscalator ?? g.hasEscalator,
    open24h: p.open24h ?? null,
    openFrom: p.openFrom ?? g.openFrom,
    openTo: p.openTo ?? g.openTo,
  });
  changed++;
}
if (flag === '--write') {
  writeFileSync(target, JSON.stringify(gates, null, 2) + '\n');
  console.log(`wrote ${changed} gate(s) to src/data/gates.json`);
} else {
  console.log(`${changed} gate(s) would change. Add --write to save.`);
}
