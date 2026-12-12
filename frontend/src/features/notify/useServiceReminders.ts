import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useRunModel, useTimetable } from '@/features/timetable/useTimetable';
import { useT } from '@/i18n';
import { fmtClock } from '@/lib/fmt';
import { dayTypeOf, dhakaClock, terminalDepartures } from '@/lib/schedule';
import { useSettings } from '@/store/settings';

const DAYS = 3;
const LEAD_MIN = 15;
const ID = (kind: string, d: number) => `svc-${kind}-${d}`;

/**
 * First-train and last-train reminders, set up on the phone for the next few service days (so they arrive with the
 * app closed). They are set again whenever the timetable, the language or the switches change.
 */
export function useServiceReminders() {
  const master = useSettings((s) => s.notifications);
  const first = useSettings((s) => s.notifyTypes.firstTrain);
  const last = useSettings((s) => s.notifyTypes.lastTrain);
  const tt = useTimetable();
  const model = useRunModel();
  const { t, lang } = useT();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let alive = true;
    void (async () => {
      try {
        for (let d = 0; d < DAYS; d++) for (const k of ['first', 'last']) await Notifications.cancelScheduledNotificationAsync(ID(k, d)).catch(() => undefined);
        if (!master || (!first && !last) || !alive) return;
        const nowMs = Date.now();
        const dayStart = nowMs - dhakaClock(nowMs).sec * 1000;
        for (let d = 0; d < DAYS; d++) {
          const midnight = dayStart + d * 86400000;
          const dt = dayTypeOf(tt, midnight + 12 * 3600000);
          const all = (['SB', 'NB'] as const).flatMap((dir) => terminalDepartures(tt, dt, dir).map((x) => ({ dir, sec: x.departSec })));
          if (all.length === 0) continue;
          const firstSec = Math.min(...all.map((x) => x.sec));
          const lastSec = Math.max(...all.map((x) => x.sec));
          const plan = [
            first ? { kind: 'first', sec: firstSec, title: t('svcNotif.firstTitle'), body: t('svcNotif.firstBody', { time: fmtClock(firstSec, lang) }) } : null,
            last ? { kind: 'last', sec: lastSec, title: t('svcNotif.lastTitle'), body: t('svcNotif.lastBody', { time: fmtClock(lastSec, lang) }) } : null,
          ];
          for (const p of plan) {
            if (!p) continue;
            const at = midnight + (p.sec - LEAD_MIN * 60) * 1000;
            if (at <= nowMs) continue;
            await Notifications.scheduleNotificationAsync({
              identifier: ID(p.kind, d),
              content: { title: p.title, body: p.body, data: { url: '/timetable' }, categoryIdentifier: 'service' },
              trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: 'default' },
            });
          }
        }
      } catch {
        // notifications are not available here
      }
    })();
    return () => {
      alive = false;
    };
  }, [master, first, last, tt, model, t, lang]);
}
