import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform } from 'react-native';

import { ScreenHeader } from '@/components/metro';
import { Button, Card, IconTile, ListRow, Screen, SectionLabel, Segmented, SwitchRow, Text, TextField } from '@/components/ui';
import { useT } from '@/i18n';
import type { Lang, ThemeMode } from '@/models';
import { enableNotifications } from '@/features/notify/notify';
import { canSelfUpdate, installedVersionLabel } from '@/features/update/appUpdate';
import { useAppUpdate } from '@/features/update/useAppUpdate';
import { disableBackgroundRide, enableBackgroundRide } from '@/features/ride/backgroundRide';
import { openAppSettings, showAlert } from '@/lib/alert';
import { useSettings } from '@/store/settings';
import { useSurvey } from '@/store/survey';

/** The maker of the app, shown under About. Name and role only. */
const DEVELOPER = {
  name: 'MD Shariful Aman',
  role: 'Software Developer',
} as const;

export default function MoreScreen() {
  const { t, lang } = useT();
  const router = useRouter();
  const themeMode = useSettings((s) => s.themeMode);
  const notifications = useSettings((s) => s.notifications);
  const shareRides = useSettings((s) => s.shareRides);
  const autoBg = useSettings((s) => s.autoRideBackground);
  // prominent disclosure first (store policy), then the "Always" location prompt; off = stop at once
  const toggleAutoBg = (on: boolean) => {
    if (!on) {
      useSettings.getState().setAutoRideBackground(false);
      void disableBackgroundRide();
      return;
    }
    showAlert(t('more.autoBgTitle'), t('more.autoBgExplain'), t('common.cancel'), {
      label: t('more.autoBgAllow'),
      onPress: () =>
        void enableBackgroundRide().then((ok) => {
          useSettings.getState().setAutoRideBackground(ok);
          if (!ok) showAlert(t('more.autoBgTitle'), t('more.autoBgDenied'), t('rider.ok'), { label: t('rider.openSettings'), onPress: openAppSettings });
        }),
    });
  };
  const { setLang, setThemeMode, setNotifications } = useSettings.getState();
  const upd = useAppUpdate();
  const updateSub =
    upd.status === 'checking' ? t('update.checking')
    : upd.status === 'downloading' ? t('update.downloading', { pct: Math.round(upd.progress * 100) })
    : upd.status === 'error' ? t('update.error')
    : upd.update ? t('update.available')
    : upd.upToDate ? t('update.upToDate')
    : t('update.check');
  const onUpdateRow = () => {
    if (upd.status === 'checking' || upd.status === 'downloading') return;
    if (upd.update) void upd.install();
    else void upd.check().then((u) => u && void useAppUpdate.getState().install());
  };
  const [showCredits, setShowCredits] = useState(false);
  const taps = useRef({ n: 0, at: 0 });
  // tester / dev tools (database, survey, ride recorder, gallery) are hidden in a release build until the tester PIN is entered
  const unlocked = useSurvey((s) => s.unlocked);
  const tester = __DEV__ || unlocked;
  const [askPin, setAskPin] = useState(false);
  const [pin, setPin] = useState('');
  const [pinBad, setPinBad] = useState(false);
  const TESTER_PIN = process.env.EXPO_PUBLIC_TESTER_PIN ?? '';
  const tryPin = () => {
    if (pin === TESTER_PIN) {
      useSurvey.getState().unlock();
      setAskPin(false);
      setPin('');
      setPinBad(false);
    } else setPinBad(true);
  };
  return (
    <Screen scroll gap={4} withTabBar>
      <ScreenHeader title={t('more.title')} />
      <SectionLabel text={t('more.language')} />
      <Segmented<Lang> value={lang} onChange={setLang} options={[{ value: 'bn', label: 'বাংলা' }, { value: 'en', label: 'English' }]} testID="lang" />
      <SectionLabel text={t('more.theme')} />
      <Segmented<ThemeMode>
        value={themeMode}
        onChange={setThemeMode}
        testID="theme"
        options={[
          { value: 'system', label: t('more.themeSystem') },
          { value: 'light', label: t('more.themeLight') },
          { value: 'dark', label: t('more.themeDark') },
        ]}
      />
      <Card padding={3}>
        <SwitchRow label={t('more.shareRides')} subtitle={t('more.shareRidesSub')} value={shareRides} onValueChange={useSettings.getState().setShareRides} divider testID="share-switch" />
        {/* background geofencing needs the native app: browsers (and iPhone home-screen web apps) cannot run it */}
        {Platform.OS !== 'web' ? (
          <SwitchRow label={t('more.autoBg')} subtitle={t('more.autoBgSub')} value={autoBg} onValueChange={toggleAutoBg} divider testID="auto-bg-switch" />
        ) : null}
        <ListRow title={t('more.notifications')} leading={<IconTile icon="bell" tone="neutral" />} chevron divider onPress={() => router.push('/notifications')} testID="more-notifications" />
        <ListRow title={t('more.timetable')} leading={<IconTile icon="calendar" tone="neutral" />} chevron divider onPress={() => router.push('/timetable')} />
        {tester ? <ListRow title={t('more.database')} subtitle={t('more.databaseSub')} leading={<IconTile icon="layers" tone="neutral" />} chevron divider onPress={() => router.push('/database')} testID="more-db" /> : null}
        {tester ? <ListRow title={t('more.helpSurvey')} subtitle={t('more.helpSurveySub')} leading={<IconTile icon="gate" tone="neutral" />} chevron divider onPress={() => router.push('/help-survey')} testID="more-help-survey" /> : null}
        <ListRow title={t('more.privacy')} leading={<IconTile icon="shield" tone="neutral" />} subtitle={t('rider.explain3')} divider />
        <ListRow title={t('more.about')} leading={<IconTile icon="info" tone="neutral" />} chevron divider onPress={() => {
          setShowCredits((v) => !v);
          // seven quick taps on About open the field tools in a release build
          const now = Date.now();
          taps.current = now - taps.current.at < 1500 ? { n: taps.current.n + 1, at: now } : { n: 1, at: now };
          if (taps.current.n >= 7 && !tester) {
            taps.current = { n: 0, at: 0 };
            if (TESTER_PIN) setAskPin(true);
            else useSurvey.getState().unlock();
          }
        }} />
        {canSelfUpdate ? (
          <ListRow title={`${t('update.row')} ${installedVersionLabel()}`} subtitle={updateSub} leading={<IconTile icon="info" tone="neutral" />} chevron divider onPress={onUpdateRow} testID="more-update" />
        ) : null}
        {showCredits ? (
          <>
            <Text variant="label" tone="muted">{t('more.credits')}</Text>
            <ListRow title={DEVELOPER.name} subtitle={`${t('more.builtBy')} · ${DEVELOPER.role}`} leading={<IconTile icon="info" tone="neutral" />} divider />
          </>
        ) : null}
        {askPin && !tester ? (
          <>
            <TextField label={t('more.devPin')} value={pin} onChangeText={(v) => { setPin(v); setPinBad(false); }} keyboardType="numeric" maxLength={12} autoFocus testID="tester-pin" />
            {pinBad ? <Text variant="label" tone="muted">{t('more.devPinBad')}</Text> : null}
            <Button label={t('more.devUnlock')} size="md" onPress={tryPin} testID="tester-pin-ok" />
          </>
        ) : null}
        {tester ? <ListRow title={t('more.report')} leading={<IconTile icon="bell" tone="neutral" />} divider /> : null}
        {tester ? <ListRow title={t('more.gallery')} leading={<IconTile icon="layers" tone="neutral" />} chevron divider={!__DEV__} onPress={() => router.push('/dev/gallery')} /> : null}
        {unlocked && !__DEV__ ? <ListRow title={t('more.devOn')} subtitle={t('more.devOff')} leading={<IconTile icon="lock" tone="neutral" />} onPress={() => useSurvey.getState().lock()} testID="tester-off" /> : null}
      </Card>
    </Screen>
  );
}
