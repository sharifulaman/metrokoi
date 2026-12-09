import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { trainSegment } from '@/features/map/useTrains';
import { stationName, useStations } from '@/features/stations/useStations';
import { useRunModel } from '@/features/timetable/useTimetable';
import { useT } from '@/i18n';
import { fmtNum } from '@/lib/fmt';
import { etaToStation } from '@/lib/schedule';
import { useRider } from '@/store/rider';
import { useSettings } from '@/store/settings';

import { clearRideProgress, showRideProgress } from './notify';

const BAR_CELLS = 8;

/** "━━●─────": how far the train is between the two stations. */
function bar(progress: number): string {
  const at = Math.min(BAR_CELLS - 1, Math.round(progress * (BAR_CELLS - 1)));
  return Array.from({ length: BAR_CELLS }, (_, i) => (i === at ? '●' : i < at ? '━' : '─')).join('');
}

/**
 * While the rider is live on a train, one notification (like a navigation app's) shows the trip station to station:
 * "Pallabi → Mirpur-11 · 2 min · 5 stops left". It is updated in place and removed when the ride ends.
 */
export function useRideProgressNotification() {
  const ride = useRider((s) => s.session);
  const on = useSettings((s) => s.notifications && s.notifyTypes.rideProgress);
  const model = useRunModel();
  const { byId } = useStations();
  const { t, lang } = useT();
  const lastKey = useRef<string | null>(null);

  const dir = ride?.direction ?? null;
  const live = on && !!ride && !ride.stopReason && dir != null && ride.lastF != null;
  const s = live ? model.chainage[0] + (ride?.lastF as number) * model.lengthM : null;
  const seg = live && s != null && dir ? trainSegment(model, { s, dir }) : null;
  const toId = seg ? model.stationIds[seg.toIdx] : null;
  const etaSec = seg && s != null && dir && toId ? etaToStation(model, { s, dir }, toId) : null;
  const etaMin = etaSec == null ? null : Math.max(1, Math.round(etaSec / 60));
  const destIdx = ride?.toStationId ? model.stationIds.indexOf(ride.toStationId) : -1;
  const lastIdx = dir === 'SB' ? model.stationIds.length - 1 : 0;
  const endIdx = destIdx >= 0 ? destIdx : lastIdx;
  const left = seg ? Math.abs(endIdx - seg.toIdx) : 0;
  const station = (i: number) => (byId[model.stationIds[i]] ? stationName(byId[model.stationIds[i]], lang) : '');
  const key = seg ? `${seg.fromIdx}>${seg.toIdx}:${seg.atStation ? 'at' : 'go'}:${lang}` : null;
  const progress = seg?.progress ?? 0;

  useEffect(() => {
    if (!seg || !dir || key == null) {
      if (lastKey.current != null) void clearRideProgress();
      lastKey.current = null;
      return;
    }
    // an iPhone has no pinned card: a fresh banner for every update would be spam, so only a new stop updates it
    if (Platform.OS !== 'android' && lastKey.current === key) return;
    lastKey.current = key;
    const title = seg.atStation ? t('rideNotif.at', { name: station(seg.fromIdx) }) : t('rideNotif.toward', { name: station(seg.toIdx) });
    const parts = [
      `${station(seg.fromIdx)} → ${station(seg.toIdx)}`,
      etaMin != null && !seg.atStation ? t('rideNotif.min', { n: fmtNum(etaMin, lang) }) : null,
      left > 0 ? t('rideNotif.left', { n: fmtNum(left, lang) }) : t('rideNotif.last'),
    ].filter(Boolean);
    void showRideProgress(title, `${bar(seg.atStation ? 0 : progress)}\n${parts.join(' · ')}`);
    // the numbers are read at the moment the stop or the minute changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, etaMin]);

  useEffect(() => () => void clearRideProgress(), []);
}

