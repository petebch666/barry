import { Text, TouchableOpacity, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { makeStyles, radii, useColors } from '@/lib/theme';
import type { TravelMode } from '@/schemas';
import type { ComponentProps } from 'react';

export const TRAVEL_MODE_OPTIONS: ({ value: TravelMode; label: string } & Pick<ComponentProps<typeof Icon>, 'sf' | 'md'>)[] = [
  { value: 'transit', label: 'Transit', sf: 'tram.fill', md: 'directions_transit' },
  { value: 'bicycle', label: 'Bike', sf: 'bicycle', md: 'directions_bike' },
  { value: 'walk', label: 'Walk', sf: 'figure.walk', md: 'directions_walk' },
  { value: 'drive', label: 'Car', sf: 'car.fill', md: 'directions_car' },
];

export function TravelModeIcon({ mode, size = 14, color }: { mode: TravelMode; size?: number; color: string }) {
  const option = TRAVEL_MODE_OPTIONS.find((o) => o.value === mode) ?? TRAVEL_MODE_OPTIONS[0];
  return <Icon sf={option.sf} md={option.md} size={size} color={color} />;
}

// How someone gets to the meetup. Venues are ranked by everyone's travel time.
export function TravelModePicker({ value, onChange }: { value: TravelMode; onChange: (mode: TravelMode) => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {TRAVEL_MODE_OPTIONS.map((o) => {
        const selected = o.value === value;
        return (
          <TouchableOpacity
            key={o.value}
            style={[styles.option, selected && styles.optionSelected]}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: selected }}
          >
            <Icon sf={o.sf} md={o.md} size={20} color={selected ? colors.accent : colors.textSecondary} />
            <Text style={[styles.label, selected && styles.labelSelected]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', gap: 8 },
  option: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  label: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  labelSelected: { color: colors.accent },
}));
