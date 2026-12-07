import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams } from 'expo-router';
import { HeaderButton } from '@/components/HeaderButton';
import { TimePicker } from '@/components/TimePicker';
import { useGoBack } from '@/lib/navigation';
import { showAlert } from '@/lib/alert';
import { makeStyles, useColors } from '@/lib/theme';
import { usePing, useSetPingTime } from '@/hooks/usePings';
import { useProfile } from '@/hooks/useProfile';
import { useSuggestTime, useTimeSuggestions } from '@/hooks/useTimeSuggestions';
import { SetPingTimeSchema, SuggestTimeSchema } from '@/schemas';
import { defaultMeetupTime, formatMeetupTime } from '@/utils/meetupTime';

const DAY = 24 * 60 * 60 * 1000;

// The pinger sets the meetup time; anyone else suggests another one.
export default function PingTimeSheet() {
  const { pingId } = useLocalSearchParams<{ pingId: string }>();
  const { data: ping } = usePing(pingId);
  const { data: profile } = useProfile();
  const { data: suggestions } = useTimeSuggestions(pingId);

  if (!ping || !profile || !suggestions) {
    return <Loading />;
  }

  const isPinger = ping.created_by === profile.id;
  const mine = suggestions.find((s) => s.user_id === profile.id);
  const start = [mine?.suggested_time, ping.proposed_time]
    .map((t) => (t ? new Date(t) : null))
    .find((d) => d && d.getTime() > Date.now()) ?? defaultMeetupTime();

  return (
    <PingTimeForm
      pingId={pingId}
      isPinger={isPinger}
      currentTime={ping.proposed_time}
      initial={start}
    />
  );
}

function Loading() {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.container}>
      <ActivityIndicator style={{ flex: 1 }} color={colors.accent} />
    </View>
  );
}

function PingTimeForm({ pingId, isPinger, currentTime, initial }: {
  pingId: string;
  isPinger: boolean;
  currentTime: string | null;
  initial: Date;
}) {
  const styles = useStyles();
  const goBack = useGoBack({ pathname: '/(app)/(feed)/ping/[id]', params: { id: pingId } });
  const [time, setTime] = useState(initial);
  const { mutateAsync: setPingTime, isPending: isSetting } = useSetPingTime();
  const { mutateAsync: suggestTime, isPending: isSuggesting } = useSuggestTime();

  async function submit() {
    const iso = time.toISOString();
    const parsed = isPinger
      ? SetPingTimeSchema.safeParse({ ping_id: pingId, proposed_time: iso })
      : SuggestTimeSchema.safeParse({ ping_id: pingId, suggested_time: iso });
    if (!parsed.success) {
      showAlert('Pick another time', parsed.error.issues[0]?.message ?? 'This time is not available.');
      return;
    }
    try {
      if (isPinger) await setPingTime({ ping_id: pingId, proposed_time: iso });
      else await suggestTime({ ping_id: pingId, suggested_time: iso });
      goBack();
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Could not save the time.');
    }
  }

  const now = new Date();
  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen
        options={{
          title: isPinger ? 'Meetup time' : 'Suggest a time',
          headerLeft: () => <HeaderButton label="Cancel" onPress={goBack} />,
          headerRight: () => (
            <HeaderButton
              label={isPinger ? 'Save' : 'Suggest'}
              prominent
              onPress={submit}
              loading={isSetting || isSuggesting}
              accessibilityLabel={isPinger ? 'Save the time' : 'Send your suggestion'}
            />
          ),
        }}
      />
      <View style={styles.body}>
        {currentTime && (
          <Text style={styles.current}>Current time: {formatMeetupTime(currentTime)}</Text>
        )}
        <TimePicker
          value={time}
          onChange={setTime}
          minimumDate={now}
          maximumDate={new Date(now.getTime() + 60 * DAY)}
        />
        <Text style={styles.hint}>
          {isPinger
            ? 'Everyone who answered is notified when the time changes.'
            : 'The pinger is notified and can pick your time. You can change or withdraw it later.'}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  container: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 20, gap: 16 },
  current: { fontSize: 15, color: colors.textSecondary },
  hint: { fontSize: 14, color: colors.textTertiary, lineHeight: 20 },
}));
