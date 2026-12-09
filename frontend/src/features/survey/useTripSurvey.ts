import { useEffect, useRef, useState } from 'react';

import type { MapUser } from '@/components/map';
import line from '@/data/line6.json';
import { stationName, useStations } from '@/features/stations/useStations';
import { useRunModel } from '@/features/timetable/useTimetable';
import { useT } from '@/i18n';
import { snapToLine } from '@/lib/lineGeo';
import { initialTrip, stepTrip, type TripDir, type TripEvent, type TripState } from '@/lib/tripTracker';
import { useSurvey } from '@/store/survey';

import { showNotification } from '../notify/notify';
import { surveyText } from './strings';

const LINE_M = line.properties.lengthM;

export interface TripView {
  /** the phone is on the metro line */
  onLine: boolean;
  dir: TripDir | null;
  /** station id the train is standing at */
  atId: string | null;
  /** station id of the next stop, when moving */
  nextId: string | null;
}

/**
 * Trip survey: while it is on, follows the rider's GPS along the line. When the train stops at a station it
 * (1) logs the real stop (arrive / leave, seconds) for checking the timetable, (2) sends a notification asking which
 * gate to survey and (3) calls `onArrive` so the survey tool can open that station's gates.
 */
export function useTripSurvey(user: MapUser | null, enabled: boolean, onArrive: (stationId: string) => void): TripView {
  const model = useRunModel();
  const { byId } = useStations();
  const { lang } = useT();
  const state = useRef<TripState>(initialTrip());
  const [view, setView] = useState<TripView>({ onLine: false, dir: null, atId: null, nextId: null });
  const arriveCb = useRef(onArrive);
  arriveCb.current = onArrive;

  useEffect(() => {
    if (!enabled) {
      state.current = initialTrip();
      setView({ onLine: false, dir: null, atId: null, nextId: null });
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !user) return;
    const snap = snapToLine(user.lat, user.lng);
    const s = model.chainage[0] + snap.f * LINE_M;
    const r = stepTrip(state.current, { ts: Date.now(), s, offsetM: snap.metres, speed: user.speed ?? null }, model.chainage);
    state.current = r.state;
    const st = r.state;
    const nextIdx = st.dir == null ? null : st.dir === 'SB' ? model.chainage.findIndex((c) => c > s + 1) : (model.chainage.map((c, i) => (c < s - 1 ? i : -1)).filter((i) => i >= 0).pop() ?? -1);
    setView({
      onLine: snap.metres <= 80,
      dir: st.dir,
      atId: st.atIdx != null ? model.stationIds[st.atIdx] : null,
      nextId: nextIdx != null && nextIdx >= 0 ? model.stationIds[nextIdx] : null,
    });
    for (const e of r.events) handle(e);
    // each new fix is one step
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  function handle(e: TripEvent) {
    const id = model.stationIds[e.idx];
    if (e.type === 'arrive') {
      arriveCb.current(id);
      const st = byId[id];
      const s = surveyText(lang);
      void showNotification(s('tripNotifTitle', { name: st ? stationName(st, lang) : id }), s('tripNotifBody'));
    } else if (e.dwellSec >= 8) {
      useSurvey.getState().logStop({ stationId: id, dir: e.dir, arriveTs: e.arriveTs, leaveTs: e.ts, dwellSec: e.dwellSec });
    }
  }

  return view;
}
