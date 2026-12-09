import * as Crypto from 'expo-crypto';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Share, View } from 'react-native';

import { Button, Card, ListRow, SectionLabel, Segmented, Stack, Text, TextField } from '@/components/ui';
import line from '@/data/line6.json';
import { stationName, useStations } from '@/features/stations/useStations';
import { useRunModel } from '@/features/timetable/useTimetable';
import { useT } from '@/i18n';
import { fmtNum } from '@/lib/fmt';
import { gpsStats } from '@/lib/gpsStats';
import { snapToLine } from '@/lib/lineGeo';
import { initialRide, stepRide, type RidePhase, type RideState } from '@/lib/rideDetector';
import { replayRows, type ReplayResult } from '@/lib/rideReplay';
import { submitRecording } from '@/lib/surveyApi';
import { initialTrip, stepTrip, type TripState } from '@/lib/tripTracker';
import type { Recording, RecordingMark, RecordingStop, RideRow } from '@/models/recording';
import { useSettings } from '@/store/settings';
import { useSurvey } from '@/store/survey';
import { useTheme } from '@/theme/useTheme';

import { RidePathMap } from './RidePathMap';
import { StationStrip } from './SurveyTool';
import { clearBuffer, readBuffer, readMeta, startRecording, stopRecording, subscribeFixes, writeMeta, type RecFix } from './recordTask';

const LINE_M = line.properties.lengthM;

type Kind = 'metro' | 'bus';
type Dir = 'SB' | 'NB';
interface Meta {
  kind: Kind;
  dir: Dir | null;
  fromId: string | null;
  toId: string | null;
  trainId: string | null;
  startedAt: number;
}

const TEXT = {
  bn: {
    what: 'কী রেকর্ড করছেন?',
    metro: 'মেট্রো',
    bus: 'বাস (লাইনের নিচে)',
    dir: 'কোন দিকে?',
    toSB: 'মতিঝিলমুখী',
    toNB: 'উত্তরামুখী',
    from: 'কোথা থেকে (স্টেশন)',
    to: 'কোথায় (স্টেশন)',
    train: 'ট্রেন নম্বর (জানা থাকলে, যেমন SB-0810)',
    how: 'কীভাবে:',
    s1: '১. ধরন, দিক আর স্টেশন বাছুন। তারপর "রেকর্ড শুরু" চাপুন।',
    s2: '২. ফোন পকেটে রেখে যাত্রা করুন। স্ক্রিন বন্ধ করলেও রেকর্ড চলবে।',
    s3: '৩. স্টেশনে পৌঁছালে "স্টেশনে পৌঁছালাম", ছাড়লে "ট্রেন ছাড়ছে" চাপুন (ঠিক সময় লেখা থাকবে)।',
    s4: '৪. নেমে "থামান" চাপুন, তারপর ফলাফল দেখুন।',
    start: 'রেকর্ড শুরু',
    stop: 'থামান',
    denied: 'লোকেশনের অনুমতি দেওয়া হয়নি।',
    time: 'সময়',
    points: 'বিন্দু',
    speed: 'গতি',
    kmh: 'কিমি/ঘ',
    fromLine: 'লাইন থেকে দূরে',
    m: 'মি',
    nowLabel: 'অ্যাপ এখন ভাবছে',
    arrived: 'স্টেশনে পৌঁছালাম',
    leaving: 'ট্রেন ছাড়ছে',
    marked: 'লেখা হয়েছে: {{what}} · {{name}}',
    marksTitle: 'আপনার চাপা সময়',
    resultTitle: 'ফলাফল',
    goodMetro: '✓ ঠিক আছে: অ্যাপ বুঝেছে আপনি ট্রেনে ছিলেন।',
    badMetro: '✗ সমস্যা: অ্যাপ ট্রেনে থাকা ধরতে পারেনি। ফাইলটা পাঠান, আমরা নিয়ম ঠিক করব।',
    goodBus: '✓ ঠিক আছে: অ্যাপ বাসকে ট্রেন ভাবেনি।',
    badBus: '✗ সমস্যা: অ্যাপ বাসকে ট্রেন ভেবেছে। ফাইলটা পাঠান।',
    pathTitle: 'আপনার পথ (সবুজ = ট্রেন ধরেছে, লাল = ট্রেন নয়)',
    stopsTitle: 'অ্যাপ যে থামাগুলো ধরেছে',
    noStops: 'কোনো স্টেশনে থামা ধরা পড়েনি।',
    dwell: '{{n}} সেকেন্ড',
    gpsTitle: 'GPS কেমন ছিল',
    gps: 'সঠিকতা: সেরা ±{{min}}, গড় ±{{avg}}, খারাপ ±{{max}} মি · ৩০ মিটারের বেশি ভুল: {{weak}}টি · সবচেয়ে লম্বা ফাঁক: {{gap}} সেকেন্ড',
    replay: 'নিয়ম দিয়ে আবার পরীক্ষা',
    replayWas: 'আগে: {{was}} · এখন: {{now}}',
    replaySame: 'একই ফল ✓',
    replayChanged: '{{n}}টি বিন্দুর ফল বদলেছে',
    send: 'সার্ভারে পাঠান',
    sending: 'পাঠানো হচ্ছে…',
    sent: 'সার্ভারে পাঠানো হয়েছে ✓',
    sendFail: 'পাঠানো যায়নি (নেট বা সার্ভার)। পরে আবার চেষ্টা করুন।',
    share: 'ফাইল শেয়ার করুন (JSON)',
    again: 'নতুন রেকর্ডিং',
    saved: 'আগের রেকর্ডিং',
    delete: 'মুছুন',
    resumed: 'আগের রেকর্ডিং চলছিল, সেটা আবার ধরা হয়েছে।',
    noticeTitle: 'মেট্রো কই: রেকর্ড চলছে',
    noticeBody: 'যাত্রার GPS রেকর্ড হচ্ছে।',
    battery: 'ব্যাটারি: এই সংস্করণে মাপা হয় না।',
    phases: {
      IDLE: ['অপেক্ষা', 'এখনও স্টেশনের কাছে নয়'],
      NEAR_STATION: ['স্টেশনের কাছে', 'স্টেশনের কাছাকাছি আছেন'],
      AT_STATION: ['স্টেশনে', 'স্টেশনে থেমে আছেন'],
      CANDIDATE: ['যাচাই চলছে', 'চলছেন, ট্রেন কিনা মিলিয়ে দেখা হচ্ছে'],
      ON_TRAIN: ['ট্রেনে আছেন ✓', 'অ্যাপ নিশ্চিত: আপনি ট্রেনে'],
      REJECTED: ['ট্রেন নয় ✗', 'অ্যাপ ঠিক করেছে: এটা ট্রেন নয়'],
    } as Record<RidePhase, [string, string]>,
  },
  en: {
    what: 'What are you recording?',
    metro: 'Metro',
    bus: 'Bus (under the line)',
    dir: 'Which way?',
    toSB: 'To Motijheel',
    toNB: 'To Uttara North',
    from: 'From (station)',
    to: 'To (station)',
    train: 'Train number (if you know it, e.g. SB-0810)',
    how: 'How:',
    s1: '1. Pick the kind, direction and stations. Then press "Start recording".',
    s2: '2. Put the phone in your pocket and travel. It keeps recording with the screen off.',
    s3: '3. At a station press "I am at the station", when it leaves press "Train is leaving" (the exact time is saved).',
    s4: '4. Get off, press "Stop", then read the result.',
    start: 'Start recording',
    stop: 'Stop',
    denied: 'Location permission was not given.',
    time: 'Time',
    points: 'Points',
    speed: 'Speed',
    kmh: 'km/h',
    fromLine: 'From the line',
    m: 'm',
    nowLabel: 'The app now thinks',
    arrived: 'I am at the station',
    leaving: 'Train is leaving',
    marked: 'Saved: {{what}} · {{name}}',
    marksTitle: 'Times you pressed',
    resultTitle: 'Result',
    goodMetro: '✓ Good: the app knew you were on the train.',
    badMetro: '✗ Problem: the app did not detect the train. Send the file so we can fix the rules.',
    goodBus: '✓ Good: the app did not mistake the bus for a train.',
    badBus: '✗ Problem: the app took the bus for a train. Send the file.',
    pathTitle: 'Your path (green = train detected, red = not a train)',
    stopsTitle: 'Stops the app found',
    noStops: 'No station stop was detected.',
    dwell: '{{n}} s',
    gpsTitle: 'How was the GPS',
    gps: 'Accuracy: best ±{{min}}, average ±{{avg}}, worst ±{{max}} m · fixes over 30 m off: {{weak}} · longest gap: {{gap}} s',
    replay: 'Test again with the rules',
    replayWas: 'Before: {{was}} · now: {{now}}',
    replaySame: 'Same result ✓',
    replayChanged: '{{n}} points changed',
    send: 'Send to the server',
    sending: 'Sending…',
    sent: 'Sent to the server ✓',
    sendFail: 'Could not send (network or server). Try again later.',
    share: 'Share the file (JSON)',
    again: 'New recording',
    saved: 'Earlier recordings',
    delete: 'Delete',
    resumed: 'A recording was running; it was picked up again.',
    noticeTitle: 'Metro Koi: recording',
    noticeBody: 'The GPS of your trip is being recorded.',
    battery: 'Battery: not measured in this version.',
    phases: {
      IDLE: ['Waiting', 'Not near a station yet'],
      NEAR_STATION: ['Near a station', 'Close to a station'],
      AT_STATION: ['At a station', 'Standing at a station'],
      CANDIDATE: ['Checking', 'Moving: checking if it is a train'],
      ON_TRAIN: ['On the train ✓', 'The app is sure: you are on the train'],
      REJECTED: ['Not a train ✗', 'The app decided: this is not a train'],
    } as Record<RidePhase, [string, string]>,
  },
};
type Dict = (typeof TEXT)['en'];
const fill = (s: string, v: Record<string, string | number>) => Object.entries(v).reduce((a, [k, x]) => a.replaceAll(`{{${k}}}`, String(x)), s);
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/**
 * Team tool: record a real metro ride (or a bus ride, for contrast) and check the ride detector against it. It
 * records in the background, keeps the hand-pressed station times, works out the stops, draws the path, replays the
 * detector on the saved rows and can send everything to the server.
 */
export function RideRecorder() {
  const { lang } = useT();
  const T: Dict = TEXT[lang === 'bn' ? 'bn' : 'en'];
  const { c } = useTheme();
  const model = useRunModel();
  const { list } = useStations();
  const deviceId = useSettings((s) => s.deviceId);
  const recordings = useSurvey((s) => s.recordings);

  const [kind, setKind] = useState<Kind>('metro');
  const [dir, setDir] = useState<Dir>('SB');
  const [fromId, setFromId] = useState<string>(list[0]?.id ?? '');
  const [toId, setToId] = useState<string>(list[list.length - 1]?.id ?? '');
  const [trainId, setTrainId] = useState('');
  const [mode, setMode] = useState<'setup' | 'recording' | 'done'>('setup');
  const [denied, setDenied] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [rows, setRows] = useState<RideRow[]>([]);
  const [phase, setPhase] = useState<RidePhase>('IDLE');
  const [marks, setMarks] = useState<RecordingMark[]>([]);
  const [lastMark, setLastMark] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [viewing, setViewing] = useState<Recording | null>(null);
  const [replay, setReplay] = useState<ReplayResult | null>(null);
  const [sendState, setSendState] = useState<'idle' | 'sending' | 'ok' | 'fail'>('idle');

  const detector = useRef<RideState>(initialRide(Date.now()));
  const trip = useRef<TripState>(initialTrip());
  const stopsRef = useRef<RecordingStop[]>([]);
  const everOnTrain = useRef(false);
  const lastTs = useRef(0);
  const meta = useRef<Meta | null>(null);

  const nameOf = (id: string) => {
    const st = list.find((x) => x.id === id);
    return st ? stationName(st, lang) : id;
  };
  const strip = (value: string, onChange: (id: string) => void) => (
    <StationStrip value={value} onChange={onChange} nearLabel="" items={list.map((st) => ({ id: st.id, title: stationName(st, lang), badge: '', near: false }))} />
  );

  // one GPS fix through the detector and the stop tracker
  const processFix = (f: RecFix) => {
    if (f.ts <= lastTs.current) return;
    lastTs.current = f.ts;
    const snap = snapToLine(f.lat, f.lng);
    const s = model.chainage[0] + snap.f * LINE_M;
    detector.current = stepRide(detector.current, { ts: f.ts, s, offsetM: snap.metres, speed: Math.max(0, f.spd ?? 0) }, { stationM: model.chainage });
    if (detector.current.phase === 'ON_TRAIN') everOnTrain.current = true;
    const r = stepTrip(trip.current, { ts: f.ts, s, offsetM: snap.metres, speed: f.spd }, model.chainage);
    trip.current = r.state;
    for (const e of r.events) {
      if (e.type === 'leave' && e.dwellSec >= 8) stopsRef.current.push({ stationId: model.stationIds[e.idx], arriveTs: e.arriveTs, leaveTs: e.ts, dwellSec: e.dwellSec });
    }
    setPhase(detector.current.phase);
    setRows((cur) => [...cur, { ts: f.ts, lat: f.lat, lng: f.lng, acc: f.acc, spd: f.spd, s: Math.round(s), offsetM: Math.round(snap.metres), phase: detector.current.phase }]);
  };

  const reset = (m: Meta) => {
    meta.current = m;
    detector.current = initialRide(m.startedAt);
    trip.current = initialTrip();
    stopsRef.current = [];
    everOnTrain.current = false;
    lastTs.current = 0;
    setRows([]);
    setMarks([]);
    setLastMark(null);
    setPhase('IDLE');
    setSeconds(Math.round((Date.now() - m.startedAt) / 1000));
  };

  // pick up a recording that was running when the app closed
  useEffect(() => {
    const m = readMeta<Meta>();
    const buf = readBuffer();
    if (m && m.startedAt && buf.length) {
      reset(m);
      setKind(m.kind);
      if (m.dir) setDir(m.dir);
      if (m.fromId) setFromId(m.fromId);
      if (m.toId) setToId(m.toId);
      setTrainId(m.trainId ?? '');
      buf.filter((f) => f.ts >= m.startedAt - 1000).forEach(processFix);
      setMode('recording');
      setResumed(true);
    }
    return subscribeFixes((f) => {
      if (meta.current) processFix(f);
    });
    // once; processFix reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mode !== 'recording') return undefined;
    const id = setInterval(() => setSeconds(Math.round((Date.now() - (meta.current?.startedAt ?? Date.now())) / 1000)), 1000);
    return () => clearInterval(id);
  }, [mode]);

  const start = async () => {
    const m: Meta = { kind, dir: kind === 'metro' ? dir : null, fromId: fromId || null, toId: toId || null, trainId: trainId.trim() || null, startedAt: Date.now() };
    clearBuffer();
    writeMeta(m);
    reset(m);
    setReplay(null);
    setSendState('idle');
    setViewing(null);
    setResumed(false);
    const ok = await startRecording({ title: T.noticeTitle, body: T.noticeBody });
    if (!ok) {
      writeMeta(null);
      meta.current = null;
      return setDenied(true);
    }
    setDenied(false);
    setMode('recording');
  };

  const stop = async () => {
    await stopRecording();
    const m = meta.current;
    const last = rows[rows.length - 1];
    // a stop still open when the recording ends is closed at the last fix
    const rec: Recording = {
      id: Crypto.randomUUID(),
      kind: m?.kind ?? kind,
      dir: m?.dir ?? null,
      fromId: m?.fromId ?? null,
      toId: m?.toId ?? null,
      trainId: m?.trainId ?? null,
      startedAt: m?.startedAt ?? Date.now(),
      endedAt: last?.ts ?? Date.now(),
      rows,
      marks,
      stops: stopsRef.current,
      detectedOnTrain: everOnTrain.current,
    };
    writeMeta(null);
    clearBuffer();
    meta.current = null;
    useSurvey.getState().saveRecording(rec);
    setViewing(rec);
    setReplay(null);
    setSendState('idle');
    setMode('done');
  };

  const mark = (type: 'arrive' | 'leave') => {
    const last = rows[rows.length - 1];
    const sNow = last ? last.s : model.chainage[0];
    let best = 0;
    for (let i = 1; i < model.chainage.length; i++) if (Math.abs(model.chainage[i] - sNow) < Math.abs(model.chainage[best] - sNow)) best = i;
    const m: RecordingMark = { ts: Date.now(), type, stationId: model.stationIds[best] };
    setMarks((cur) => [...cur, m]);
    setLastMark(fill(T.marked, { what: type === 'arrive' ? T.arrived : T.leaving, name: nameOf(m.stationId) }));
  };

  const view = viewing;
  const stats = useMemo(() => (view ? gpsStats(view.rows) : null), [view]);
  const stationPts = useMemo(() => list.filter((s) => s.lat != null && s.lng != null).map((s) => ({ id: s.id, lat: s.lat as number, lng: s.lng as number })), [list]);

  const upload = async (r: Recording) => {
    setSendState('sending');
    const ok = await submitRecording(r, deviceId);
    if (ok) useSurvey.getState().markRecordingSent(r.id, Date.now());
    setSendState(ok ? 'ok' : 'fail');
  };

  const last = rows[rows.length - 1];
  const [phaseTitle, phaseText] = T.phases[phase];
  const phaseColor = phase === 'ON_TRAIN' ? c.brand : phase === 'REJECTED' ? c.danger : c.ink;

  const stat = (label: string, value: string) => (
    <View style={{ flex: 1, gap: 2 }}>
      <Text variant="micro" tone="muted">{label}</Text>
      <Text weight={700}>{value}</Text>
    </View>
  );

  // ---------------------------------------------------------------- result (just finished or opened from the list)
  if (mode === 'done' && view) {
    const metroOk = view.detectedOnTrain;
    const good = view.kind === 'metro' ? metroOk : !metroOk;
    const verdict = view.kind === 'metro' ? (metroOk ? T.goodMetro : T.badMetro) : metroOk ? T.badBus : T.goodBus;
    const sent = view.sentAt != null || sendState === 'ok';
    return (
      <Stack gap={3}>
        <Card padding={3}>
          <Stack gap={2}>
            <Text variant="label" tone="muted">{T.resultTitle}</Text>
            <Text weight={700} color={good ? c.brand : c.danger}>{verdict}</Text>
            <Text tone="muted">{`${view.kind === 'metro' ? T.metro : T.bus} · ${fmtNum(mmss(Math.round((view.endedAt - view.startedAt) / 1000)), lang)} · ${fmtNum(view.rows.length, lang)} ${T.points}${view.trainId ? ` · ${view.trainId}` : ''}`}</Text>
            {view.fromId && view.toId ? <Text tone="muted">{`${nameOf(view.fromId)} → ${nameOf(view.toId)}`}</Text> : null}
          </Stack>
        </Card>

        <Card padding={3}>
          <Stack gap={2}>
            <Text variant="label" tone="muted">{T.pathTitle}</Text>
            <RidePathMap rows={view.rows} stations={stationPts} />
          </Stack>
        </Card>

        <Card padding={3}>
          <Stack gap={1}>
            <Text variant="label" tone="muted">{T.stopsTitle}</Text>
            {view.stops.length ? (
              view.stops.map((s) => (
                <Text key={s.arriveTs}>{`${nameOf(s.stationId)} · ${fill(T.dwell, { n: fmtNum(s.dwellSec, lang) })}`}</Text>
              ))
            ) : (
              <Text tone="muted">{T.noStops}</Text>
            )}
            {view.marks.length ? (
              <>
                <SectionLabel text={T.marksTitle} />
                {view.marks.map((m) => (
                  <Text key={m.ts}>{`${m.type === 'arrive' ? T.arrived : T.leaving} · ${nameOf(m.stationId)} · ${new Date(m.ts).toLocaleTimeString()}`}</Text>
                ))}
              </>
            ) : null}
          </Stack>
        </Card>

        {stats ? (
          <Card padding={3}>
            <Stack gap={1}>
              <Text variant="label" tone="muted">{T.gpsTitle}</Text>
              <Text>{fill(T.gps, { min: stats.minAcc ?? '—', avg: stats.avgAcc ?? '—', max: stats.maxAcc ?? '—', weak: stats.weak, gap: stats.maxGapSec })}</Text>
              <Text variant="micro" tone="muted">{T.battery}</Text>
            </Stack>
          </Card>
        ) : null}

        <Button label={T.replay} variant="secondary" fullWidth onPress={() => setReplay(replayRows(view.rows, model.chainage))} />
        {replay ? (
          <Text weight={700}>
            {fill(T.replayWas, { was: view.detectedOnTrain ? T.phases.ON_TRAIN[0] : T.phases.REJECTED[0], now: replay.everOnTrain ? T.phases.ON_TRAIN[0] : T.phases.REJECTED[0] })}
            {' · '}
            {replay.changed === 0 ? T.replaySame : fill(T.replayChanged, { n: replay.changed })}
          </Text>
        ) : null}

        <Button label={sendState === 'sending' ? T.sending : sent ? T.sent : T.send} fullWidth disabled={sendState === 'sending' || sent} onPress={() => void upload(view)} />
        {sendState === 'fail' ? <Text tone="muted">{T.sendFail}</Text> : null}
        <Button label={T.share} variant="secondary" fullWidth onPress={() => void Share.share({ title: `ride-${view.kind}.json`, message: JSON.stringify(view, null, 1) })} />
        <Button label={T.again} variant="secondary" fullWidth onPress={() => setMode('setup')} />
      </Stack>
    );
  }

  // ---------------------------------------------------------------- recording
  if (mode === 'recording') {
    return (
      <Stack gap={3}>
        {resumed ? <Text tone="muted">{T.resumed}</Text> : null}
        <Card padding={3}>
          <Stack gap={3}>
            <Text variant="label" tone="muted">{T.nowLabel}</Text>
            <Text variant="title" color={phaseColor}>{phaseTitle}</Text>
            <Text tone="muted">{phaseText}</Text>
            <Stack direction="row" gap={3}>
              {stat(T.time, fmtNum(mmss(seconds), lang))}
              {stat(T.points, fmtNum(rows.length, lang))}
              {stat(T.speed, last?.spd != null ? `${fmtNum(Math.round(Math.max(0, last.spd) * 3.6), lang)} ${T.kmh}` : '—')}
              {stat(T.fromLine, last ? `${fmtNum(last.offsetM, lang)} ${T.m}` : '—')}
            </Stack>
          </Stack>
        </Card>
        <Button label={T.arrived} variant="secondary" fullWidth onPress={() => mark('arrive')} />
        <Button label={T.leaving} variant="secondary" fullWidth onPress={() => mark('leave')} />
        {lastMark ? <Text weight={700} color={c.brand}>{lastMark}</Text> : null}
        <Button label={T.stop} fullWidth onPress={() => void stop()} />
      </Stack>
    );
  }

  // ---------------------------------------------------------------- setup
  return (
    <Stack gap={3}>
      <Text variant="label" tone="muted">{T.what}</Text>
      <Segmented<Kind> value={kind} onChange={setKind} options={[{ value: 'metro', label: T.metro }, { value: 'bus', label: T.bus }]} />
      {kind === 'metro' ? (
        <>
          <Text variant="label" tone="muted">{T.dir}</Text>
          <Segmented<Dir> value={dir} onChange={setDir} options={[{ value: 'SB', label: T.toSB }, { value: 'NB', label: T.toNB }]} />
        </>
      ) : null}
      <Text variant="label" tone="muted">{T.from}</Text>
      {strip(fromId, setFromId)}
      <Text variant="label" tone="muted">{T.to}</Text>
      {strip(toId, setToId)}
      {kind === 'metro' ? <TextField label={T.train} value={trainId} onChangeText={setTrainId} maxLength={10} placeholder="SB-0810" /> : null}
      <Card padding={3}>
        <Stack gap={1}>
          <Text weight={700}>{T.how}</Text>
          <Text tone="muted">{T.s1}</Text>
          <Text tone="muted">{T.s2}</Text>
          <Text tone="muted">{T.s3}</Text>
          <Text tone="muted">{T.s4}</Text>
        </Stack>
      </Card>
      <Button label={T.start} fullWidth onPress={() => void start()} />
      {denied ? <Text tone="muted">{T.denied}</Text> : null}

      {recordings.length ? (
        <Stack gap={1}>
          <SectionLabel text={T.saved} />
          <Card padding={2}>
            {recordings.map((r, i) => (
              <ListRow
                key={r.id}
                title={`${r.kind === 'metro' ? T.metro : T.bus} · ${new Date(r.startedAt).toLocaleString()}`}
                subtitle={`${fmtNum(r.rows.length, lang)} ${T.points}${r.sentAt ? ' · ✓' : ''}${r.trainId ? ` · ${r.trainId}` : ''}`}
                chevron
                divider={i < recordings.length - 1}
                onPress={() => {
                  setViewing(r);
                  setReplay(null);
                  setSendState('idle');
                  setMode('done');
                }}
                trailing={
                  <Pressable accessibilityRole="button" hitSlop={8} onPress={() => useSurvey.getState().removeRecording(r.id)}>
                    <Text variant="label" tone="muted">{T.delete}</Text>
                  </Pressable>
                }
              />
            ))}
          </Card>
        </Stack>
      ) : null}
    </Stack>
  );
}
