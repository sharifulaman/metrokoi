import { View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import line from '@/data/line6.json';
import type { RideRow } from '@/models/recording';
import { useTheme } from '@/theme/useTheme';

const W = 320;
const H = 200;
const PAD = 14;
const COORDS = (line as unknown as { geometry: { coordinates: [number, number][] } }).geometry.coordinates;

/**
 * The ride drawn on the line: the grey line, the recorded path (green = the app thought "on the train", red = it said
 * "not a train", white otherwise) and the stations. A flat drawing, no map tiles.
 */
export function RidePathMap({ rows, stations }: { rows: RideRow[]; stations: { id: string; lat: number; lng: number }[] }) {
  const { c } = useTheme();
  if (rows.length < 2) return null;
  const lats = rows.map((r) => r.lat);
  const lngs = rows.map((r) => r.lng);
  const padDeg = 0.003;
  const minLat = Math.min(...lats) - padDeg;
  const maxLat = Math.max(...lats) + padDeg;
  const minLng = Math.min(...lngs) - padDeg;
  const maxLng = Math.max(...lngs) + padDeg;
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = (maxLng - minLng) * k;
  const spanY = maxLat - minLat;
  const scale = Math.min((W - 2 * PAD) / spanX, (H - 2 * PAD) / spanY);
  const ox = (W - spanX * scale) / 2;
  const oy = (H - spanY * scale) / 2;
  const x = (lng: number) => ox + (lng - minLng) * k * scale;
  const y = (lat: number) => oy + (maxLat - lat) * scale;
  const inBox = (lat: number, lng: number) => lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng;

  const lineSegs: string[] = [];
  let cur: string[] = [];
  for (const [lng, lat] of COORDS) {
    if (inBox(lat, lng)) cur.push(`${x(lng).toFixed(1)},${y(lat).toFixed(1)}`);
    else if (cur.length) {
      lineSegs.push(cur.join(' '));
      cur = [];
    }
  }
  if (cur.length) lineSegs.push(cur.join(' '));

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {lineSegs.map((pts, i) => (
          <Polyline key={i} points={pts} fill="none" stroke={c.trackRail} strokeWidth={3} strokeOpacity={0.6} />
        ))}
        {stations.filter((s) => inBox(s.lat, s.lng)).map((s) => (
          <Circle key={s.id} cx={x(s.lng)} cy={y(s.lat)} r={5} fill={c.surface} stroke={c.ink} strokeWidth={1.5} />
        ))}
        {rows.map((r, i) => (
          <Circle key={i} cx={x(r.lng)} cy={y(r.lat)} r={2.2} fill={r.phase === 'ON_TRAIN' ? c.brand : r.phase === 'REJECTED' ? c.danger : c.ink} fillOpacity={0.9} />
        ))}
      </Svg>
    </View>
  );
}
