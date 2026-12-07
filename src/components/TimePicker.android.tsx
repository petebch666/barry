import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import DateTimePicker from '@expo/ui/community/datetime-picker';
import { makeStyles, radii, useColors } from '@/lib/theme';
import { combineDayAndTime } from '@/utils/meetupTime';
import type { TimePickerProps } from './TimePicker';

// Android has no combined date-and-time picker: a button for each, opening
// the system dialog.
export function TimePicker({ value, onChange, minimumDate, maximumDate }: TimePickerProps) {
  const styles = useStyles();
  const colors = useColors();
  const [open, setOpen] = useState<'date' | 'time' | null>(null);

  return (
    <View style={styles.row}>
      <Pressable style={styles.field} onPress={() => setOpen('date')} accessibilityRole="button" accessibilityLabel="Change the day">
        <Text style={styles.text}>{value.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</Text>
      </Pressable>
      <Pressable style={styles.field} onPress={() => setOpen('time')} accessibilityRole="button" accessibilityLabel="Change the time">
        <Text style={styles.text}>{value.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</Text>
      </Pressable>
      {open && (
        <DateTimePicker
          value={value}
          mode={open}
          presentation="dialog"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          accentColor={colors.accent}
          onChange={(event, date) => {
            setOpen(null);
            if (event.type === 'set' && date) {
              onChange(open === 'date' ? combineDayAndTime(date, value) : combineDayAndTime(value, date));
            }
          }}
          onDismiss={() => setOpen(null)}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', gap: 8 },
  field: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: radii.sm,
    backgroundColor: colors.cardHigh,
  },
  text: { fontSize: 16, color: colors.text },
}));
