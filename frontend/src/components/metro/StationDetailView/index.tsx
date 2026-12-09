import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useResponsive } from '@/theme/useResponsive';
import { useTheme } from '@/theme/useTheme';

import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Text } from '../../ui/Text';

import type { StationDetailViewProps } from './types';

const ART = require('../../../../assets/maps/live-station.webp');
/** Where gates A–D stand on the station picture (390 x 844 art, tip of the pin), as in the live-map station view. */
const GATE_SPOTS = [
  { x: 154, y: 316 },
  { x: 289, y: 272 },
  { x: 103, y: 261 },
  { x: 230, y: 223 },
] as const;
const ART_TOP = 70;
const blur = Platform.OS === 'web' ? ({ backdropFilter: 'blur(12px)' } as object) : {};

/** Station detail (design ১৫): 3D map header, both directions' next trains, facts, journey / 3D buttons. */
export function StationDetailView(p: StationDetailViewProps) {
  const { c } = useTheme();
  const { gutter } = useResponsive();
  const insets = useSafeAreaInsets();
  const sv = p.services;
  // both dropdowns start closed, so the train times stay near the top
  const [open, setOpen] = useState({ shops: false, atms: false });
  const glass = { position: 'absolute' as const, top: 22 + insets.top, width: 46, height: 46, borderRadius: 23, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: c.glassMap, boxShadow: '0 4px 14px rgba(14,26,22,0.16)' };
  return (
    <View testID={p.testID} style={{ flex: 1, backgroundColor: c.bg }}>
      {/* the map header takes whatever height the details below do not need, so a tall phone shows no empty band */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 4 }}>
        <View style={{ minHeight: 262, flexGrow: 1, overflow: 'hidden' }}>
          {p.map ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>{p.map}</View> : <Image source={ART} resizeMode="stretch" style={{ position: 'absolute', left: 0, top: -70, width: '100%', height: 844 }} />}
          <Svg width="100%" height={70} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="sdfade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.bg} stopOpacity={0} />
                <Stop offset="1" stopColor={c.bg} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="70" fill="url(#sdfade)" />
          </Svg>
          {p.trainTag && !p.map ? (
            <View style={{ position: 'absolute', left: 0, right: 0, top: 168 - 24, alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#0B0F0E', borderWidth: 1.5, borderColor: '#F2C230' }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#F59E0B' }} />
                <Text size={11.5} lh={1.3} weight={700} color="#FFFFFF">
                  {p.trainTag}
                </Text>
              </View>
            </View>
          ) : null}
          {!p.map && p.gatePins
            ? p.gatePins.slice(0, GATE_SPOTS.length).map((g, i) => (
                <View key={g.letter} pointerEvents="box-none" style={{ position: 'absolute', left: (GATE_SPOTS[i].x / 390) * 100 + '%', top: GATE_SPOTS[i].y - ART_TOP - 44, width: 160, marginLeft: -80, alignItems: 'center' }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={g.letter + ' ' + g.label} onPress={g.onPress} style={{ alignItems: 'center' }}>
                    <View style={{ width: g.selected ? 38 : 30, height: g.selected ? 38 : 30, borderRadius: 19, backgroundColor: g.selected ? c.brandDeep : c.brandSolid, borderWidth: 2.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 10px rgba(14,26,22,0.35)' }}>
                      <Text size={g.selected ? 17 : 14} lh={1.2} weight={700} color="#FFFFFF">
                        {g.letter}
                      </Text>
                    </View>
                    <View style={{ width: 2, height: 8, backgroundColor: g.selected ? c.brandDeep : c.brandSolid }} />
                    {g.selected && g.label ? (
                      <View style={{ marginTop: 2, maxWidth: 160, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: c.brandDeep }}>
                        <Text size={11} lh={1.3} weight={700} color="#FFFFFF" align="center">
                          {g.label}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                </View>
              ))
            : null}
          <Pressable accessibilityRole="button" accessibilityLabel={p.backLabel} onPress={p.onBack} style={[glass, { left: 16 }, blur]}>
            <Icon name="back" size={22} color={c.ink} />
          </Pressable>
          {p.tilt ? (
            <Pressable accessibilityRole="button" accessibilityLabel={p.tilt.label} accessibilityState={{ selected: p.tilt.active }} onPress={p.tilt.onPress} style={[glass, { right: 72, backgroundColor: p.tilt.active ? c.brandSolid : c.glassMap }, blur]}>
              <Text size={14} lh={1.2} weight={700} color={p.tilt.active ? c.onBrandSolid : c.ink}>
                {p.tilt.active ? '2D' : '3D'}
              </Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={p.favouriteLabel} onPress={p.onFavourite} style={[glass, { right: 16 }, blur]}>
            <Icon name="star" size={22} color={p.favourite ? '#F2A900' : c.ink} />
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: gutter, marginTop: -2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: c.brandSolid, alignItems: 'center', justifyContent: 'center' }}>
              <Text size={14} lh={1.2} weight={700} color={c.onBrandSolid} numeric>
                {p.order}
              </Text>
            </View>
            <Text size={13} lh={1.4} weight={600} tone="muted">
              {p.lineLine}
            </Text>
          </View>
          <Text size={32} lh={1.25} weight={700}>
            {p.name}
          </Text>

          {sv ? (
            <View testID="station-services" style={{ marginTop: 4 }}>
              {[
                { key: 'shops' as const, title: sv.shopsTitle, count: sv.shopsCount, empty: sv.noShops, rows: sv.shops },
                { key: 'atms' as const, title: sv.atmsTitle, count: sv.atmsCount, empty: sv.noAtms, rows: sv.atms },
              ].map((box) => (
                <View key={box.key} style={{ marginTop: 8, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.outline }}>
                  <Pressable accessibilityRole="button" aria-expanded={open[box.key]} onPress={() => setOpen((o) => ({ ...o, [box.key]: !o[box.key] }))} testID={'station-' + box.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 14 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text size={15} lh={1.4} weight={700}>
                        {box.title}
                      </Text>
                    </View>
                    <View style={{ minWidth: 28, paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.surfaceAlt }}>
                      <Text size={12.5} lh={1.4} weight={700} tone="muted" align="center" numeric>
                        {box.count}
                      </Text>
                    </View>
                    {/* the one chevron we have points right: turned down when closed, up when open */}
                    <View style={{ transform: [{ rotate: open[box.key] ? '-90deg' : '90deg' }] }}>
                      <Icon name="chevron" size={20} color={c.brandSolid} />
                    </View>
                  </Pressable>
                  {open[box.key] ? (
                    <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
                      {box.rows.length === 0 ? (
                        <Text size={13} lh={1.4} tone="muted">
                          {box.empty}
                        </Text>
                      ) : (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {box.rows.map((r) => (
                            <View key={r.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: c.surfaceAlt }}>
                              <Text size={13} lh={1.4} weight={600}>
                                {r.name}
                              </Text>
                              {r.where ? (
                                <Text size={12} lh={1.4} tone="muted">
                                  {r.where}
                                </Text>
                              ) : null}
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          {p.dirs.map((d, di) => (
            <View key={d.key} testID={'platform-' + d.key} style={{ marginTop: di === 0 ? 12 : 8, padding: 12, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.outline }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 2 }}>
                <Text size={15} lh={1.4} weight={700}>
                  {d.title}
                </Text>
                <View style={{ paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999, backgroundColor: c.surfaceAlt }}>
                  <Text size={12.5} lh={1.4} weight={600} tone="muted">
                    {d.platform}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {d.tiles.slice(0, 3).map((tile, i) => (
                  <View key={i} style={{ flex: i === 0 ? 1.35 : 1, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, backgroundColor: tile.live ? c.liveTint : c.surfaceAlt }}>
                    <Text size={i === 0 ? 22 : 17} lh={1.25} weight={700} tone={tile.live ? 'live' : 'muted'} numeric numberOfLines={1}>
                      {tile.value}
                    </Text>
                    <Text size={11.5} lh={1.3} weight={600} tone={tile.live ? 'live' : 'muted'}>
                      {tile.caption}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ))}

          {p.fullDay ? (
            <View style={{ marginTop: 8 }}>
              <Button label={p.fullDay.label} icon="clock" variant="secondary" fullWidth height={46} onPress={p.fullDay.onPress} testID="station-full-day" />
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            {p.facts.map((f) => (
              <Pressable key={f.label} disabled={!f.onPress} onPress={f.onPress} accessibilityRole={f.onPress ? 'button' : undefined} style={{ flex: 1, gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: f.active ? c.brandTint : c.surfaceAlt, borderWidth: f.active ? 1.5 : 0, borderColor: c.brand }}>
                <Icon name={f.icon} size={19} color={c.brandSolid} strokeWidth={2.1} />
                <Text size={15} lh={1.3} weight={700} numberOfLines={1}>
                  {f.value}
                </Text>
                <Text size={11.5} lh={1.3} tone="muted" numberOfLines={1}>
                  {f.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <View style={{ flex: 1.4 }}>
              <Button label={p.journeyLabel} icon="route" fullWidth height={52} onPress={p.onJourney} />
            </View>
            {p.view3dLabel && p.onView3d ? (
            <View style={{ flex: 1 }}>
                <Button label={p.view3dLabel} icon="layers" variant="secondary" fullWidth height={52} onPress={p.onView3d} />
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

export type { StationDetailViewProps } from './types';
