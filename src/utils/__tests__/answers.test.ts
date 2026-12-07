import { memberAnswers } from '@/utils/answers';

const members = [
  { user_id: 'u1', profiles: { display_name: 'Pierre' } },
  { user_id: 'u2', profiles: { display_name: 'Alice' } },
  { user_id: 'u3', profiles: { display_name: 'Chloe' } },
  { user_id: 'u4', profiles: { display_name: 'Bob' } },
  { user_id: 'u5', profiles: null },
];

describe('memberAnswers', () => {
  const rows = memberAnswers(
    members,
    [
      { user_id: 'u1', status: 'in' },
      { user_id: 'u3', status: 'out' },
      { user_id: 'u4', status: 'maybe' },
    ],
    'u1',
  );

  it('gives every member a row, "waiting" when they have not answered', () => {
    expect(rows.map((r) => [r.name, r.status])).toEqual([
      ['Pierre', 'in'],
      ['Bob', 'maybe'],
      ['Alice', 'waiting'],
      ['Member', 'waiting'],
      ['Chloe', 'out'],
    ]);
  });

  it('marks the pinger', () => {
    expect(rows.filter((r) => r.isPinger).map((r) => r.name)).toEqual(['Pierre']);
  });

  it('ignores answers from people no longer in the group', () => {
    const r = memberAnswers([{ user_id: 'u2', profiles: { display_name: 'Alice' } }], [{ user_id: 'gone', status: 'in' }], null);
    expect(r).toEqual([{ userId: 'u2', name: 'Alice', status: 'waiting', isPinger: false }]);
  });
});
