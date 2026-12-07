import { View, Text } from 'react-native';
import { makeStyles, useColors, type Palette } from '@/lib/theme';

const STATUS_COLOR: Record<string, keyof Palette> = {
  open: 'info',
  voting: 'warning',
  confirmed: 'success',
  cancelled: 'neutral',
};

interface BadgeProps {
  status: string;
}

export function Badge({ status }: BadgeProps) {
  const styles = useStyles();
  const colors = useColors();
  const key = STATUS_COLOR[status];
  const color = key ? colors[key] : colors.neutral;
  return (
    <View style={[styles.chip, { backgroundColor: color + '28' }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.label, { color }]}>{status}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: { width: 5, height: 5, borderRadius: 3 },
  label: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
}));
