import { createElement } from 'react';
import { useColors, useScheme } from '@/lib/theme';
import { toDateTimeLocal } from '@/utils/meetupTime';
import type { TimePickerProps } from './TimePicker';

// The browser's own date and time input. Its value is local time without a
// zone, which `new Date()` reads as local time too.
export function TimePicker({ value, onChange, minimumDate, maximumDate }: TimePickerProps) {
  const colors = useColors();
  const scheme = useScheme();
  return createElement('input', {
    type: 'datetime-local',
    value: toDateTimeLocal(value),
    min: toDateTimeLocal(minimumDate),
    max: toDateTimeLocal(maximumDate),
    'aria-label': 'Day and time',
    onChange: (e: { target: { value: string } }) => {
      const next = new Date(e.target.value);
      if (!Number.isNaN(next.getTime())) onChange(next);
    },
    style: {
      font: 'inherit',
      fontSize: 16,
      minHeight: 44,
      padding: '0 12px',
      borderRadius: 12,
      border: `1px solid ${colors.border}`,
      background: colors.field,
      color: colors.text,
      colorScheme: scheme,
      alignSelf: 'flex-start',
    },
  });
}
