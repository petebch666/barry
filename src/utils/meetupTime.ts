const HALF_HOUR = 30 * 60 * 1000;

/** A sensible first guess: about an hour from now, on the half hour. */
export function defaultMeetupTime(now: Date = new Date()): Date {
  const rounded = Math.ceil(now.getTime() / HALF_HOUR) * HALF_HOUR;
  return new Date(rounded + 2 * HALF_HOUR);
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "Today, 20:30", "Tomorrow, 19:00", "Sat 13 Dec, 21:00" in the device's locale. */
export function formatMeetupTime(iso: string, now: Date = new Date(), locale?: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((startOfDay(date) - startOfDay(now)) / (24 * 60 * 60 * 1000));
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Tomorrow, ${time}`;
  const day = date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${time}`;
}

/** Keeps the day of `day` and the hour and minute of `time` (Android picks them separately). */
export function combineDayAndTime(day: Date, time: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes());
}

/** The value of an <input type="datetime-local">: local time, "YYYY-MM-DDTHH:mm". */
export function toDateTimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
