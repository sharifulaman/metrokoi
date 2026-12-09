import { useCallback, useEffect, useState } from 'react';

import { fetchSurveyStats, submitGate, submitStops, surveyServerOn, type SurveyStats } from '@/lib/surveyApi';
import { useSettings } from '@/store/settings';
import { pointKey, useSurvey } from '@/store/survey';

/**
 * Sends what has not gone yet (gate points and stop times), then reads the counts. Runs when the tool opens and
 * after every save; a phone that is offline just keeps its points and tries again next time.
 */
export function useSurveySync() {
  const deviceId = useSettings((s) => s.deviceId);
  const points = useSurvey((s) => s.points);
  const stops = useSurvey((s) => s.stops);
  const [stats, setStats] = useState<SurveyStats | null>(null);
  const [busy, setBusy] = useState(false);

  const unsent = Object.values(points).filter((p) => p.sentAt == null).length + stops.filter((x) => x.sentAt == null).length;

  const sync = useCallback(async () => {
    if (!surveyServerOn()) return;
    setBusy(true);
    try {
      const st = useSurvey.getState();
      const sentKeys: string[] = [];
      for (const p of Object.values(st.points).filter((x) => x.sentAt == null)) {
        if (await submitGate(p, deviceId)) sentKeys.push(pointKey(p.stationId, p.gate));
      }
      const pending = st.stops.filter((x) => x.sentAt == null).slice(0, 100);
      const stopsOk = pending.length ? await submitStops(pending, deviceId) : true;
      if (sentKeys.length || (stopsOk && pending.length)) st.markSent(sentKeys, stopsOk ? pending.map((x) => x.arriveTs) : [], Date.now());
      setStats(await fetchSurveyStats());
    } finally {
      setBusy(false);
    }
  }, [deviceId]);

  // when the tool opens, and whenever something new is waiting to go
  useEffect(() => {
    void sync();
    // a new unsent count is the trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unsent]);

  return { stats, busy, unsent, sync, serverOn: surveyServerOn() };
}
