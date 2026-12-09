// How good was the GPS during a recording? Pure.
import type { RideRow } from '../models/recording.ts';

export interface GpsStats {
  fixes: number;
  /** accuracy in metres: best, average, worst */
  minAcc: number | null;
  avgAcc: number | null;
  maxAcc: number | null;
  /** fixes worse than 30 m */
  weak: number;
  /** longest silence between two fixes (s): a dropout */
  maxGapSec: number;
}

export function gpsStats(rows: Pick<RideRow, 'ts' | 'acc'>[]): GpsStats {
  const accs = rows.map((r) => r.acc).filter((a): a is number => a != null);
  let maxGap = 0;
  for (let i = 1; i < rows.length; i++) maxGap = Math.max(maxGap, (rows[i].ts - rows[i - 1].ts) / 1000);
  return {
    fixes: rows.length,
    minAcc: accs.length ? Math.round(Math.min(...accs)) : null,
    avgAcc: accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : null,
    maxAcc: accs.length ? Math.round(Math.max(...accs)) : null,
    weak: accs.filter((a) => a > 30).length,
    maxGapSec: Math.round(maxGap),
  };
}
