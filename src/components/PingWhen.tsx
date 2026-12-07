import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { confirmAction, showAlert } from '@/lib/alert';
import { makeStyles, useColors } from '@/lib/theme';
import { useSetPingTime } from '@/hooks/usePings';
import {
  useTimeSuggestions,
  useTimeSuggestionsRealtime,
  useWithdrawTimeSuggestion,
} from '@/hooks/useTimeSuggestions';
import { formatMeetupTime } from '@/utils/meetupTime';
import type { Ping } from '@/schemas';

// The pinger proposes a time; others suggest another one; the pinger picks.
export function PingWhen({ ping, myUserId }: {
  ping: Pick<Ping, 'id' | 'created_by' | 'proposed_time' | 'status'>;
  myUserId: string | undefined;
}) {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const { data: suggestions = [] } = useTimeSuggestions(ping.id);
  useTimeSuggestionsRealtime(ping.id);
  const { mutateAsync: setPingTime, isPending: isPicking } = useSetPingTime();
  const { mutateAsync: withdraw, isPending: isWithdrawing } = useWithdrawTimeSuggestion();

  const isPinger = !!myUserId && ping.created_by === myUserId;
  const isActive = ping.status === 'open' || ping.status === 'voting';
  const current = ping.proposed_time ? Date.parse(ping.proposed_time) : null;
  const now = Date.now();
  // A suggestion that became the time, or whose time has passed, is no longer an alternative.
  const alternatives = suggestions.filter((s) => {
    const t = Date.parse(s.suggested_time);
    return t !== current && t > now;
  });
  const mine = alternatives.find((s) => s.user_id === myUserId);
  const others = alternatives.filter((s) => s.user_id !== myUserId);

  if (!isActive && !ping.proposed_time) return null;

  async function pick(time: string, name: string) {
    const ok = await confirmAction({
      title: 'Pick this time?',
      message: `${name}'s time becomes the meetup time. Everyone who answered is notified.`,
      confirmText: 'Pick',
      cancelText: 'Cancel',
    });
    if (!ok) return;
    try {
      await setPingTime({ ping_id: ping.id, proposed_time: new Date(time).toISOString() });
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Could not change the time.');
    }
  }

  async function handleWithdraw() {
    try {
      await withdraw(ping.id);
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Could not withdraw your suggestion.');
    }
  }

  return (
    <Card style={styles.section}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>When</Text>
        {isActive && (
          <TouchableOpacity
            hitSlop={14}
            onPress={() => router.push(`/ping-time/${ping.id}`)}
            accessibilityRole="button"
            accessibilityLabel={isPinger ? 'Change the time' : 'Suggest another time'}
          >
            <Text style={styles.link}>
              {isPinger ? (ping.proposed_time ? 'Change' : 'Set a time') : mine ? 'Change mine' : 'Suggest another'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.timeRow}>
        <Icon sf="clock" md="schedule" size={18} color={ping.proposed_time ? colors.accent : colors.textTertiary} />
        <Text style={[styles.time, !ping.proposed_time && styles.noTime]}>
          {ping.proposed_time ? formatMeetupTime(ping.proposed_time) : 'No time yet'}
        </Text>
      </View>

      {isActive && (others.length > 0 || mine) && (
        <View style={styles.suggestions}>
          <Text style={styles.subtitle}>Suggested</Text>
          {others.map((s) => (
            <View key={s.id} style={styles.suggestionRow}>
              <Text style={styles.suggestionText} numberOfLines={1}>
                <Text style={styles.suggestionName}>{s.profiles?.display_name ?? 'Someone'}</Text>
                {'  '}{formatMeetupTime(s.suggested_time)}
              </Text>
              {isPinger && (
                <TouchableOpacity
                  style={styles.pickBtn}
                  onPress={() => pick(s.suggested_time, s.profiles?.display_name ?? 'This')}
                  disabled={isPicking}
                  accessibilityRole="button"
                  accessibilityLabel={`Pick ${formatMeetupTime(s.suggested_time)}`}
                >
                  <Text style={styles.pickText}>Pick</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
          {mine && (
            <View style={styles.suggestionRow}>
              <Text style={styles.suggestionText} numberOfLines={1}>
                <Text style={styles.suggestionName}>You</Text>
                {'  '}{formatMeetupTime(mine.suggested_time)}
              </Text>
              <TouchableOpacity
                hitSlop={12}
                onPress={handleWithdraw}
                disabled={isWithdrawing}
                accessibilityRole="button"
                accessibilityLabel="Withdraw your suggestion"
              >
                <Text style={styles.withdraw}>Withdraw</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  section: { padding: 16, gap: 10 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  link: { fontSize: 14, color: colors.accent, fontWeight: '500' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  time: { fontSize: 17, fontWeight: '600', color: colors.text },
  noTime: { color: colors.textTertiary, fontWeight: '500' },
  suggestions: { gap: 8, marginTop: 4 },
  subtitle: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  suggestionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  suggestionText: { flex: 1, fontSize: 15, color: colors.text },
  suggestionName: { fontWeight: '600' },
  pickBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.accent,
  },
  pickText: { fontSize: 14, fontWeight: '600', color: colors.accent },
  withdraw: { fontSize: 14, color: colors.error, fontWeight: '500' },
}));
