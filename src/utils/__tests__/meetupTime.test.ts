import { combineDayAndTime, defaultMeetupTime, formatMeetupTime, toDateTimeLocal } from '@/utils/meetupTime';

describe('defaultMeetupTime', () => {
  it('is about an hour ahead, on the half hour', () => {
    expect(defaultMeetupTime(new Date(2026, 11, 12, 18, 10))).toEqual(new Date(2026, 11, 12, 19, 30));
    expect(defaultMeetupTime(new Date(2026, 11, 12, 18, 30))).toEqual(new Date(2026, 11, 12, 19, 30));
    expect(defaultMeetupTime(new Date(2026, 11, 12, 23, 45))).toEqual(new Date(2026, 11, 13, 1, 0));
  });
});

describe('formatMeetupTime', () => {
  const now = new Date(2026, 11, 12, 15, 0); // Saturday 12 December 2026
  const iso = (d: Date) => d.toISOString();

  it('says Today and Tomorrow', () => {
    expect(formatMeetupTime(iso(new Date(2026, 11, 12, 20, 30)), now, 'en-GB')).toBe('Today, 20:30');
    expect(formatMeetupTime(iso(new Date(2026, 11, 13, 0, 15)), now, 'en-GB')).toBe('Tomorrow, 00:15');
  });

  it('gives the day and date further out', () => {
    expect(formatMeetupTime(iso(new Date(2026, 11, 16, 19, 0)), now, 'en-GB')).toBe('Wed 16 Dec, 19:00');
  });
});

describe('combineDayAndTime', () => {
  it('takes the day from one date and the time from the other', () => {
    expect(combineDayAndTime(new Date(2026, 11, 20, 8, 0), new Date(2026, 11, 12, 21, 45)))
      .toEqual(new Date(2026, 11, 20, 21, 45));
  });
});

describe('toDateTimeLocal', () => {
  it('formats local time for a datetime-local input', () => {
    expect(toDateTimeLocal(new Date(2026, 0, 5, 9, 7))).toBe('2026-01-05T09:07');
  });
});
