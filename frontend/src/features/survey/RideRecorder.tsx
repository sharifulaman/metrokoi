import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';

import { Button, Stack, Text } from '@/components/ui';
import line from '@/data/line6.json';
import { useRunModel } from '@/features/timetable/useTimetable';
import { snapToLine } from '@/lib/lineGeo';
import { initialRide, stepRide, type RidePhase, type RideState } from '@/lib/rideDetector';

const LINE_M = line.properties.lengthM;

interface RideRow {
  ts: number;
  lat: number;
  lng: number;
  acc: number | null;
  spd: number | null;
  s: number;
  offsetM: number;
  phase: RidePhase;
}

/**
 * Team tool: record a real metro ride (or a bus ride, for contrast) with what the ride detector decided at each fix,
 * to tune its thresholds. Exported as JSON through the share sheet.
 */
export function RideRecorder() {
  const model = useRunModel();
  // ---- ride recorder
  const [recording, setRecording] = useState(false);
  const [rows, setRows] = useState<RideRow[]>([]);
  const [phase, setPhase] = useState<RidePhase>('IDLE');
  const sub = useRef<Location.LocationSubscription | null>(null);
  const detector = useRef<RideState>(initialRide(Date.now()));
  useEffect(() => () => sub.current?.remove(), []);

  const toggleRecord = async () => {
    if (recording) {
      sub.current?.remove();
      sub.current = null;
      setRecording(false);
      return;
    }
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return;
    detector.current = initialRide(Date.now());
    setRows([]);
    setRecording(true);
    sub.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 0 }, (l) => {
      const snap = snapToLine(l.coords.latitude, l.coords.longitude);
      const s = model.chainage[0] + snap.f * LINE_M;
      detector.current = stepRide(detector.current, { ts: l.timestamp, s, offsetM: snap.metres, speed: Math.max(0, l.coords.speed ?? 0) }, { stationM: model.chainage });
      setPhase(detector.current.phase);
      setRows((cur) => [...cur, { ts: l.timestamp, lat: l.coords.latitude, lng: l.coords.longitude, acc: l.coords.accuracy, spd: l.coords.speed, s: Math.round(s), offsetM: Math.round(snap.metres), phase: detector.current.phase }]);
    });
  };

  const exportJson = (name: string, data: unknown) => void Share.share({ title: name, message: JSON.stringify(data, null, 1) });

  return (
    <Stack gap={3}>
      <Text tone="muted">Record a whole ride: start on the platform, stop after leaving the station. Record a bus ride under the line too: the detector must reject it.</Text>
      <Text variant="title">Detector: {phase}</Text>
      <Text variant="label" tone="muted">
        {rows.length} fixes
      </Text>
      <Button label={recording ? 'Stop recording' : 'Start recording'} fullWidth onPress={() => void toggleRecord()} />
      {rows.length && !recording ? <Button label="Share recording (JSON)" variant="secondary" fullWidth onPress={() => exportJson('ride-recording.json', rows)} /> : null}
    </Stack>
  );
}
