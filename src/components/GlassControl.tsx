import { Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';
import { GlassSurface } from '@/components/GlassSurface';
import { radii, makeStyles, useColors } from '@/lib/theme';

interface GlassControlProps {
  label: string;
  onPress: () => void;
  prominent?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

// A capsule button floating over a map.
export function GlassControl({ label, onPress, prominent, disabled, accessibilityLabel, style }: GlassControlProps) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <GlassSurface
      tintColor={prominent ? colors.accent : undefined}
      interactive
      style={[styles.capsule, disabled && styles.disabled, style]}
      fallbackStyle={prominent ? styles.fallbackProminent : styles.fallback}
    >
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: !!disabled }}
        style={styles.pressable}
      >
        <Text style={[styles.label, prominent && styles.labelProminent]}>{label}</Text>
      </Pressable>
    </GlassSurface>
  );
}

const useStyles = makeStyles((colors) => ({
  capsule: { borderRadius: radii.pill, minHeight: 44, overflow: 'hidden' },
  pressable: { minHeight: 44, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  fallback: { backgroundColor: colors.glassFallback },
  fallbackProminent: { backgroundColor: colors.accent },
  disabled: { opacity: 0.45 },
  label: { fontSize: 17, fontWeight: '500', color: colors.text },
  labelProminent: { fontWeight: '600', color: colors.onAccent },
}));
