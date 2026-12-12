import { useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/metro';
import { Card, InfoNote, Segmented, Text } from '@/components/ui';
import { useNow } from '@/features/common/useNow';
import { stationName, useStations } from '@/features/stations/useStations';
import { useRunModel, useTimetable } from '@/features/timetable/useTimetable';
import { useT } from '@/i18n';
import { fmtClock, fmtNum } from '@/lib/fmt';
import { goBack } from '@/lib/nav';
import { dayTypeOf, dhakaClock, resolveDayType, stationDaySchedule, type StationTrainTime } from '@/lib/schedule';
import type { Direction, ServiceDayType } from '@/models';
import { useResponsive } from '@/theme/useResponsive';
import { useTheme } from '@/theme/useTheme';

/**
 * A station's whole day: every scheduled train in one direction, grouped by hour. On today's timetable the trains
 * already gone are faded, the next one is highlighted, and the list opens scrolled to the current hour.
 */
export default function StationScheduleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useT();
  const { c } = useTheme();
  const { gutter } = useResponsive();
  const insets = useSafeAreaInsets();
  const tt = useTimetable();
  const model = useRunModel();
  const { byId, first, last } = useStations();
  const now = useNow(30000);
  const today = resolveDayType(dayTypeOf(tt, now), tt);
  const [day, setDay] = useState<ServiceDayType>(today);

  // a terminus only has trains leaving one way
  const idx = model.stationIds.indexOf(id);
  const dirs: Direction[] = idx === 0 ? ['SB'] : idx === model.stationIds.length - 1 ? ['NB'] : ['SB', 'NB'];
  const [dirPick, setDir] = useState<Direction>(dirs[0]);
  const dir = dirs.includes(dirPick) ? dirPick : dirs[0];

  const trains = useMemo(() => stationDaySchedule(tt, model, id, day, dir), [tt, model, id, day, dir]);
  const isToday = day === today;
  const nowSec = dhakaClock(now).sec;
  const nextIdx = isToday ? trains.findIndex((x) => x.departSec >= nowSec) : -1;
  const nextHour = nextIdx >= 0 ? Math.floor(trains[nextIdx].departSec / 3600) : -1;

  const hours = useMemo(() => {
    const out: { hour: number; items: { train: StationTrainTime; i: number }[] }[] = [];
    trains.forEach((train, i) => {
      const hour = Math.floor(train.departSec / 3600);
      if (out.length === 0 || out[out.length - 1].hour !== hour) out.push({ hour, items: [] });
      out[out.length - 1].items.push({ train, i });
    });
    return out;
  }, [trains]);

  // open at the current hour once per day / direction picked
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolledFor = useRef('');
  const key = `${day}:${dir}`;
  useEffect(() => {
    if (scrolledFor.current !== key && nextHour < 0) {
      scroll.current?.scrollTo({ y: 0, animated: false });
      scrolledFor.current = key;
    }
  }, [key, nextHour]);

  const st = byId[id];
  if (!st) return null;

  const timeOnly = (sec: number) => {
    const parts = fmtClock(sec, lang).split(' ');
    return lang === 'bn' ? parts[1] : parts[0];
  };
  const hourLabel = (h: number) => (lang === 'bn' ? fmtClock(h * 3600, lang).replace(/:০০$/, 'টা') : fmtClock(h * 3600, lang).replace(':00', ''));
  const towards = stationName(dir === 'SB' ? last : first, lang);
  const next = nextIdx >= 0 ? trains[nextIdx] : null;
  const waitMin = next ? Math.max(0, Math.round((next.arriveSec - nowSec) / 60)) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: gutter, paddingBottom: insets.bottom + 24, gap: 14 }}>
        <ScreenHeader title={stationName(st, lang)} onBack={() => goBack()} backLabel={t('common.back')} />
        <Segmented<ServiceDayType>
          value={day}
          onChange={setDay}
          options={(['sun_thu', 'fri', 'sat'] as const).map((d) => ({ value: d, label: d === today ? `${t(`timetable.${d}`)} · ${t('common.today')}` : t(`timetable.${d}`) }))}
          testID="day"
        />
        {dirs.length > 1 ? (
          <Segmented<Direction> value={dir} onChange={setDir} options={dirs.map((d) => ({ value: d, label: t(`timetable.${d}`) }))} testID="dir" />
        ) : null}


        {hours.map((h) => {
          const current = h.hour === nextHour;
          return (
            <View
              key={`${key}-${h.hour}`}
              testID={current ? 'hour-current' : undefined}
              onLayout={
                current
                  ? (e) => {
                      if (scrolledFor.current === key) return;
                      scrolledFor.current = key;
                      scroll.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 12), animated: false });
                    }
                  : undefined
              }
              style={{ padding: 12, gap: 8, borderRadius: 18, backgroundColor: current ? c.brandTint : c.surface, borderWidth: current ? 1.5 : 1, borderColor: current ? c.brand : c.outline }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text weight={700} tone={current ? 'brand' : 'ink'}>
                  {hourLabel(h.hour)}
                </Text>
                {current ? (
                  <Text variant="label" tone="muted">
                    {t('timetable.current')}
                  </Text>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {h.items.map(({ train, i }) => {
                  const gone = isToday && nextIdx >= 0 ? i < nextIdx : isToday && nextIdx < 0;
                  const isNext = i === nextIdx;
                  return (
                    <View
                      key={train.trainId}
                      accessibilityLabel={fmtClock(train.departSec, lang)}
                      style={{
                        minWidth: 58,
                        alignItems: 'center',
                        paddingVertical: 6,
                        paddingHorizontal: 10,
                        borderRadius: 12,
                        backgroundColor: isNext ? c.brandSolid : c.surfaceAlt,
                        opacity: gone ? 0.45 : 1,
                      }}
                    >
                      <Text size={15} lh={1.3} weight={isNext ? 700 : 600} color={isNext ? c.onBrandSolid : undefined} tone={isNext ? undefined : 'ink'} numeric>
                        {timeOnly(train.departSec)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}

        <InfoNote text={t('timetable.holiday')} />
      </ScrollView>
    </View>
  );
}
