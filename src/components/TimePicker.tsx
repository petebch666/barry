import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useColors, useScheme } from '@/lib/theme';

export interface TimePickerProps {
  value: Date;
  onChange: (date: Date) => void;
  minimumDate: Date;
  maximumDate: Date;
}

// iOS: the native compact picker (a date and a time capsule, each opening the
// system calendar or wheel). Android and web have their own files.
export function TimePicker({ value, onChange, minimumDate, maximumDate }: TimePickerProps) {
  const colors = useColors();
  const scheme = useScheme();
  return (
    <DateTimePicker
      value={value}
      mode="datetime"
      display="compact"
      minimumDate={minimumDate}
      maximumDate={maximumDate}
      accentColor={colors.accent}
      themeVariant={scheme}
      onValueChange={(_event, date) => onChange(date)}
    />
  );
}
