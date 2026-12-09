import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ScreenHeader } from '@/components/metro';
import { Button, Screen, Segmented, Text } from '@/components/ui';
import { useNow } from '@/features/common/useNow';
import { stationName, useStations } from '@/features/stations/useStations';
import { useRunModel, useTimetable } from '@/features/timetable/useTimetable';
import { useT } from '@/i18n';
import { fmtClock } from '@/lib/fmt';
import { goBack } from '@/lib/nav';
import { dayTypeOf, dhakaClock, resolveDayType, runStops, terminalDepartures } from '@/lib/schedule';
import type { Direction, ServiceDayType } from '@/models';
import { useTheme } from '@/theme/useTheme';

const NAME_W = 112;
const COL_W = 62;
const ROW_H = 36;

/** Whole-day chart: one row per station (in travel order), one column per train, the time it reaches the station. */
export default function TimetableChartScreen() {
  const { t, lang } = useT();
  const { c } = useTheme();
  const tt = useTimetable();
  const model = useRunModel();
  const { byId } = useStations();
  const now = useNow(30000);
  const today = resolveDayType(dayTypeOf(tt, now), tt);
  const [day, setDay] = useState<ServiceDayType>(today);
  const [dir, setDir] = useState<Direction>('SB');
  const nowSec = dhakaClock(now).sec;

  const cols = useMemo(
    () => terminalDepartures(tt, day, dir).map((d) => ({ id: d.trainId, stops: runStops(model, dir, d.departSec) })),
    [tt, model, day, dir],
  );
  const rows = cols[0]?.stops.map((s) => s.stationId) ?? [];

  const timeOnly = (sec: number) => {
    const parts = fmtClock(sec, lang).split(' ');
    return lang === 'bn' ? parts[1] : parts[0];
  };
  const border = { borderBottomWidth: 1, borderBottomColor: c.surfaceAlt };

  return (
    <Screen scroll gap={4}>
      <ScreenHeader title={t('timetable.chartTitle')} onBack={() => goBack()} backLabel={t('common.back')} />
      <Segmented<ServiceDayType> value={day} onChange={setDay} options={(['sun_thu', 'fri', 'sat'] as const).map((d) => ({ value: d, label: t(`timetable.${d}`) }))} testID="day" />
      <Button label={t(`timetable.${dir}`)} icon="swap" variant="secondary" fullWidth onPress={() => setDir(dir === 'SB' ? 'NB' : 'SB')} testID="dir" />
      <Text variant="micro" tone="muted">{t('timetable.chartHint')}</Text>
      <View style={{ flexDirection: 'row', backgroundColor: c.surface, borderRadius: 14, overflow: 'hidden' }}>
        <View style={{ width: NAME_W, backgroundColor: c.surfaceAlt }}>
          {rows.map((id) => (
            <View key={id} style={{ height: ROW_H, justifyContent: 'center', paddingHorizontal: 8 }}>
              <Text variant="label" weight={700} numberOfLines={1}>{byId[id] ? stationName(byId[id], lang) : id}</Text>
            </View>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={{ flexDirection: 'row' }}>
            {cols.map((col) => {
              const gone = day === today && col.stops[col.stops.length - 1].arriveSec < nowSec;
              return (
                <View key={col.id} style={{ width: COL_W, opacity: gone ? 0.4 : 1 }}>
                  {col.stops.map((s) => (
                    <View key={s.stationId} style={[{ height: ROW_H, alignItems: 'center', justifyContent: 'center' }, border]}>
                      <Text variant="label">{timeOnly(s.arriveSec)}</Text>
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </Screen>
  );
}
