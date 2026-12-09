import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { zustandStorage } from '@/lib/storage';
import type { Gate } from '@/models';
import type { Recording } from '@/models/recording';

export type EntryExit = 'entry' | 'exit' | 'both';
/** `null` = the surveyor did not know: nothing is guessed. */
export type YesNo = boolean | null;

/** One surveyed gate, kept on the phone until it is shared (survey tool, docs plan: gate survey). */
export interface SurveyPoint {
  stationId: string;
  gate: Gate;
  lat: number;
  lng: number;
  accuracyM: number;
  surveyedAt: string;
  entryExit: EntryExit | null;
  hasLift: YesNo;
  hasEscalator: YesNo;
  open24h: YesNo;
  openFrom: string | null;
  openTo: string | null;
  landmark: string | null;
  /** epoch ms the server took this point (absent = not sent yet) */
  sentAt?: number;
}

/** One real stop of a train at a station, logged while the rider had the trip survey on (to check the timetable). */
export interface StopLog {
  stationId: string;
  dir: 'SB' | 'NB' | null;
  arriveTs: number;
  leaveTs: number;
  dwellSec: number;
  sentAt?: number;
}

export const pointKey = (stationId: string, gate: Gate) => `${stationId}:${gate}`;

interface SurveyState {
  points: Record<string, SurveyPoint>;
  /** finished ride recordings (the last few) */
  recordings: Recording[];
  /** real station stops recorded on trips */
  stops: StopLog[];
  /** the trip survey switch (stays on between visits) */
  tripOn: boolean;
  /** the survey tool is shown in More (a release build hides it until it is unlocked) */
  unlocked: boolean;
  save(p: SurveyPoint): void;
  patch(stationId: string, gate: Gate, changes: Partial<SurveyPoint>): void;
  remove(stationId: string, gate: Gate): void;
  clear(): void;
  saveRecording(r: Recording): void;
  markRecordingSent(id: string, at: number): void;
  removeRecording(id: string): void;
  logStop(s: StopLog): void;
  markSent(keys: string[], stopTs: number[], at: number): void;
  clearStops(): void;
  setTripOn(v: boolean): void;
  unlock(): void;
  lock(): void;
}

export const useSurvey = create<SurveyState>()(
  persist(
    (set) => ({
      points: {},
      stops: [],
      recordings: [],
      tripOn: false,
      unlocked: false,
      save: (p) => set((s) => ({ points: { ...s.points, [pointKey(p.stationId, p.gate)]: p } })),
      patch: (stationId, gate, changes) =>
        set((s) => {
          const k = pointKey(stationId, gate);
          return s.points[k] ? { points: { ...s.points, [k]: { ...s.points[k], ...changes, sentAt: undefined } } } : s;
        }),
      remove: (stationId, gate) =>
        set((s) => {
          const { [pointKey(stationId, gate)]: _gone, ...rest } = s.points;
          return { points: rest };
        }),
      clear: () => set({ points: {} }),
      saveRecording: (r) => set((st) => ({ recordings: [r, ...st.recordings.filter((x) => x.id !== r.id)].slice(0, 8) })),
      markRecordingSent: (id, at) => set((st) => ({ recordings: st.recordings.map((x) => (x.id === id ? { ...x, sentAt: at } : x)) })),
      removeRecording: (id) => set((st) => ({ recordings: st.recordings.filter((x) => x.id !== id) })),
      logStop: (stop) => set((s) => ({ stops: [...s.stops, stop].slice(-500) })),
      markSent: (keys, stopTs, at) =>
        set((st) => ({
          points: Object.fromEntries(Object.entries(st.points).map(([k, p]) => [k, keys.includes(k) ? { ...p, sentAt: at } : p])),
          stops: st.stops.map((x) => (stopTs.includes(x.arriveTs) ? { ...x, sentAt: at } : x)),
        })),
      clearStops: () => set({ stops: [] }),
      setTripOn: (tripOn) => set({ tripOn }),
      unlock: () => set({ unlocked: true }),
      lock: () => set({ unlocked: false }),
    }),
    { name: 'survey', version: 1, storage: createJSONStorage(() => zustandStorage('metro-koi-survey')) },
  ),
);
