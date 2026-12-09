import { ScreenHeader } from '@/components/metro';
import { Card, InfoNote, Screen, SwitchRow } from '@/components/ui';
import { enableNotifications } from '@/features/notify/notify';
import { useT } from '@/i18n';
import { goBack } from '@/lib/nav';
import { NOTIFY_TYPES, useSettings } from '@/store/settings';

/** One simple list: every kind of notification with its own switch, under one master switch. */
export default function NotificationsScreen() {
  const { t } = useT();
  const master = useSettings((s) => s.notifications);
  const types = useSettings((s) => s.notifyTypes);
  const { setNotifications, setNotifyType } = useSettings.getState();

  return (
    <Screen scroll gap={4}>
      <ScreenHeader title={t('notifySettings.title')} onBack={() => goBack()} backLabel={t('common.back')} />
      <Card padding={3}>
        <SwitchRow
          label={t('notifySettings.master')}
          subtitle={t('notifySettings.masterSub')}
          value={master}
          onValueChange={(on) => (on ? void enableNotifications().then(setNotifications) : setNotifications(false))}
          testID="notif-master"
        />
      </Card>
      <Card padding={3}>
        {NOTIFY_TYPES.map((k, i) => (
          <SwitchRow
            key={k}
            label={t(`notifySettings.${k}`)}
            subtitle={t(`notifySettings.${k}Sub`)}
            value={master && types[k]}
            disabled={!master}
            onValueChange={(on) => setNotifyType(k, on)}
            divider={i < NOTIFY_TYPES.length - 1}
            testID={`notif-${k}`}
          />
        ))}
      </Card>
      <InfoNote text={t('app.unofficial')} />
    </Screen>
  );
}
