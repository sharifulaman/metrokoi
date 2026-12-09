import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ScreenHeader } from '@/components/metro';
import { Button, Card, Screen, Segmented, Stack, Text } from '@/components/ui';
import { RideRecorder } from '@/features/survey/RideRecorder';
import { SurveyTool } from '@/features/survey/SurveyTool';
import { useT } from '@/i18n';
import { goBack } from '@/lib/nav';
import { useSettings } from '@/store/settings';
import { useSurvey } from '@/store/survey';

/** Open to every rider: what is collected is explained once, then the same gate survey the team uses. */
export default function HelpSurveyScreen() {
  const { t } = useT();
  const { station } = useLocalSearchParams<{ station?: string }>();
  const consent = useSettings((s) => s.surveyConsent);
  // the team (dev build, or unlocked with 7 taps on About) also gets the ride recorder, in the same screen
  const unlocked = useSurvey((s) => s.unlocked);
  const team = __DEV__ || unlocked;
  const [tool, setTool] = useState<'gates' | 'ride'>('gates');

  return (
    <Screen scroll gap={4}>
      <ScreenHeader title={t('helpSurvey.title')} onBack={() => goBack()} backLabel={t('common.back')} />
      {consent ? (
        <Stack gap={3}>
          {team ? <Segmented<'gates' | 'ride'> value={tool} onChange={setTool} options={[{ value: 'gates', label: 'Gate survey' }, { value: 'ride', label: 'Ride recorder' }]} /> : null}
          {tool === 'ride' && team ? <RideRecorder /> : <SurveyTool initialStation={station} />}
        </Stack>
      ) : (
        <Card padding={4}>
          <Stack gap={3}>
            <Text>{t('helpSurvey.why')}</Text>
            <Text tone="muted">{t('helpSurvey.collects')}</Text>
            <Text tone="muted">{t('helpSurvey.review')}</Text>
            <Button label={t('helpSurvey.agree')} fullWidth onPress={() => useSettings.getState().setSurveyConsent(true)} testID="survey-agree" />
            <Button label={t('helpSurvey.later')} variant="secondary" fullWidth onPress={() => goBack()} />
          </Stack>
        </Card>
      )}
    </Screen>
  );
}
