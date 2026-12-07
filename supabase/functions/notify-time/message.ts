// Push texts for time changes. The server doesn't know anyone's time zone, so
// a time is described relative to the current one ("30 min later"), which
// reads the same everywhere; the app shows the actual time.

export function describeShift(fromIso: string, toIso: string): string {
  const minutes = Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60_000);
  if (minutes === 0) return 'the same time';
  const direction = minutes > 0 ? 'later' : 'earlier';
  let rest = Math.abs(minutes);
  const days = Math.floor(rest / 1440);
  rest -= days * 1440;
  const hours = Math.floor(rest / 60);
  const mins = rest - hours * 60;

  const parts: string[] = [];
  if (days) parts.push(days === 1 ? '1 day' : `${days} days`);
  if (hours) parts.push(`${hours} h`);
  // Past a day, minutes are noise.
  if (mins && !days) parts.push(`${mins} min`);
  return `${parts.join(' ')} ${direction}`;
}

function title(pingMessage: string): string {
  const ping = pingMessage.length > 40 ? `${pingMessage.slice(0, 39)}…` : pingMessage;
  return `“${ping}”`;
}

/** To the pinger, when someone suggests (or changes) a time. */
export function suggestionMessage(u: {
  name: string;
  pingMessage: string;
  suggestedTime: string;
  proposedTime: string | null;
}): { title: string; body: string } {
  const body = u.proposedTime
    ? `${u.name} suggests another time: ${describeShift(u.proposedTime, u.suggestedTime)}.`
    : `${u.name} suggests a time.`;
  return { title: title(u.pingMessage), body };
}

/** To everyone involved but the pinger, when the pinger sets or changes the time. */
export function newTimeMessage(u: {
  pingMessage: string;
  oldTime: string | null;
  newTime: string | null;
}): { title: string; body: string } | null {
  if (!u.newTime) return null;
  const body = u.oldTime
    ? `The time changed: ${describeShift(u.oldTime, u.newTime)}.`
    : 'A time was set.';
  return { title: title(u.pingMessage), body };
}
