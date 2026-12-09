import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';

/** seconds of fixes averaged for one gate */
export const SURVEY_SEC = 30;
/** a fix this good (m) lets the rider finish early once they have waited a little */
export const GOOD_ACCURACY_M = 10;
export const MIN_SEC = 10;

export interface Averaged {
  lat: number;
  lng: number;
  accuracyM: number;
  fixes: number;
}

type Phase = 'idle' | 'recording';

/** Keep the better half of the fixes, weighted by 1/accuracy². */
export function averageFixes(fixes: Location.LocationObject[]): Averaged | null {
  const good = fixes
    .filter((f) => f.coords.accuracy != null)
    .sort((a, b) => (a.coords.accuracy ?? 99) - (b.coords.accuracy ?? 99))
    .slice(0, Math.max(1, Math.ceil(fixes.length / 2)));
  if (!good.length) return null;
  const w = good.map((f) => 1 / Math.max(1, f.coords.accuracy ?? 99) ** 2);
  const sw = w.reduce((a, b) => a + b, 0);
  return {
    lat: +(good.reduce((a, f, i) => a + f.coords.latitude * w[i], 0) / sw).toFixed(7),
    lng: +(good.reduce((a, f, i) => a + f.coords.longitude * w[i], 0) / sw).toFixed(7),
    accuracyM: Math.round(Math.min(...good.map((f) => f.coords.accuracy ?? 99))),
    fixes: fixes.length,
  };
}

/**
 * One gate recording: counts up to SURVEY_SEC seconds, shows the live GPS accuracy, can be finished early (any time
 * after MIN_SEC) or cancelled. `result` holds the averaged point until the surveyor accepts or discards it.
 */
export function useGateRecorder() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [result, setResult] = useState<Averaged | null>(null);
  const [denied, setDenied] = useState(false);
  const fixes = useRef<Location.LocationObject[]>([]);
  const sub = useRef<Location.LocationSubscription | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopSources = useCallback(() => {
    sub.current?.remove();
    sub.current = null;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, []);

  const finish = useCallback(() => {
    stopSources();
    setResult(averageFixes(fixes.current));
    setPhase('idle');
  }, [stopSources]);

  const cancel = useCallback(() => {
    stopSources();
    setPhase('idle');
    setElapsed(0);
    setAccuracy(null);
  }, [stopSources]);

  const start = useCallback(async () => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return setDenied(true);
    setDenied(false);
    setResult(null);
    fixes.current = [];
    setElapsed(0);
    setAccuracy(null);
    setPhase('recording');
    sub.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 }, (l) => {
      fixes.current.push(l);
      setAccuracy(l.coords.accuracy != null ? Math.round(l.coords.accuracy) : null);
    });
    let n = 0;
    timer.current = setInterval(() => {
      n += 1;
      setElapsed(n);
      if (n >= SURVEY_SEC) finish();
    }, 1000);
  }, [finish]);

  const discard = useCallback(() => setResult(null), []);
  useEffect(() => stopSources, [stopSources]);

  return { phase, elapsed, accuracy, result, denied, start, finish, cancel, discard, canFinish: phase === 'recording' && elapsed >= MIN_SEC };
}
