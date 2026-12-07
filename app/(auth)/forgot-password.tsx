import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ActivityIndicator,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useGoBack } from '@/lib/navigation';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRequestPasswordReset } from '@/hooks/useAuth';
import { EmailAuthSchema } from '@/schemas';
import { radii, makeStyles, useColors } from '@/lib/theme';
import { Icon } from '@/components/Icon';

export default function ForgotPasswordScreen() {
  const styles = useStyles();
  const colors = useColors();
  const goBack = useGoBack('/(auth)/sign-in');
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [error, setError] = useState<string | null>(null);
  const { mutateAsync: requestReset, isPending, isSuccess } = useRequestPasswordReset();

  async function submit() {
    setError(null);
    const parsed = EmailAuthSchema.shape.email.safeParse(email.trim());
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid email address');
      return;
    }
    try {
      await requestReset(parsed.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the email.');
    }
  }

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView style={styles.container}>
          <TouchableOpacity onPress={() => goBack()} accessibilityRole="button" accessibilityLabel="Back">
            <View style={styles.backRow}>
              <Icon sf="chevron.left" md="arrow_back" size={17} color={colors.accent} />
              <Text style={styles.back}>Back</Text>
            </View>
          </TouchableOpacity>

          <Text style={styles.title}>Reset your password</Text>

          {isSuccess ? (
            <Text style={styles.body}>
              If an account exists for {email.trim()}, we've sent it a link. Open it on this device to choose a new password.
            </Text>
          ) : (
            <>
              <Text style={styles.body}>Enter your account's email and we'll send you a link.</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={colors.textTertiary}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                autoFocus
                onSubmitEditing={submit}
                accessibilityLabel="Email"
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <TouchableOpacity
                style={styles.button}
                onPress={submit}
                disabled={isPending}
                accessibilityRole="button"
                accessibilityLabel="Send reset link"
              >
                {isPending ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>Send link</Text>}
              </TouchableOpacity>
            </>
          )}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, padding: 24, gap: 16 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  back: { fontSize: 17, color: colors.accent, fontWeight: '500' },
  title: { fontSize: 26, fontWeight: '700', color: colors.text, marginTop: 16 },
  body: { fontSize: 15, color: colors.textSecondary, lineHeight: 21 },
  input: {
    minHeight: 50,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colors.text,
  },
  error: { fontSize: 13, color: colors.error },
  button: {
    minHeight: 50,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, fontWeight: '600', color: colors.onAccent },
}));
