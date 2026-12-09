// The ride recorder's location source. On a phone it runs as a background task with a foreground-service notice, so a
// recording goes on with the screen off or the app in the background. Every fix is also kept in a small buffer, so a
// recording can be picked up again after the app was closed. On the web it falls back to a normal watcher.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { kvStore } from '@/lib/storage';

export const RECORD_TASK = 'metro-koi-ride-record';

export interface RecFix {
  ts: number;
  lat: number;
  lng: number;
  acc: number | null;
  spd: number | null;
}

const kv = kvStore('metro-koi-recbuf');
const KEY = 'fixes';
const MAX_FIXES = 6000;
const listeners = new Set<(f: RecFix) => void>();
let watcher: Location.LocationSubscription | null = null;

const toFix = (l: Location.LocationObject): RecFix => ({ ts: l.timestamp, lat: l.coords.latitude, lng: l.coords.longitude, acc: l.coords.accuracy, spd: l.coords.speed });

export function readBuffer(): RecFix[] {
  try {
    return JSON.parse(kv.getString(KEY) ?? '[]') as RecFix[];
  } catch {
    return [];
  }
}

export function clearBuffer(): void {
  kv.set(KEY, '[]');
}

/** What the recorder was told (kind, direction, stations, train) so a recording can be picked up after the app closed. */
export function readMeta<T>(): T | null {
  try {
    const t = kv.getString('meta');
    return t ? (JSON.parse(t) as T) : null;
  } catch {
    return null;
  }
}
export function writeMeta(m: unknown): void {
  kv.set('meta', m == null ? '' : JSON.stringify(m));
}

function push(fix: RecFix): void {
  const buf = readBuffer();
  if (buf.length && buf[buf.length - 1].ts >= fix.ts) return;
  buf.push(fix);
  kv.set(KEY, JSON.stringify(buf.slice(-MAX_FIXES)));
  listeners.forEach((cb) => cb(fix));
}

export function subscribeFixes(cb: (f: RecFix) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

const canDefine = (): boolean => {
  if (Platform.OS === 'web') return false;
  try {
    return !TaskManager.isTaskDefined(RECORD_TASK);
  } catch {
    return false;
  }
};

if (canDefine()) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(RECORD_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    for (const l of [...data.locations].sort((a, b) => a.timestamp - b.timestamp)) push(toFix(l));
  });
}

/** Starts the recording source. Returns false when the location permission is refused. */
export async function startRecording(notice: { title: string; body: string }): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return false;
  if (Platform.OS !== 'web') {
    try {
      const bg = await Location.requestBackgroundPermissionsAsync();
      if (bg.granted && (await TaskManager.isAvailableAsync())) {
        await Location.startLocationUpdatesAsync(RECORD_TASK, {
          accuracy: Location.Accuracy.High,
          timeInterval: 3000,
          distanceInterval: 0,
          showsBackgroundLocationIndicator: true,
          foregroundService: { notificationTitle: notice.title, notificationBody: notice.body, killServiceOnDestroy: false },
        });
        return true;
      }
    } catch {
      // no background location here: record with the app open
    }
  }
  watcher?.remove();
  watcher = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 0 }, (l) => push(toFix(l)));
  return true;
}

export async function stopRecording(): Promise<void> {
  watcher?.remove();
  watcher = null;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(RECORD_TASK)) await Location.stopLocationUpdatesAsync(RECORD_TASK);
  } catch {
    // none running
  }
}
