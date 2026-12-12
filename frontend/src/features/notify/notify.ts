import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { type NotifyType, useSettings } from '@/store/settings';

// Show notifications as a banner even while the app is open (that is when the rider is near a station).
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

if (Platform.OS === 'android') {
  void Notifications.setNotificationChannelAsync('default', { name: 'Metro Koi', importance: Notifications.AndroidImportance.HIGH }).catch(() => undefined);
  // the live trip card on the lock screen: silent, so its updates never pop up or buzz
  void Notifications.setNotificationChannelAsync('ride', { name: 'Live trip', importance: Notifications.AndroidImportance.LOW, enableVibrate: false, showBadge: false }).catch(() => undefined);
}

/** Asks for notification permission (only if it has not been given yet). Returns whether notifications are allowed. */
export async function enableNotifications(): Promise<boolean> {
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** "Mute for 1 hour" on a station notification: no near-station notices until this time (kept for the session only). */
let mutedUntil = 0;
export function muteNearStation(ms = 60 * 60 * 1000): void {
  mutedUntil = Date.now() + ms;
}

/** Whether a kind of notification is allowed: the master switch and that kind's own switch. */
export function notifyAllowed(type: NotifyType): boolean {
  const st = useSettings.getState();
  if (type === 'nearStation' && Date.now() < mutedUntil) return false;
  return st.notifications && st.notifyTypes[type];
}

/** Ids of the action buttons and groups; the response handler (useNotificationActions) acts on them. */
export const NOTIFY_ACTION = { open: 'open', gates: 'gates', mute: 'mute' } as const;
export const NOTIFY_CATEGORY = { station: 'station', ride: 'ride', service: 'service' } as const;

/** What a notification opens when it is tapped, plus an optional group of action buttons under it. */
export interface NotifyExtra {
  /** screen to open (expo-router path) */
  url?: string;
  category?: (typeof NOTIFY_CATEGORY)[keyof typeof NOTIFY_CATEGORY];
  /** station the notification is about (the gates button needs it) */
  stationId?: string;
}

/** Registers the buttons shown under a notification, in the app language. Call again when the language changes. */
export async function setupNotificationActions(label: { open: string; gates: string; mute: string; openTrip: string; openTimetable: string }): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.setNotificationCategoryAsync(NOTIFY_CATEGORY.station, [
      { identifier: NOTIFY_ACTION.open, buttonTitle: label.open, options: { opensAppToForeground: true } },
      { identifier: NOTIFY_ACTION.gates, buttonTitle: label.gates, options: { opensAppToForeground: true } },
      { identifier: NOTIFY_ACTION.mute, buttonTitle: label.mute, options: { opensAppToForeground: false } },
    ]);
    await Notifications.setNotificationCategoryAsync(NOTIFY_CATEGORY.ride, [{ identifier: NOTIFY_ACTION.open, buttonTitle: label.openTrip, options: { opensAppToForeground: true } }]);
    await Notifications.setNotificationCategoryAsync(NOTIFY_CATEGORY.service, [{ identifier: NOTIFY_ACTION.open, buttonTitle: label.openTimetable, options: { opensAppToForeground: true } }]);
  } catch {
    // categories are not available here: notifications still show, just without buttons
  }
}

/** Shows a notification right now (skipped when that kind is switched off). */
export async function showNotification(title: string, body: string, type?: NotifyType, extra?: NotifyExtra): Promise<void> {
  if (type && !notifyAllowed(type)) return;
  try {
    await Notifications.scheduleNotificationAsync({ content: { title, body, data: { url: extra?.url, stationId: extra?.stationId }, ...(extra?.category ? { categoryIdentifier: extra.category } : {}) }, trigger: null });
  } catch {
    // notifications are not available here: nothing to show
  }
}

const RIDE_ID = 'ride-progress';

/**
 * The live trip card, like a navigation app's: one notification that is updated in place while the rider is on a
 * train. Android keeps it pinned on the lock screen (ongoing); iPhones show it as a normal notification, so the
 * caller only updates it when the stop changes.
 */
export async function showRideProgress(title: string, body: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: RIDE_ID,
      content: { title, body, data: { url: '/rider' }, categoryIdentifier: NOTIFY_CATEGORY.ride, sticky: true, autoDismiss: false, priority: Notifications.AndroidNotificationPriority.LOW },
      trigger: Platform.OS === 'android' ? { channelId: 'ride' } : null,
    });
  } catch {
    // notifications are not available here
  }
}

export async function clearRideProgress(): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(RIDE_ID);
  } catch {
    // nothing shown
  }
}
