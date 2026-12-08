import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { showAlert } from '@/lib/alert';
import { Stack, useRouter } from 'expo-router';
import { HeaderButton } from '@/components/HeaderButton';
import { useGoBack } from '@/lib/navigation';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCreatePing } from '@/hooks/usePings';
import { useGroups } from '@/hooks/useGroups';
import { radii, makeStyles, useColors } from '@/lib/theme';
import { MeetupTimeSchema, type Group, type TravelMode } from '@/schemas';
import { useProfile } from '@/hooks/useProfile';
import { TravelModePicker } from '@/components/TravelModePicker';
import { TimePicker } from '@/components/TimePicker';
import { defaultMeetupTime } from '@/utils/meetupTime';

const VOTE_TIMER_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'No timer', value: null },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
  { label: '1h', value: 60 },
  { label: '2h', value: 120 },
];

export default function CreatePingModal() {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const goBack = useGoBack('/(app)/(feed)');
  const { data: groups, isLoading: groupsLoading } = useGroups();
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [voteTimerMinutes, setVoteTimerMinutes] = useState<number | null>(null);
  const [time, setTime] = useState<Date | null>(null);
  const { data: profile } = useProfile();
  const [pickedMode, setPickedMode] = useState<TravelMode | null>(null);
  const travelMode = pickedMode ?? profile?.preferred_travel_mode ?? 'transit';
  const { mutateAsync: createPing, isPending } = useCreatePing();

  const selectedGroup = groups?.find((g) => g.id === selectedGroupId);
  const selectedTimerLabel = VOTE_TIMER_OPTIONS.find((o) => o.value === voteTimerMinutes)?.label;

  async function submit() {
    if (!selectedGroupId) {
      showAlert('Select a group', 'Please choose which group to ping.');
      return;
    }
    const trimmed = message.trim();
    if (!trimmed) {
      showAlert('Message required', 'Tell your friends why you\'re pinging them.');
      return;
    }
    const proposedTime = time ? time.toISOString() : null;
    if (proposedTime) {
      const parsed = MeetupTimeSchema.safeParse(proposedTime);
      if (!parsed.success) {
        showAlert('Pick another time', parsed.error.issues[0]?.message ?? 'This time is not available.');
        return;
      }
    }
    try {
      const ping = await createPing({
        group_id: selectedGroupId,
        message: trimmed,
        proposed_time: proposedTime,
        vote_timer_minutes: voteTimerMinutes,
        travel_mode: travelMode,
      });
      router.replace(`/(app)/(feed)/ping/${ping.id}`);
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Could not send ping.');
    }
  }

  const canSend = !!selectedGroupId && !!message.trim();

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1 }}
    >
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <Stack.Screen
          options={{
            headerLeft: () => <HeaderButton label="Cancel" onPress={goBack} />,
            headerRight: () => <HeaderButton label="Send" prominent onPress={submit} disabled={!canSend} loading={isPending} accessibilityLabel="Send ping" />,
          }}
        />
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Ping which group? *</Text>
          {!groupsLoading && (groups ?? []).length === 0 ? (
            <View style={styles.noGroupBox}>
              <Text style={styles.noGroupText}>
                You need a group before you can ping.
              </Text>
              <TouchableOpacity
                style={styles.noGroupBtn}
                onPress={() => router.push('/create-group')}
                accessibilityRole="button"
                accessibilityLabel="Create your first group"
              >
                <Text style={styles.noGroupBtnText}>Create your first group</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.groupList}>
              {(groups ?? []).map((group: Group) => (
                <TouchableOpacity
                  hitSlop={{ top: 6, bottom: 6 }}
                  key={group.id}
                  style={[
                    styles.groupChip,
                    selectedGroupId === group.id && styles.groupChipSelected,
                  ]}
                  onPress={() => setSelectedGroupId(group.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Select group: ${group.name}`}
                  accessibilityState={{ selected: selectedGroupId === group.id }}
                >
                  <Text style={[
                    styles.groupChipText,
                    selectedGroupId === group.id && styles.groupChipTextSelected,
                  ]}>
                    {group.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <Text style={styles.label}>Message *</Text>
          <TextInput
            style={[styles.input, styles.inputMultiline]}
            value={message}
            onChangeText={setMessage}
            placeholder="Anyone for a drink tonight?"
            placeholderTextColor={colors.textTertiary}
            maxLength={500}
            multiline
            numberOfLines={3}
            autoFocus={!selectedGroupId}
            accessibilityLabel="Ping message"
          />
          <Text style={styles.hint}>{message.length}/500</Text>

          <Text style={styles.label}>When (optional)</Text>
          <View style={styles.groupList}>
            {([['No time', false], ['Set a time', true]] as const).map(([label, on]) => (
              <TouchableOpacity
                hitSlop={{ top: 6, bottom: 6 }}
                key={label}
                style={[styles.groupChip, !!time === on && styles.groupChipSelected]}
                onPress={() => setTime(on ? (time ?? defaultMeetupTime()) : null)}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: !!time === on }}
              >
                <Text style={[styles.groupChipText, !!time === on && styles.groupChipTextSelected]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {time && (
            <View style={styles.timePicker}>
              <TimePicker
                value={time}
                onChange={setTime}
                minimumDate={new Date()}
                maximumDate={new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)}
              />
            </View>
          )}
          <Text style={styles.whenHint}>Friends can suggest another time; you pick.</Text>

          <Text style={styles.label}>How will you get there?</Text>
          <TravelModePicker value={travelMode} onChange={setPickedMode} />

          <Text style={styles.label}>Vote timer (optional)</Text>
          <View style={styles.groupList}>
            {VOTE_TIMER_OPTIONS.map((option) => (
              <TouchableOpacity
                hitSlop={{ top: 6, bottom: 6 }}
                key={option.label}
                style={[
                  styles.groupChip,
                  voteTimerMinutes === option.value && styles.groupChipSelected,
                ]}
                onPress={() => setVoteTimerMinutes(option.value)}
                accessibilityRole="button"
                accessibilityLabel={`Vote timer: ${option.label}`}
                accessibilityState={{ selected: voteTimerMinutes === option.value }}
              >
                <Text style={[
                  styles.groupChipText,
                  voteTimerMinutes === option.value && styles.groupChipTextSelected,
                ]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {selectedGroup && (
            <View style={styles.summary}>
              <Text style={styles.summaryText}>
                Your ping will be sent to all members of{' '}
                <Text style={styles.summaryBold}>{selectedGroup.name}</Text>.
                It expires in 8 hours if no meetup is confirmed.
                {voteTimerMinutes != null && (
                  <>
                    {' '}Voting auto-finalizes after {selectedTimerLabel}, or sooner if everyone votes.
                  </>
                )}
              </Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) => ({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cancel: { fontSize: 16, color: colors.textSecondary },
  title: { fontSize: 17, fontWeight: '600', color: colors.text },
  send: { fontSize: 16, fontWeight: '600', color: colors.accent },
  sendDisabled: { color: colors.textTertiary },
  form: { padding: 20, gap: 6 },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textSecondary,
    marginTop: 16,
    marginBottom: 8,
  },
  groupList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  groupChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  groupChipSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  groupChipText: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  groupChipTextSelected: { color: colors.accent, fontWeight: '600' },
  noGroupBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
    alignItems: 'flex-start',
  },
  noGroupText: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  noGroupBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  noGroupBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.onAccent,
  },
  input: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
  },
  timePicker: { marginTop: 10 },
  whenHint: { fontSize: 13, color: colors.textTertiary, marginTop: 8 },
  inputMultiline: { minHeight: 100, textAlignVertical: 'top' },
  hint: { fontSize: 12, color: colors.textTertiary, alignSelf: 'flex-end' },
  summary: {
    marginTop: 20,
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  summaryText: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  summaryBold: { fontWeight: '600', color: colors.text },
}));
