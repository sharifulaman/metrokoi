// Turns the surveyed gates in src/data/gates.json into a JOSM/OSM file of station entrances, to add to
// OpenStreetMap by hand (never uploaded by this script).
//   node scripts/export-osm.mjs [out.osm] [--max-acc 20]
// Only gates with approx === false are used (a real survey point). Points worse than --max-acc metres are left out.
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const out = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--max-acc') ?? 'metro-gates.osm';
const maxAcc = Number(args[args.indexOf('--max-acc') + 1]) || 20;

const gates = JSON.parse(readFileSync(new URL('../src/data/gates.json', import.meta.url), 'utf8')).gates;
const stations = JSON.parse(readFileSync(new URL('../src/data/stations.json', import.meta.url), 'utf8')).stations;
const nameEn = Object.fromEntries(stations.map((s) => [s.id, s.nameEn ?? s.name?.en ?? s.id]));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// OSM tag for who may use it (check the wiki before uploading: Key:entrance)
const entrance = (v) => (v === 'exit' ? 'exit' : v === 'entry' ? 'entrance' : 'yes');

let id = -1;
const lines = ["<?xml version='1.0' encoding='UTF-8'?>", "<osm version='0.6' generator='metro-koi export-osm'>"];
const skipped = [];
let used = 0;
for (const g of gates) {
  if (g.approx !== false || g.lat == null || g.lng == null) continue;
  if (g.accuracyM != null && g.accuracyM > maxAcc) {
    skipped.push(`${g.stationId} ${g.gate}: ±${g.accuracyM} m is worse than ${maxAcc} m`);
    continue;
  }
  const tags = {
    railway: 'subway_entrance',
    ref: g.gate,
    name: `${nameEn[g.stationId] ?? g.stationId} Metro Station Gate ${g.gate}`,
    source: 'survey',
  };
  if (g.entryExit) tags.entrance = entrance(g.entryExit);
  if (g.open24h === true) tags.opening_hours = '24/7';
  else if (g.open24h === false && g.openFrom && g.openTo) tags.opening_hours = `${g.openFrom}-${g.openTo}`;
  if (g.surveyedAt) tags['survey:date'] = g.surveyedAt;
  if (g.accuracyM == null) skipped.push(`${g.stationId} ${g.gate}: kept, but its GPS accuracy is not recorded`);
  lines.push(`  <node id='${id--}' action='modify' visible='true' lat='${g.lat}' lon='${g.lng}'>`);
  for (const [k, v] of Object.entries(tags)) lines.push(`    <tag k='${esc(k)}' v='${esc(v)}' />`);
  lines.push('  </node>');
  used++;
}
lines.push('</osm>');
writeFileSync(out, lines.join('\n') + '\n');
console.log(`wrote ${used} entrances to ${out}`);
for (const s of skipped) console.log(' -', s);
if (!used) console.log('no surveyed gates yet (approx=false): run the survey first');
