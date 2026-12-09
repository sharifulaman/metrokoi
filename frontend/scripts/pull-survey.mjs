// Admin step: fetch the agreed gate points from Supabase and save them as a file for apply-survey.mjs.
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_KEY=... node scripts/pull-survey.mjs [out.json] [--all]
// Only gates that 2+ people surveyed and that agree within 40 m are saved, unless --all. The service key stays in your
// own terminal: never paste it into the app, a chat or a file in the repo.
import { writeFileSync } from 'node:fs';

const url = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_KEY ?? '';
if (!url || !key) {
  console.error('set SUPABASE_URL and SUPABASE_SERVICE_KEY in your terminal first');
  process.exit(1);
}
const args = process.argv.slice(2);
const all = args.includes('--all');
const out = args.find((a) => !a.startsWith('--')) ?? 'gates-consensus.json';

const res = await fetch(`${url}/rest/v1/rpc/survey_consensus`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
  body: '{}',
});
if (!res.ok) {
  console.error('server answered', res.status, await res.text());
  process.exit(1);
}
const rows = await res.json();
console.log('stationId        gate  people  spread  ok   point');
for (const r of rows) console.log(`${r.stationId.padEnd(16)} ${r.gate}     ${String(r.people).padStart(3)}    ${String(r.spreadM).padStart(4)} m  ${r.ok ? 'yes' : 'NO '}  ${r.lat?.toFixed(6)}, ${r.lng?.toFixed(6)} (±${r.accuracyM} m)`);
const keep = rows.filter((r) => all || r.ok).map((r) => ({ stationId: r.stationId, gate: r.gate, lat: r.lat, lng: r.lng, accuracyM: r.accuracyM, surveyedAt: r.surveyedAt, entryExit: r.entryExit, hasLift: r.hasLift, hasEscalator: r.hasEscalator, open24h: r.open24h }));
writeFileSync(out, JSON.stringify(keep, null, 1));
console.log(`\nsaved ${keep.length} of ${rows.length} gates to ${out}. Next: node scripts/apply-survey.mjs ${out}`);
