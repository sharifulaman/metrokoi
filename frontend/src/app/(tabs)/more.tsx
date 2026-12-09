import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { ScreenHeader } from '@/components/metro';
import { Card, IconTile, InfoNote, ListRow, Screen, SectionLabel, Segmented, SwitchRow, Text } from '@/components/ui';
import { useT } from '@/i18n';
import type { Lang, ThemeMode } from '@/models';
import { enableNotifications } from '@/features/notify/notify';
import { disableBackgroundRide, enableBackgroundRide } from '@/features/ride/backgroundRide';
import { openAppSettings, showAlert } from '@/lib/alert';
import { useSettings } from '@/store/settings';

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
  const [showCredits, setShowCredits] = useState(false);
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
        <SwitchRow label={t('more.notifications')} value={notifications} onValueChange={(on) => (on ? void enableNotifications().then(setNotifications) : setNotifications(false))} divider />
        <ListRow title={t('more.timetable')} leading={<IconTile icon="calendar" tone="neutral" />} chevron divider onPress={() => router.push('/timetable')} />
        <ListRow title={t('more.database')} subtitle={t('more.databaseSub')} leading={<IconTile icon="layers" tone="neutral" />} chevron divider onPress={() => router.push('/database')} testID="more-db" />
        <ListRow title={t('more.privacy')} leading={<IconTile icon="shield" tone="neutral" />} subtitle={t('rider.explain3')} divider />
        <ListRow title={t('more.about')} leading={<IconTile icon="info" tone="neutral" />} chevron divider onPress={() => setShowCredits((v) => !v)} />
        {showCredits ? <Text variant="label" tone="muted">{t('more.credits')}</Text> : null}
        <ListRow title={t('more.report')} leading={<IconTile icon="bell" tone="neutral" />} divider />
        {__DEV__ ? <ListRow title="Field tools (gate survey, ride recorder)" leading={<IconTile icon="pin" tone="neutral" />} chevron divider onPress={() => router.push('/dev/field')} /> : null}
        {__DEV__ ? <ListRow title={t('more.gallery')} leading={<IconTile icon="layers" tone="neutral" />} chevron onPress={() => router.push('/dev/gallery')} /> : null}
      </Card>
      <InfoNote text={t('app.unofficial')} />
    </Screen>
  );
}
