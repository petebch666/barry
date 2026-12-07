import { useEffect } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { reportError } from '@/lib/reportError';
import { radii, makeStyles, useColors } from '@/lib/theme';
import { Icon } from '@/components/Icon';

export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const styles = useStyles();
  const colors = useColors();
  useEffect(() => {
    reportError(error, { boundary: 'root' });
  }, [error]);

  return (
    <View style={styles.container}>
      <Icon sf="exclamationmark.triangle" md="warning" size={40} color={colors.textTertiary} />
      <Text style={styles.title}>Something went wrong</Text>
      <Text style={styles.hint}>
        Barry hit an unexpected error. It has been noted; try again, and if it keeps happening, send us feedback from Settings.
      </Text>
      <TouchableOpacity style={styles.button} onPress={retry} accessibilityRole="button" accessibilityLabel="Try again">
        <Text style={styles.buttonText}>Try again</Text>
      </TouchableOpacity>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 32,
    backgroundColor: colors.bg,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  hint: { fontSize: 15, color: colors.textSecondary, textAlign: 'center', lineHeight: 21 },
  button: {
    marginTop: 8,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  buttonText: { fontSize: 16, fontWeight: '600', color: colors.onAccent },
}));
