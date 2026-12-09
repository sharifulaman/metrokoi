import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';

import { GoogleMapView, ZOOM_NEAR, type MapGate, type MapHints, type MapTrain } from '@/components/map';
import { BrandBar, NextTrainRow, SegmentProgress, Speedometer, StationHeader } from '@/components/metro';
import { Button, Chip, GlassPill, IconButton, InfoNote, Screen, Sheet, Stack, StatusBadge, Text } from '@/components/ui';
import { useStationGates } from '@/features/gates/useStationGates';
import { usePlayback } from '@/features/map/usePlayback';
import { locationServicesOn, nearestStation, travelMinutes, useScreenLocation } from '@/features/map/useUserLocation';
import { fractionOf, trainSegment, useTrains } from '@/features/map/useTrains';
import { useRiderSession } from '@/features/rider/useRiderSession';
import { useStartRide } from '@/features/rider/useStartRide';
import { useAutoRide } from '@/store/autoRide';
import { requestHeadingPermission, useHeading } from '@/features/gates/useHeading';
import { useDepartures } from '@/features/stations/useDepartures';
import { useBestTrain } from '@/features/stations/useBestTrain';
import { stationAltName, stationName, useStations } from '@/features/stations/useStations';
import { useT } from '@/i18n';
import { config } from '@/lib/config';
import { fmtClock, fmtDistance, fmtEta, fmtEtaAt, fmtHMS, fmtMmSs, fmtNum } from '@/lib/fmt';
import { dhakaClock, etaToStation } from '@/lib/schedule';
import type { Direction, Train } from '@/models';
import { useSettings } from '@/store/settings';

/** within this many metres of a station the sheet shows that station */
const AT_STATION_M = 300;

/** Live map (design ১০–১২): Google map with the line, trains and station pills; floating controls; next-trains sheet. */
export function LiveReal() {
  const { t, lang } = useT();
  const router = useRouter();
  const { list, byId, first, last, geometry } = useStations();
  const { trains, model, now } = useTrains(500, true);
  const favourites = useSettings((s) => s.favourites);
  const rider = useRiderSession();
  // an ended ride keeps its session (for the thank-you screen), so "am I live?" is the phase, not the session
  const ride = rider.phase === 'active' ? rider.session : null;
  const auto = useAutoRide();
  const startRide = useStartRide();
  const [starting, setStarting] = useState(false);
  const playback = usePlayback(now);
  const [selStation, setSelStation] = useState<string | undefined>();
  const [selTrain, setSelTrain] = useState<string | undefined>();
  const [collapsed, setCollapsed] = useState(false);
  const [near, setNear] = useState(true);
  const [followNext, setFollowNext] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const [view3d, setView3d] = useState(false);
  // Google-Maps-style compass: north up, or the map turns with the phone (2D, while the rider's dot is shown)
  const [headingUp, setHeadingUp] = useState(false);
  // 3D: the real map (OpenStreetMap buildings, streets, place names) can be switched off; the choice is remembered
  const realMap = useSettings((s) => s.realMap3d);
  const setRealMap = useSettings((s) => s.setRealMap3d);
  const [mapStatus, setMapStatus] = useState<'loading' | 'ok' | 'fail' | undefined>();
  const [selGate, setSelGate] = useState<string | undefined>();
  const [userFocus, setUserFocus] = useState<{ lat: number; lng: number } | null>(null);
  // why locate found no position: the permission was refused, or the phone's GPS is switched off
  const [locNote, setLocNote] = useState<null | 'denied' | 'gpsOff' | 'noCompass'>(null);
  const { user, travel, request: requestLocation } = useScreenLocation({ fast: true });
  const compassHeading = useHeading(headingUp && !!user);
  // on the move the GPS course is truer than the compass
  const myHeading = user && (user.speed ?? 0) > 2 && user.course != null ? user.course : compassHeading;
  // a position arrived after all (GPS switched on, permission given in settings): the note has done its job
  if (locNote && locNote !== 'noCompass' && user) setLocNote(null);

  // standing at / near a station: the sheet follows that station by itself and updates as the rider moves
  const nearest = user ? nearestStation(user, model.chainage.map((m) => fractionOf(model, m)), model.stationIds) : null;
  const nearbyId = nearest && nearest.metres <= AT_STATION_M ? model.stationIds[nearest.index] : undefined;
  const nearestId = nearest ? model.stationIds[nearest.index] : undefined;
  // a new nearest station (first fix, or the rider moved along the line) takes over from a station picked by hand
  const [seenNearest, setSeenNearest] = useState<string | undefined>();
  if (nearestId !== seenNearest) {
    setSeenNearest(nearestId);
    if (nearestId) setSelStation(undefined);
  }

  // the station the sheet shows: one the rider picked, else the nearest to their location, else the saved favourite / default
  const focusId = selStation ?? nearbyId ?? nearestId ?? favourites[0] ?? config.defaultStationId;
  const focus = byId[focusId];
  const focusIdx = model.stationIds.indexOf(focusId);
  const deps = useDepartures(focusId, 1);
  // suggestion: the train to take from the station the rider is at / walking to, by the time now (walk ~80 m/min, only when the sheet shows their nearest station)
  // time to reach the station the way the rider is moving now (on foot or in a vehicle)
  const walkSec = nearest && focusId === nearestId ? travelMinutes(nearest.metres, travel) * 60 : null;
  const { byDir: bestByDir } = useBestTrain(focusId, walkSec);
  const train = trains.find((x) => x.id === selTrain);
  const seg = train ? trainSegment(model, train) : null;
  const nameAt = (i: number) => (byId[model.stationIds[i]] ? stationName(byId[model.stationIds[i]], lang) : '');
  /** km/h: standing at a station = 0; a rider's own train uses the phone's GPS speed */
  const trainKmh = (tr: Train) => (tr.dwellLeftSec != null ? 0 : Math.abs(tr.v) * 3.6);
  const nameOf = (id: string) => (byId[id] ? stationName(byId[id], lang) : id);
  const tagFor = (state: string, id: string) => `${id} · ${state === 'ESTIMATED' ? t('common.estimated') : t('common.live')}`;

  // follow the selected train; otherwise frame the station in focus
  const mapFocus = train ? fractionOf(model, train.s) : focusIdx >= 0 ? fractionOf(model, model.chainage[focusIdx]) : 0.5;

  // platform number: Motijheel (the terminus) uses platform 1 for both arriving and departing trains, elsewhere Motijheel-bound = 1, Uttara-bound = 2
  const lastIdx = model.stationIds.length - 1;
  const platformNo = (dir: Direction, idx: number) => (idx === lastIdx ? 1 : dir === 'SB' ? 1 : 2);

  // every train carries a tag; a train standing at a station says so
  const mapTrains: MapTrain[] = trains.map((tr) => {
    const base = { id: tr.id, dir: tr.dir, state: tr.state, f: fractionOf(model, tr.s), women: t('live.womenCoach') };
    if (tr.dwellLeftSec != null) {
      const sg = trainSegment(model, tr);
      const callout = {
        title: `${t('common.platform', { n: fmtNum(platformNo(tr.dir, sg.fromIdx), lang) })} · ${tr.id}`,
        rows: [
          [t('live.leavesIn'), fmtMmSs(tr.dwellLeftSec, lang)],
          [t('live.nextStationIs', { name: nameAt(sg.toIdx) }), ''],
        ] as [string, string][],
      };
      return { ...base, callout, label: t('live.atStationTag', { id: tr.id }), dwell: { timer: fmtMmSs(tr.dwellLeftSec, lang), progress: tr.dwellLeftSec / (model.dwell[sg.fromIdx] || model.dwellSec) } };
    }
    return { ...base, label: tagFor(tr.state, tr.id) };
  });

  /** the train standing at the focus station in this direction, if any */
  const standingAt = (dir: Direction): Train | undefined =>
    trains.find((tr) => {
      if (tr.dir !== dir || tr.dwellLeftSec == null) return false;
      const s = trainSegment(model, tr);
      return s.atStation && s.fromIdx === focusIdx;
    });

  /** where the next train in this direction is coming from */
  const comingFrom = (dir: Direction): string | undefined => {
    const id = standingAt(dir)?.id ?? deps.byDir[dir][0]?.trainId;
    const tr = id ? trains.find((x) => x.id === id) : undefined;
    if (!tr) return undefined;
    const s = trainSegment(model, tr);
    return t('live.fromStation', { name: nameAt(s.fromIdx) });
  };

  const selectStation = (id: string) => {
    setSelTrain(undefined);
    setSelStation(id);
    setUserFocus(null);
    setCollapsed(false);
    setNear(true);
  };
  const stepStation = (by: number) => {
    const id = model.stationIds[focusIdx + by];
    if (id) selectStation(id);
  };

  const openDeparture = (dir: Direction) => {
    const standing = standingAt(dir);
    const d = deps.byDir[dir][0];
    const id = standing?.id ?? d?.trainId;
    if (!id) return;
    if (trains.some((x) => x.id === id)) {
      setSelStation(undefined);
      setSelTrain(id);
      setNear(true);
    } else router.push(`/train/${id}`);
  };

  // playback starts by following a train (the one due at the focus station,
  // else the first one out) so it can be watched moving station to station
  const startPlayback = (fromFirstTrain = false) => {
    playback.start(fromFirstTrain);
    setSelStation(undefined);
    setNear(true);
    setFollowNext(true);
  };
  useEffect(() => {
    if (!followNext || trains.length === 0) return;
    const due = deps.byDir.SB[0]?.trainId ?? deps.byDir.NB[0]?.trainId;
    setSelTrain((trains.find((x) => x.id === due) ?? trains[0]).id);
    setFollowNext(false);
  }, [followNext, trains, deps]);

  // where the rider is relative to the line
  const nearestName = nearest ? nameAt(nearest.index) : '';
  /** every tap brings the map straight back to the rider's current GPS position (after panning away too) */
  const locate = async () => {
    const fix = user ?? (await requestLocation());
    setSelTrain(undefined);
    setSelStation(undefined);
    setNear(true);
    setLocNote(fix ? null : (await locationServicesOn()) ? 'denied' : 'gpsOff');
    setUserFocus(fix ? { lat: fix.lat, lng: fix.lng } : null);
    setRecenter((n) => n + 1);
  };
  /** locate button: on (rider shown) -> tapping turns it off and goes to the nearest metro station; off -> back to the rider */
  const followNextOff = () => setFollowNext(false);
  const onLocatePress = () => {
    if (userFocus && nearestId) {
      setHeadingUp(false);
      followNextOff();
      selectStation(nearestId);
      setRecenter((n) => n + 1);
      return;
    }
    void locate();
  };
  /** rotate button: the map turns with the phone (compass) or goes back to north up; turning it on also centres on the rider */
  const toggleHeading = async () => {
    if (headingUp) return setHeadingUp(false);
    // iPhone browsers ask for the compass here (it must come from the tap itself, before any other await)
    const allowed = await requestHeadingPermission();
    // no compass (desktop browser, or iPhone permission refused): still switch on, the map then turns by the
    // direction of travel from GPS, and the note says why it is not following the phone
    setLocNote(allowed ? null : 'noCompass');
    if (!userFocus) void locate();
    setHeadingUp(true);
  };
  // while it is on, the map follows the rider as their position updates
  useEffect(() => {
    if (userFocus && user) setUserFocus({ lat: user.lat, lng: user.lng });
    // only a new position should move the view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // "I'm on this train": share my position so others see it live (only possible near the line)
  const goLive = (tr: Train) => void startRide({ direction: tr.dir });
  // the easy way: no train or route to pick, and the rider stays on this map
  const toggleLive = async () => {
    if (ride) return rider.stop('user');
    setStarting(true);
    await startRide({ direction: auto.dir, fromStationId: auto.fromStationId }, { stay: true });
    setStarting(false);
  };

  // while live: the trip (or the rest of the line in my direction) drawn on the map
  const sess = ride;
  const iFrom = sess?.fromStationId ? model.stationIds.indexOf(sess.fromStationId) : -1;
  const iTo = sess?.toStationId ? model.stationIds.indexOf(sess.toStationId) : -1;
  const liveRoute = sess && iFrom >= 0 && iTo >= 0 ? { from: fractionOf(model, model.chainage[iFrom]), to: fractionOf(model, model.chainage[iTo]) } : null;

  // 3D only: gate pins A-D with their landmark names, for the station the camera is on (the one a followed train is at, else the focus station)
  const gateStationId = (() => {
    if (!view3d) return undefined;
    const at = train ? train.s : model.chainage[focusIdx];
    if (at == null) return undefined;
    let best = 0;
    model.chainage.forEach((c, i) => {
      if (Math.abs(c - at) < Math.abs(model.chainage[best] - at)) best = i;
    });
    return Math.abs(model.chainage[best] - at) <= 450 ? model.stationIds[best] : undefined;
  })();
  const { gates: stationGates } = useStationGates(gateStationId ?? '');
  const mapGates: MapGate[] = stationGates.flatMap((g) =>
    g.lat != null && g.lng != null ? [{ id: `${g.stationId}:${g.gate}`, letter: g.gate, label: ((lang === 'bn' ? g.landmarkBn : g.landmarkEn) ?? '').split(' · ')[0], lat: g.lat, lng: g.lng }] : [],
  );

  // 3D: hint cards along the track for the followed train around the station it is entering, standing at or just leaving (design "model 2")
  const hints: MapHints | null = (() => {
    if (!view3d || !train || !seg) return null;
    const idx = seg.atStation ? seg.fromIdx : seg.progress > 0.12 ? seg.toIdx : -1;
    const sid = idx >= 0 ? model.stationIds[idx] : undefined;
    if (!sid) return null;
    const dw = model.dwell[idx] || model.dwellSec;
    let tStop: number | null = null;
    if (train.dwellLeftSec != null && seg.atStation) tStop = now + (train.dwellLeftSec - dw) * 1000;
    else {
      const eta = etaToStation(model, train, sid);
      if (eta != null) tStop = now + eta * 1000;
    }
    if (tStop == null) return null;
    const at = (sec: number) => tStop + sec * 1000;
    const h = (sec: number) => fmtHMS(at(sec), lang);
    const past = (sec: number) => at(sec) < now;
    const platform = t('common.platform', { n: fmtNum(platformNo(train.dir, idx), lang) });
    return {
      stationId: sid,
      trainId: train.id,
      dir: train.dir,
      items: [
        { off: -300, title: t('live.hint.entered', { id: train.id }), rows: [[t('live.hint.enteredRow'), h(-32)]], past: past(-32) },
        { off: -231, title: t('live.hint.brake'), time: h(-21), past: past(-21) },
        { off: 0, title: t('live.hint.standing', { platform }), rows: [[t('live.hint.stopped'), h(0)], [t('live.hint.leaves'), h(dw)]], past: past(0) },
        { off: 120, title: t('live.hint.gone'), rows: [[t('live.hint.left'), h(dw)], [t('live.hint.clear'), h(dw + 32)]], past: past(dw) },
        { off: 231, title: t('live.hint.full'), time: h(dw + 21), past: past(dw + 21) },
      ],
    };
  })();

  // back (button or swipe gesture) steps out one layer at a time: train detail -> 3D -> picked station; only then does it leave the screen
  const canStepBack = !!selGate || !!selTrain || view3d || !!selStation;
  useFocusEffect(
    useCallback(() => {
      if (!canStepBack) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (selGate) setSelGate(undefined);
        else if (selTrain) {
          setSelTrain(undefined);
          setFollowNext(false);
        } else if (view3d) setView3d(false);
        else setSelStation(undefined);
        return true;
      });
      return () => sub.remove();
    }, [canStepBack, selGate, selTrain, view3d, selStation]),
  );

  const closedUntil = playback.closedUntil;

  // line closed: a train waits at each terminal for its first run (both on platform 1 at their terminus)
  const parked: MapTrain[] = closedUntil
    ? (['SB', 'NB'] as const).map((dir) => {
      const c = dhakaClock(closedUntil);
      const hh = String(Math.floor(c.sec / 3600)).padStart(2, '0');
      const mm = String(Math.floor((c.sec % 3600) / 60)).padStart(2, '0');
      const id = `${dir}-${hh}${mm}`;
      const at = fmtClock(c.sec, lang);
      const platform = t('common.platform', { n: fmtNum(platformNo(dir, dir === 'SB' ? 0 : lastIdx), lang) });
      return {
        id,
        dir,
        state: 'ESTIMATED',
        f: dir === 'SB' ? 0 : 1,
        women: t('live.womenCoach'),
        label: t('live.parkedTag', { id, time: at }),
        callout: { title: `${platform} · ${id}`, rows: [[t('live.hint.leaves'), at]] as [string, string][] },
      } satisfies MapTrain;
    })
    : [];

  return (
    <Screen bleed>
      <GoogleMapView
        // keeps the map credit clear of the sheet's rounded top
        creditLift={14}
        stations={list.map((s, i) => ({ id: s.id, label: stationName(s, lang), f: fractionOf(model, model.chainage[i]) }))}
        trains={[...mapTrains, ...parked]}
        selectedStation={selStation ?? (train ? undefined : focusId)}
        selectedTrain={selTrain}
        zoom={near || view3d ? ZOOM_NEAR : 1}
        focus={mapFocus}
        focusPoint={userFocus ?? undefined}
        route={liveRoute}
        hints={hints}
        gates={view3d ? mapGates : undefined}
        realMap={realMap}
        onMapStatus={setMapStatus}
        selectedGate={selGate}
        onGatePress={(id) => setSelGate((cur) => (cur === id ? undefined : id))}
        womenLabel={t('live.womenCoach')}
        // the rider's own dot is hidden once they are drawn as a train; until the direction is known the dot stays
        user={(ride && (ride.acked || (ride.direction && ride.lastF != null))) || !user ? undefined : { ...user, heading: myHeading }}
        headingUp={headingUp && myHeading != null && !view3d}
        // no separate compass button: the locate button cycles centre -> turn with phone -> north up
        tilt={view3d}
        recenterKey={recenter}
        topInset={playback.active ? 330 : 200}
        focusShiftX={70}
        onStationPress={selectStation}
        onTrainPress={(id) => {
          setSelStation(undefined);
          setSelTrain(id);
          setUserFocus(null);
          setCollapsed(false);
        }}
        errorText={t('live.mapError')}
        reserveSheet={!collapsed}
      >
        <Stack overlay="top" safe="top" padX={4} padY={2} gap={3}>
          <BrandBar
            title="Metro"
            accent="KOI"
            subtitle={t('splash.brandBn')}
            testID="brand"
          />
          <Stack direction="row" gap={2} justify="between" align="start">
            <Stack gap={2}>
              <Stack direction="row" gap={2} align="center">
                <GlassPill size="sm" icon="train" label={t('live.trainsCount', { count: trains.length })} testID="counts" />
                {/* the one live switch: a tap shares my position (go live), another tap stops; green dot while live */}
                <GlassPill
                  size="sm"
                  icon="live"
                  label={t('common.live')}
                  status={ride ? 'on' : 'off'}
                  loading={starting}
                  onPress={() => void toggleLive()}
                  accessibilityLabel={t(ride ? 'live.stopLive' : 'live.goLive')}
                  testID="live-toggle"
                />
              </Stack>
              {nearest && !train && collapsed ? <GlassPill size="sm" icon="locate" label={t('live.youAre', { m: fmtDistance(nearest.metres, lang), name: nearestName })} testID="near-you" /> : null}
            </Stack>
            <Stack gap={2}>
              <IconButton icon="box" label={view3d ? '2D' : '3D'} size="sm" elevated active={view3d} accessibilityLabel={t(view3d ? 'live.tilt2d' : 'live.tilt3d')} onPress={() => {
                // entering 3D: follow the next train so it can be watched going station to station
                if (!view3d) {
                  setSelStation(undefined);
                  setUserFocus(null);
                  setNear(true);
                  // nothing running (line closed): go to the train waiting at Uttara North
                  if (trains.length === 0 && parked[0]) setSelTrain(parked[0].id);
                  else setFollowNext(true);
                }
                setView3d((v) => !v);
              }} testID="open-3d" />
              {view3d ? (
                <IconButton icon="map" size="sm" elevated active={realMap} accessibilityLabel={t(realMap ? 'live.realMapOff' : 'live.realMapOn')} onPress={() => setRealMap(!realMap)} testID="real-map" />
              ) : null}
              {/* locate: 1st tap = the rider's GPS position, next tap = their nearest metro station, then back again */}
              <IconButton
                icon={userFocus ? 'locate' : 'locateIdle'}
                size="sm"
                elevated
                active={!!userFocus}
                accessibilityLabel={t('live.locate')}
                onPress={onLocatePress}
                testID="locate"
              />
              {/* rotate: the map turns with the phone / north up again (2D only) */}
              {!view3d ? (
                <IconButton
                  icon="navigate"
                  size="sm"
                  elevated
                  active={headingUp}
                  accessibilityLabel={t(headingUp ? 'map.northUp' : 'map.headingUp')}
                  onPress={() => void toggleHeading()}
                  testID="heading"
                />
              ) : null}
              <IconButton icon={near ? 'zoomOut' : 'zoomIn'} size="sm" elevated accessibilityLabel={t(near ? 'live.zoomOut' : 'live.zoomIn')} onPress={() => setNear((v) => !v)} testID="zoom" />
            </Stack>
          </Stack>
          {locNote ? <InfoNote icon="gpsOff" tone="danger" text={t(locNote === 'gpsOff' ? 'live.gpsOff' : locNote === 'noCompass' ? 'live.noCompass' : 'live.locationOff')} /> : null}
          {view3d && realMap && mapStatus === 'fail' ? <InfoNote icon="map" tone="danger" text={t('live.mapDataFail')} /> : null}
          {geometry === 'TO_FETCH' ? <InfoNote icon="map" text={t('live.schematicNote')} /> : null}
        </Stack>

        <Stack overlay="fill" justify="end">
          <Sheet docked withTabBar collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} maxHeight={0.5} peek={null}>
            {train && seg ? (
              <>
                <Stack direction="row" justify="between" align="center">
                  <Chip label={t('live.platformTo', { n: fmtNum(train.dir === 'SB' ? 1 : 2, lang), name: stationName(train.dir === 'SB' ? last : first, lang) })} tone="brand" />
                  <Text variant="label" tone="muted" numeric>
                    {train.id}
                  </Text>
                </Stack>
                <Stack direction="row" justify="between" align="end">
                  <Stack gap={2}>
                    <Text variant="countdown" numeric>
                      {train.dwellLeftSec != null
                        ? fmtMmSs(train.dwellLeftSec, lang)
                        : train.etaSec != null
                          ? fmtEta(train.etaSec, train.state === 'ESTIMATED' ? 'schedule' : 'live', lang)
                          : '—'}
                    </Text>
                    <StatusBadge kind={train.dwellLeftSec != null ? 'stop' : train.state === 'ESTIMATED' ? 'estimated' : 'live'} />
                  </Stack>
                  {/* the speed comes from a rider's phone: show it only while someone is live on this train, never for a timetable estimate */}
                  {train.state === 'LIVE' ? <Speedometer value={trainKmh(train)} unit={t('live.kmh')} valueLabel={fmtNum(Math.round(trainKmh(train)), lang)} size={112} testID="speedometer" /> : null}
                </Stack>
                <SegmentProgress
                  fromLabel={nameAt(seg.fromIdx)}
                  toLabel={nameAt(seg.toIdx)}
                  progress={seg.progress}
                  direction={train.dir}
                  caption={seg.atStation ? t('train.standing', { name: nameAt(seg.fromIdx) }) : t('live.nextStationIs', { name: nameAt(seg.toIdx) })}
                />
                {nearest ? (
                  (() => {
                    const eta = etaToStation(model, train, model.stationIds[nearest.index]);
                    return (
                      <Text variant="label" tone="muted">
                        {eta == null ? t('live.passedYou', { name: nearestName }) : t('live.reachesYou', { name: nearestName, eta: fmtEta(eta, train.state === 'ESTIMATED' ? 'schedule' : 'live', lang) })}
                      </Text>
                    );
                  })()
                ) : null}
                <Stack direction="row" gap={2}>
                  <Stack flex>
                    <Button label={t('train.open')} variant="secondary" size="md" fullWidth onPress={() => router.push(`/train/${train.id}`)} />
                  </Stack>
                  {!ride ? (
                    <Stack flex>
                      <Button label={t('live.goLive')} icon="train" size="md" fullWidth onPress={() => goLive(train)} testID="go-live" />
                    </Stack>
                  ) : null}
                </Stack>
              </>
            ) : focus ? (
              <>
                <Stack direction="row" justify="between" align="center">
                  <Text variant="title" weight={700}>
                    {closedUntil ? t('live.closedShort') : t('live.runningTitle')}
                  </Text>
                  <Chip label={t('live.trainsCount', { count: trains.length })} tone="brand" icon="train" />
                </Stack>
                <StationHeader
                  compact
                  name={stationName(focus, lang)}
                  altName={stationAltName(focus, lang)}
                  orderLabel={t('common.stationNo', { n: fmtNum(focus.order, lang), total: fmtNum(list.length, lang) })}
                  onPress={() => router.push(`/station/${focusId}`)}
                  onPrev={focusIdx > 0 ? () => stepStation(-1) : undefined}
                  onNext={focusIdx >= 0 && focusIdx < model.stationIds.length - 1 ? () => stepStation(1) : undefined}
                  prevLabel={t('live.prevStation')}
                  nextLabel={t('live.nextStation')}
                  testID="station-header"
                />
                {(['SB', 'NB'] as const)
                  .filter((dir) => !deps.isTerminusFor[dir])
                  .map((dir, i, arr) => {
                    const d = deps.byDir[dir][0] ?? bestByDir[dir] ?? undefined;
                    const standing = standingAt(dir);
                    const platform = t('common.platform', { n: fmtNum(dir === 'SB' ? 1 : 2, lang) });
                    return (
                      <NextTrainRow
                        key={dir}
                        direction={dir}
                        title={t(`timetable.${dir}`)}
                        subtitle={comingFrom(dir) ?? platform}
                        eta={d ? fmtEtaAt(d.etaSec, d.atSec, d.source, lang) : undefined}
                        source={d?.source}
                        dwell={standing?.dwellLeftSec != null ? { countdown: fmtMmSs(standing.dwellLeftSec, lang), caption: t('live.leavesIn') } : undefined}
                        emptyText={t('station.noService')}
                        onPress={standing || d?.trainId ? () => openDeparture(dir) : undefined}
                        divider={i < arr.length - 1}
                        testID={`next-${dir}`}
                      />
                    );
                  })}
              </>
            ) : null}
          </Sheet>
        </Stack>
      </GoogleMapView>
    </Screen>
  );
}
