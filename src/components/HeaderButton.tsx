import { ActivityIndicator, Pressable, Text } from 'react-native';
import { makeStyles, useColors } from '@/lib/theme';

// Text item for native header bars (headerLeft / headerRight). On iOS 26 the
// bar draws the Liquid Glass capsule around it, so it has no background of
// its own. Apple: prefer an icon for common actions, but Cancel / Save / Add
// read clearer as words.
export function HeaderButton({
  label, onPress, disabled = false, loading = false, prominent = false, accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  prominent?: boolean;
  accessibilityLabel?: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading }}
      style={styles.button}
    >
      {loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <Text style={[styles.label, prominent && styles.prominent, disabled && styles.disabled]}>{label}</Text>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  button: { minHeight: 44, minWidth: 44, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 17, color: colors.accent },
  prominent: { fontWeight: '600' },
  disabled: { color: colors.textTertiary },
}));
