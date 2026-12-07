import { useState } from 'react';
import {
  View, Text, TextInput, 
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { showAlert } from '@/lib/alert';
import { Stack, useRouter } from 'expo-router';
import { HeaderButton } from '@/components/HeaderButton';
import { useGoBack } from '@/lib/navigation';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCreateGroup } from '@/hooks/useGroups';
import { radii, makeStyles, useColors } from '@/lib/theme';

export default function CreateGroupModal() {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const goBack = useGoBack('/(app)/(profile)');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const { mutateAsync: createGroup, isPending } = useCreateGroup();

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      showAlert('Name required', 'Please give your group a name.');
      return;
    }
    try {
      const group = await createGroup({ name: trimmed, description: description.trim() || undefined });
      router.replace(`/(app)/(profile)/group/${group.id}` as never);
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Could not create group.');
    }
  }

  const canSubmit = !!name.trim() && !isPending;

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <SafeAreaView style={styles.container} edges={['bottom']}>
          <Stack.Screen
            options={{
              headerLeft: () => <HeaderButton label="Cancel" onPress={goBack} />,
              headerRight: () => <HeaderButton label="Create" prominent onPress={submit} disabled={!canSubmit} loading={isPending} accessibilityLabel="Create group" />,
            }}
          />
          <View style={styles.form}>
            <Text style={styles.label}>Group name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Friends, Work, Football…"
              placeholderTextColor={colors.textTertiary}
              maxLength={50}
              autoFocus
              returnKeyType="next"
              accessibilityLabel="Group name"
            />

            <Text style={[styles.label, { marginTop: 20 }]}>Description</Text>
            <TextInput
              style={[styles.input, styles.inputMultiline]}
              value={description}
              onChangeText={setDescription}
              placeholder="What's this group for? (optional)"
              placeholderTextColor={colors.textTertiary}
              maxLength={200}
              multiline
              numberOfLines={3}
              accessibilityLabel="Group description"
            />
            <Text style={styles.charCount}>{description.length}/200</Text>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1 },
  navBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cancelText: { fontSize: 16, color: colors.textSecondary },
  title: { fontSize: 17, fontWeight: '600', color: colors.text },
  createText: { fontSize: 16, fontWeight: '600', color: colors.accent },
  createDisabled: { color: colors.textTertiary },
  form: { padding: 20 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  inputMultiline: { minHeight: 84, textAlignVertical: 'top' },
  charCount: {
    fontSize: 12,
    color: colors.textTertiary,
    alignSelf: 'flex-end',
    marginTop: 4,
  },
}));
