import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';

import { Button, Card, Icon, SectionLabel, Segmented, Stack, SwitchRow, Text, TextField } from '@/components/ui';
import gatesFile from '@/data/gates.json';
import { enableNotifications } from '@/features/notify/notify';
import { useScreenLocation } from '@/features/map/useUserLocation';
import { stationName, useStations } from '@/features/stations/useStations';
import { useT } from '@/i18n';
import { fmtDistance } from '@/lib/fmt';
import { haversineM } from '@/lib/geo';
import { GATES, type Gate, type StationGate } from '@/models';
import { pointKey, useSurvey, type EntryExit, type SurveyPoint, type YesNo } from '@/store/survey';
import { useTheme } from '@/theme/useTheme';

import { surveyText } from './strings';
import { useGateRecorder } from './useGateRecorder';
import { useSurveySync } from './useSurveySync';
import { useTripSurvey } from './useTripSurvey';

const bundled = (gatesFile as { gates: StationGate[] }).gates;
/** ±m above which a gate point is shown as "record again" */
const BAD_M = 20;
/** within this distance the rider counts as at the station */
const AT_STATION_M = 400;

type Tri = 'yes' | 'no' | 'unknown';
const toTri = (v: YesNo | undefined): Tri => (v === true ? 'yes' : v === false ? 'no' : 'unknown');
const fromTri = (v: Tri): YesNo => (v === 'yes' ? true : v === 'no' ? false : null);

/** Status of one gate: a point saved on this phone, else one already in the app's data that was really surveyed. */
function gateStatus(points: Record<string, SurveyPoint>, stationId: string, gate: Gate): { state: 'todo' | 'ok' | 'weak'; accuracyM: number | null } {
  const mine = points[pointKey(stationId, gate)];
  const acc = mine ? mine.accuracyM : (bundled.find((g) => g.stationId === stationId && g.gate === gate && g.approx === false)?.accuracyM ?? null);
  const has = !!mine || bundled.some((g) => g.stationId === stationId && g.gate === gate && g.approx === false);
  if (!has) return { state: 'todo', accuracyM: null };
  return { state: acc != null && acc > BAD_M ? 'weak' : 'ok', accuracyM: acc };
}

interface DropdownOption {
  value: string;
  title: string;
  subtitle?: string;
  badge?: string;
}

/** A closed field showing the current choice; tapping it opens the list under it. */
function Dropdown({ label, value, options, onChange, testID }: { label: string; value: string; options: DropdownOption[]; onChange(v: string): void; testID?: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label" tone="muted">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={testID}
        onPress={() => setOpen((v) => !v)}
        style={{ minHeight: 54, borderRadius: 14, borderWidth: 1, borderColor: open ? c.brand : c.outline, backgroundColor: c.surface, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <View style={{ flex: 1 }}>
          <Text weight={700}>{cur?.title ?? ''}</Text>
          {cur?.subtitle ? <Text variant="label" tone="muted" numberOfLines={2}>{cur.subtitle}</Text> : null}
        </View>
        {cur?.badge ? <Text variant="label" tone="muted">{cur.badge}</Text> : null}
        <Icon name="chevron" size={18} color={c.inkMuted} />
      </Pressable>
      {open ? (
        <View style={{ borderRadius: 14, borderWidth: 1, borderColor: c.outline, backgroundColor: c.surface, overflow: 'hidden' }}>
          {options.map((o, i) => (
            <Pressable
              key={o.value}
              accessibilityRole="button"
              onPress={() => {
                onChange(o.value);
                setOpen(false);
              }}
              style={{ paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: o.value === value ? c.brandTint : 'transparent', borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.divider }}
            >
              <View style={{ flex: 1 }}>
                <Text weight={700}>{o.title}</Text>
                {o.subtitle ? <Text variant="label" tone="muted" numberOfLines={2}>{o.subtitle}</Text> : null}
              </View>
              {o.badge ? <Text variant="label" tone="muted">{o.badge}</Text> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

interface StripItem {
  id: string;
  title: string;
  badge: string;
  near: boolean;
}

/** Stations in one row that scrolls sideways; the chosen one is kept in view. */
export function StationStrip({ items, value, onChange, nearLabel }: { items: StripItem[]; value: string; onChange(id: string): void; nearLabel: string }) {
  const { c } = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const xs = useRef<Record<string, { x: number; w: number }>>({});
  const [box, setBox] = useState(0);
  useEffect(() => {
    const at = xs.current[value];
    if (at && box > 0) scroll.current?.scrollTo({ x: Math.max(0, at.x - (box - at.w) / 2), animated: true });
  }, [value, box]);
  return (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} onLayout={(e) => setBox(e.nativeEvent.layout.width)} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {items.map((it) => {
        const on = it.id === value;
        return (
          <Pressable
            key={it.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onLayout={(e) => {
              xs.current[it.id] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
            }}
            onPress={() => onChange(it.id)}
            style={{ minWidth: 104, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? c.brand : c.outline, backgroundColor: on ? c.brandTint : c.surface, paddingHorizontal: 14, paddingVertical: 10, gap: 2 }}
          >
            <Text weight={700} color={on ? c.onBrandTint : c.ink}>{it.title}</Text>
            <Text variant="micro" tone="muted">{it.near ? `${nearLabel} · ${it.badge}` : it.badge}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** The gate survey: station picked from the GPS, a gate grid with colours, one-tap questions, saved on the phone. */
export function SurveyTool({ initialStation }: { initialStation?: string }) {
  const { lang } = useT();
  const s = surveyText(lang);
  const { c } = useTheme();
  const { list } = useStations();
  const { user, status, request } = useScreenLocation({ fast: true });
  const points = useSurvey((st) => st.points);
  const { save, remove } = useSurvey.getState();
  const rec = useGateRecorder();
  const sync = useSurveySync();
  const peopleAt = (st: string, g: Gate) => sync.stats?.gates.find((x) => x.stationId === st && x.gate === g)?.people ?? 0;

  const closest = useMemo(() => {
    if (!user) return null;
    let best: { id: string; d: number } | null = null;
    for (const st of list) {
      const d = haversineM(user.lat, user.lng, st.lat as number, st.lng as number);
      if (!best || d < best.d) best = { id: st.id, d };
    }
    return best;
  }, [user, list]);

  // the position is asked for as soon as the tool opens, so the station can be picked from it
  useEffect(() => {
    if (status !== 'granted') void request();
    // once, on open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [manual, setManual] = useState<string | null>(initialStation && list.some((x) => x.id === initialStation) ? initialStation : null);
  const stationId = manual ?? closest?.id ?? list[0]?.id ?? '';
  const station = list.find((x) => x.id === stationId);
  const nameOf = (id: string) => {
    const st = list.find((x) => x.id === id);
    return st ? stationName(st, lang) : id;
  };

  const tripOn = useSurvey((st) => st.tripOn);
  const stopCount = useSurvey((st) => st.stops.length);
  const trip = useTripSurvey(user, tripOn, (id) => setManual(id));
  const [gate, setGate] = useState<Gate>('A');
  const [editing, setEditing] = useState(false);
  const [entryExit, setEntryExit] = useState<EntryExit | 'unknown'>('unknown');
  const [lift, setLift] = useState<Tri>('unknown');
  const [escalator, setEscalator] = useState<Tri>('unknown');
  const [open24, setOpen24] = useState<Tri>('unknown');
  const [openFrom, setOpenFrom] = useState('');
  const [openTo, setOpenTo] = useState('');
  const [landmark, setLandmark] = useState('');

  const dmtcl = bundled.find((g) => g.stationId === stationId && g.gate === gate);
  const dmtclText = (lang === 'bn' ? dmtcl?.landmarkBn : dmtcl?.landmarkEn) ?? null;
  const mine = points[pointKey(stationId, gate)];
  const doneCount = GATES.filter((g) => gateStatus(points, stationId, g).state !== 'todo').length;

  const pickGate = (g: Gate) => {
    if (rec.phase === 'recording') return;
    setGate(g);
    setEditing(false);
    rec.discard();
    const p = points[pointKey(stationId, g)];
    setEntryExit(p?.entryExit ?? 'unknown');
    setLift(toTri(p?.hasLift));
    setEscalator(toTri(p?.hasEscalator));
    setOpen24(toTri(p?.open24h));
    setOpenFrom(p?.openFrom ?? '');
    setOpenTo(p?.openTo ?? '');
    const d = bundled.find((x) => x.stationId === stationId && x.gate === g);
    setLandmark(p?.landmark ?? (lang === 'bn' ? d?.landmarkBn : d?.landmarkEn) ?? '');
  };

  const changeStation = (id: string) => {
    setManual(id);
    rec.discard();
    setGate('A');
    setEditing(false);
  };

  const nextTodo = (from: Gate): Gate | null => GATES.find((g) => g !== from && gateStatus({ ...points, [pointKey(stationId, from)]: {} as SurveyPoint }, stationId, g).state === 'todo') ?? null;

  const accept = () => {
    if (!rec.result) return;
    const p: SurveyPoint = {
      stationId,
      gate,
      lat: rec.result.lat,
      lng: rec.result.lng,
      accuracyM: rec.result.accuracyM,
      surveyedAt: new Date().toISOString().slice(0, 10),
      entryExit: entryExit === 'unknown' ? null : entryExit,
      hasLift: fromTri(lift),
      hasEscalator: fromTri(escalator),
      open24h: fromTri(open24),
      openFrom: open24 === 'no' && openFrom ? openFrom : null,
      openTo: open24 === 'no' && openTo ? openTo : null,
      landmark: landmark.trim() || null,
    };
    save(p);
    rec.discard();
    setEditing(false);
    const nx = nextTodo(gate);
    if (nx) pickGate(nx);
  };

  const saveDetails = () => {
    useSurvey.getState().patch(stationId, gate, {
      entryExit: entryExit === 'unknown' ? null : entryExit,
      hasLift: fromTri(lift),
      hasEscalator: fromTri(escalator),
      open24h: fromTri(open24),
      openFrom: open24 === 'no' && openFrom ? openFrom : null,
      openTo: open24 === 'no' && openTo ? openTo : null,
      landmark: landmark.trim() || null,
    });
    setEditing(false);
  };

  const triOptions = (yes: string, no: string) => [
    { value: 'yes' as Tri, label: yes },
    { value: 'no' as Tri, label: no },
    { value: 'unknown' as Tri, label: s('unknown') },
  ];

  const questions = (
    <Stack gap={3}>
      <SectionLabel text={s('entryExit')} />
      <Segmented<EntryExit | 'unknown'>
        value={entryExit}
        onChange={setEntryExit}
        options={[
          { value: 'entry', label: s('entry') },
          { value: 'exit', label: s('exit') },
          { value: 'both', label: s('both') },
          { value: 'unknown', label: s('unknown') },
        ]}
      />
      <SectionLabel text={s('lift')} />
      <Segmented<Tri> value={lift} onChange={setLift} options={triOptions(s('yes'), s('no'))} />
      <SectionLabel text={s('escalator')} />
      <Segmented<Tri> value={escalator} onChange={setEscalator} options={triOptions(s('yes'), s('no'))} />
      <SectionLabel text={s('open24')} />
      <Segmented<Tri> value={open24} onChange={setOpen24} options={triOptions(s('yes'), s('closed'))} />
      {open24 === 'no' ? (
        <Stack gap={2}>
          <TextField label={s('from')} value={openFrom} onChangeText={setOpenFrom} placeholder="06:00" maxLength={5} />
          <TextField label={s('to')} value={openTo} onChangeText={setOpenTo} placeholder="22:00" maxLength={5} />
        </Stack>
      ) : null}
      <TextField label={s('landmark')} value={landmark} onChangeText={setLandmark} maxLength={80} />
    </Stack>
  );

  const allSaved = Object.values(points);

  return (
    <Stack gap={3}>
      <Text tone="muted">{s('intro')}</Text>

      {sync.serverOn ? (
        <Card padding={3}>
          <Stack gap={1}>
            {sync.stats ? (
              <>
                <Text weight={700}>{s('people', { n: sync.stats.people })}</Text>
                <Text variant="label" tone="muted">{s('gatesCovered', { n: sync.stats.gates.length })}</Text>
              </>
            ) : null}
            <Text variant="label" tone="muted">{sync.unsent ? s('unsent', { n: sync.unsent }) : s('sentAll')}</Text>
            {sync.unsent ? <Button label={sync.busy ? s('sending') : s('sendNow')} variant="secondary" size="md" disabled={sync.busy} onPress={() => void sync.sync()} /> : null}
          </Stack>
        </Card>
      ) : null}

      {/* trip survey: ride from station to station, get a prompt at each stop */}
      <Card padding={3}>
        <Stack gap={2}>
          <SwitchRow
            label={s('trip')}
            subtitle={s('tripSub')}
            value={tripOn}
            onValueChange={(on) => {
              if (on) void enableNotifications();
              useSurvey.getState().setTripOn(on);
            }}
            testID="trip-switch"
          />
          {tripOn ? (
            <Text weight={700}>
              {!trip.onLine ? s('tripOff') : trip.atId ? s('tripAt', { name: nameOf(trip.atId) }) : trip.nextId ? s('tripMoving', { name: nameOf(trip.nextId) }) : s('tripMovingNoNext')}
            </Text>
          ) : null}
          {stopCount ? <Text variant="label" tone="muted">{s('stopsCount', { n: stopCount })}</Text> : null}
        </Stack>
      </Card>

      {/* 1. station: the GPS picks it, a drop-down changes it */}
      <Card padding={3}>
        <Stack gap={3}>
          {status !== 'granted' ? (
            <Stack gap={2}>
              <Text tone="muted">{s('noLocation')}</Text>
              <Button label={s('allowLocation')} variant="secondary" fullWidth onPress={() => void request()} />
            </Stack>
          ) : closest && manual == null ? (
            <Text weight={700}>{closest.d <= AT_STATION_M ? s('nearYou', { name: nameOf(closest.id) }) : s('farFrom', { name: nameOf(closest.id), d: fmtDistance(closest.d, lang) })}</Text>
          ) : null}
          <Text variant="label" tone="muted">{s('stationLabel')}</Text>
          <StationStrip
            value={stationId}
            onChange={changeStation}
            nearLabel={s('nearTag')}
            items={list.map((st) => ({ id: st.id, title: stationName(st, lang), badge: `${GATES.filter((g) => gateStatus(points, st.id, g).state !== 'todo').length}/4`, near: closest?.id === st.id && closest.d <= AT_STATION_M }))}
          />
          <Text variant="label" tone="muted">{s('done', { n: doneCount, total: GATES.length })}</Text>
          {/* 2. gate: a drop-down with each gate's landmark and state */}
          <Dropdown
            label={s('gateLabel')}
            value={gate}
            onChange={(g) => pickGate(g as Gate)}
            testID="survey-gate"
            options={GATES.map((g) => {
              const st = gateStatus(points, stationId, g);
              const d = bundled.find((x) => x.stationId === stationId && x.gate === g);
              return { value: g, title: s('gate', { g }), subtitle: (lang === 'bn' ? d?.landmarkBn : d?.landmarkEn) ?? undefined, badge: [st.state === 'todo' ? s('notYet') : st.accuracyM != null ? `±${st.accuracyM} m` : '✓', peopleAt(stationId, g) ? s('gatePeople', { n: peopleAt(stationId, g) }) : null].filter(Boolean).join(' · ') };
            })}
          />
        </Stack>
      </Card>

      {/* 4. the chosen gate */}
      <Card padding={3}>
        <Stack gap={3}>
          <Text variant="title">{s('gate', { g: gate })}</Text>
          {dmtclText ? <Text tone="muted">{s('landmarkDmtcl', { text: dmtclText })}</Text> : null}

          {rec.phase === 'recording' ? (
            <Stack gap={2}>
              <Text weight={700}>{s('recording', { s: 30 - rec.elapsed })}</Text>
              <Text tone="muted">{rec.accuracy != null ? s('accuracy', { m: rec.accuracy }) : '…'}</Text>
              <Button label={rec.canFinish ? s('finishNow') : s('finishWait', { s: Math.max(0, 10 - rec.elapsed) })} fullWidth disabled={!rec.canFinish} onPress={rec.finish} />
              <Button label={s('cancel')} variant="secondary" fullWidth onPress={rec.cancel} />
            </Stack>
          ) : rec.result ? (
            <Stack gap={3}>
              <Text weight={700}>{s('result', { m: rec.result.accuracyM, n: rec.result.fixes })}</Text>
              {rec.result.accuracyM > BAD_M ? <Text tone="muted">{s('accuracyBad')}</Text> : null}
              {questions}
              <Button label={s('save')} fullWidth onPress={accept} />
              <Button label={s('again')} variant="secondary" fullWidth onPress={() => void rec.start()} />
            </Stack>
          ) : mine && !editing ? (
            <Stack gap={2}>
              <Text weight={700}>{s('saved', { m: mine.accuracyM, date: mine.surveyedAt })}</Text>
              <Button label={s('edit')} variant="secondary" fullWidth onPress={() => setEditing(true)} />
              <Button label={s('again')} variant="secondary" fullWidth onPress={() => void rec.start()} />
              <Button label={s('delete')} variant="secondary" fullWidth onPress={() => remove(stationId, gate)} />
            </Stack>
          ) : mine && editing ? (
            <Stack gap={3}>
              {questions}
              <Button label={s('save')} fullWidth onPress={saveDetails} />
            </Stack>
          ) : (
            <Button label={s('record', { g: gate })} fullWidth onPress={() => void rec.start()} />
          )}
          {rec.denied ? <Text tone="muted">{s('denied')}</Text> : null}
        </Stack>
      </Card>

      {/* 5. send */}
      {stopCount ? <Button label={s('stops', { n: stopCount })} variant="secondary" fullWidth onPress={() => void Share.share({ title: 'stop-times.json', message: JSON.stringify(useSurvey.getState().stops, null, 1) })} /> : null}
      {allSaved.length ? (
        <Button label={s('share', { n: allSaved.length })} variant="secondary" fullWidth onPress={() => void Share.share({ title: 'gates-survey.json', message: JSON.stringify(allSaved, null, 1) })} />
      ) : (
        <Text variant="label" tone="muted">{s('none')}</Text>
      )}
    </Stack>
  );
}
