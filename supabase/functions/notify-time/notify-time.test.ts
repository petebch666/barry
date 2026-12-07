import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { describeShift, newTimeMessage, suggestionMessage } from './message.ts';

const at = (h: number, m = 0, day = 12) => new Date(Date.UTC(2026, 11, day, h, m)).toISOString();

Deno.test('describeShift: minutes, hours, days, both directions', () => {
  assertEquals(describeShift(at(20), at(20, 30)), '30 min later');
  assertEquals(describeShift(at(20), at(19, 45)), '15 min earlier');
  assertEquals(describeShift(at(20), at(21)), '1 h later');
  assertEquals(describeShift(at(20), at(21, 30)), '1 h 30 min later');
  assertEquals(describeShift(at(20), at(18)), '2 h earlier');
  assertEquals(describeShift(at(20), at(20, 0, 13)), '1 day later');
  assertEquals(describeShift(at(20), at(22, 15, 14)), '2 days 2 h later');
  assertEquals(describeShift(at(20), at(20)), 'the same time');
});

Deno.test('suggestion: relative to the current time', () => {
  assertEquals(
    suggestionMessage({ name: 'Bob', pingMessage: 'Drinks tonight?', suggestedTime: at(21), proposedTime: at(20) }),
    { title: '“Drinks tonight?”', body: 'Bob suggests another time: 1 h later.' },
  );
});

Deno.test('suggestion when the pinger set no time yet', () => {
  assertEquals(
    suggestionMessage({ name: 'Bob', pingMessage: 'Drinks?', suggestedTime: at(21), proposedTime: null }).body,
    'Bob suggests a time.',
  );
});

Deno.test('long ping messages are shortened in the title', () => {
  const m = suggestionMessage({ name: 'Bob', pingMessage: 'x'.repeat(60), suggestedTime: at(21), proposedTime: null });
  assertEquals(m.title, `“${'x'.repeat(39)}…”`);
});

Deno.test('new time: changed, first set, removed', () => {
  assertEquals(newTimeMessage({ pingMessage: 'Drinks?', oldTime: at(20), newTime: at(20, 30) })?.body, 'The time changed: 30 min later.');
  assertEquals(newTimeMessage({ pingMessage: 'Drinks?', oldTime: null, newTime: at(20) })?.body, 'A time was set.');
  assertEquals(newTimeMessage({ pingMessage: 'Drinks?', oldTime: at(20), newTime: null }), null);
});
