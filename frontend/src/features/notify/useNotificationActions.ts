import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useT } from '@/i18n';

import { muteNearStation, NOTIFY_ACTION, setupNotificationActions } from './notify';

/**
 * Makes notifications do something: tapping one opens the right screen (the station, the trip, the timetable) and the
 * buttons under it work ("see trains", "gates", "mute for 1 hour"). Also handles a notification that started the app.
 */
export function useNotificationActions() {
  const router = useRouter();
  const { t, lang } = useT();
  const handled = useRef<string | null>(null);

  // button labels follow the app language
  useEffect(() => {
    void setupNotificationActions({
      open: t('notifyAction.open'),
      gates: t('notifyAction.gates'),
      mute: t('notifyAction.mute'),
      openTrip: t('notifyAction.openTrip'),
      openTimetable: t('notifyAction.openTimetable'),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const last = Platform.OS === 'web' ? null : Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!last) return;
    const id = `${last.notification.request.identifier}:${last.actionIdentifier}:${last.notification.date}`;
    if (handled.current === id) return;
    handled.current = id;
    const data = last.notification.request.content.data as { url?: string; stationId?: string } | undefined;
    const action = last.actionIdentifier;
    if (action === NOTIFY_ACTION.mute) return muteNearStation();
    if (action === NOTIFY_ACTION.gates && data?.stationId) return router.push(`/station/${data.stationId}/gates` as never);
    if (data?.url) router.push(data.url as never);
  }, [last, router]);
}
