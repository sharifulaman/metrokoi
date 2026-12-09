// Trip survey tracker (pure): from the GPS fixes of a rider on the metro, finds when the train stops at a station and
// when it leaves, so the app can prompt a gate survey and log the real stop length. Chainage `s` is metres from
// Uttara North, `offsetM` the distance from the line.

export type TripDir = 'SB' | 'NB';

export interface TripFix {
  ts: number;
  s: number;
  offsetM: number;
  /** m/s; null when the phone cannot tell */
  speed: number | null;
}

export interface TripState {
  dir: TripDir | null;
  /** chainage where the direction was last measured */
  anchorS: number | null;
  /** station index the train is standing at */
  atIdx: number | null;
  arriveTs: number | null;
  /** the train has moved at vehicle speed since its last stop: a walker under the line never counts */
  fastSeen: boolean;
}

export type TripEvent = { type: 'arrive'; idx: number; ts: number; dir: TripDir | null } | { type: 'leave'; idx: number; ts: number; arriveTs: number; dwellSec: number; dir: TripDir | null };

/** within this many metres of a station, slow, the train is "at" it */
export const AT_M = 70;
/** this far from the station it has left */
export const LEFT_M = 150;
/** further than this from the line the rider is not on it */
export const ON_LINE_M = 80;
/** m/s that only a vehicle reaches (18 km/h) */
export const FAST_MPS = 5;
/** m/s below which a vehicle counts as stopped */
export const STOPPED_MPS = 1.5;

export const initialTrip = (): TripState => ({ dir: null, anchorS: null, atIdx: null, arriveTs: null, fastSeen: false });

export function stepTrip(state: TripState, fix: TripFix, stationM: number[]): { state: TripState; events: TripEvent[] } {
  const events: TripEvent[] = [];
  let next: TripState = { ...state };
  const onLine = fix.offsetM <= ON_LINE_M;

  if (!onLine) {
    // off the line: whatever stop was open is over, and the direction is forgotten
    if (state.atIdx != null && state.arriveTs != null) events.push({ type: 'leave', idx: state.atIdx, ts: fix.ts, arriveTs: state.arriveTs, dwellSec: Math.round((fix.ts - state.arriveTs) / 1000), dir: state.dir });
    return { state: initialTrip(), events };
  }

  if (fix.speed != null && fix.speed >= FAST_MPS) next.fastSeen = true;

  // direction from the way it has moved (30 m is enough to tell, and ignores GPS jitter)
  if (next.anchorS == null) next.anchorS = fix.s;
  else if (Math.abs(fix.s - next.anchorS) >= 30) {
    next.dir = fix.s > next.anchorS ? 'SB' : 'NB';
    next.anchorS = fix.s;
  }

  let nearest = 0;
  for (let i = 1; i < stationM.length; i++) if (Math.abs(stationM[i] - fix.s) < Math.abs(stationM[nearest] - fix.s)) nearest = i;
  const dist = Math.abs(stationM[nearest] - fix.s);

  if (next.atIdx == null) {
    const stopped = fix.speed == null || fix.speed <= STOPPED_MPS;
    if (next.fastSeen && dist <= AT_M && stopped) {
      next = { ...next, atIdx: nearest, arriveTs: fix.ts, fastSeen: false };
      events.push({ type: 'arrive', idx: nearest, ts: fix.ts, dir: next.dir });
    }
  } else if (Math.abs(stationM[next.atIdx] - fix.s) > LEFT_M) {
    events.push({ type: 'leave', idx: next.atIdx, ts: fix.ts, arriveTs: next.arriveTs ?? fix.ts, dwellSec: Math.round((fix.ts - (next.arriveTs ?? fix.ts)) / 1000), dir: next.dir });
    next = { ...next, atIdx: null, arriveTs: null };
  }
  return { state: next, events };
}
