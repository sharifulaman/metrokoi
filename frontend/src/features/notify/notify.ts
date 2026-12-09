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

/** Whether a kind of notification is allowed: the master switch and that kind's own switch. */
export function notifyAllowed(type: NotifyType): boolean {
  const st = useSettings.getState();
  return st.notifications && st.notifyTypes[type];
}

/** Shows a notification right now (skipped when that kind is switched off). */
export async function showNotification(title: string, body: string, type?: NotifyType): Promise<void> {
  if (type && !notifyAllowed(type)) return;
  try {
    await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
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
      content: { title, body, sticky: true, autoDismiss: false, priority: Notifications.AndroidNotificationPriority.LOW },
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
