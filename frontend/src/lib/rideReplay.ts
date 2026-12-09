// Replays a saved ride recording through the ride detector, so a rule change can be checked against old rides
// without anyone riding again. Pure.
import type { RideRow } from '../models/recording.ts';
import { initialRide, stepRide, type RidePhase } from './rideDetector.ts';

export interface ReplayResult {
  phases: RidePhase[];
  finalPhase: RidePhase;
  everOnTrain: boolean;
  /** how many fixes got a different phase than the one recorded */
  changed: number;
}

export function replayRows(rows: RideRow[], stationM: number[]): ReplayResult {
  let st = initialRide(rows[0]?.ts ?? 0);
  const phases: RidePhase[] = [];
  let everOnTrain = false;
  let changed = 0;
  for (const r of rows) {
    st = stepRide(st, { ts: r.ts, s: r.s, offsetM: r.offsetM, speed: Math.max(0, r.spd ?? 0) }, { stationM });
    phases.push(st.phase);
    if (st.phase === 'ON_TRAIN') everOnTrain = true;
    if (st.phase !== r.phase) changed++;
  }
  return { phases, finalPhase: phases[phases.length - 1] ?? 'IDLE', everOnTrain, changed };
}
