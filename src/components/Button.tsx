import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  type TouchableOpacityProps,
} from 'react-native';
import { radii, makeStyles, useColors } from '@/lib/theme';

interface ButtonProps extends TouchableOpacityProps {
  label: string;
  variant?: 'primary' | 'ghost' | 'danger';
  loading?: boolean;
  size?: 'sm' | 'md';
}

export function Button({
  label,
  variant = 'primary',
  loading = false,
  size = 'md',
  style,
  disabled,
  ...props
}: ButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const isPrimary = variant === 'primary';
  const isDanger = variant === 'danger';
  const isGhost = variant === 'ghost';

  return (
    <TouchableOpacity
      style={[
        styles.base,
        size === 'sm' && styles.sm,
        isPrimary && styles.primary,
        isDanger && styles.danger,
        isGhost && styles.ghost,
        (disabled || loading) && styles.disabled,
        style,
      ]}
      disabled={disabled || loading}
      accessibilityRole="button"
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={isGhost ? colors.text : colors.onAccent} />
      ) : (
        <Text style={[styles.label, isGhost && styles.labelGhost, size === 'sm' && styles.labelSm]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

const useStyles = makeStyles((colors) => ({
  base: {
    minHeight: 52,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    overflow: 'hidden',
  },
  sm: { minHeight: 44, paddingHorizontal: 16 },
  primary: { backgroundColor: colors.accent },
  danger: { backgroundColor: colors.error },
  ghost: { backgroundColor: colors.cardHigh },
  disabled: { opacity: 0.45 },
  label: { color: colors.onAccent, fontSize: 16, fontWeight: '600' },
  labelGhost: { color: colors.text },
  labelSm: { fontSize: 14 },
}));
