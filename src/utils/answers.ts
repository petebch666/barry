export type AnswerStatus = 'in' | 'maybe' | 'out' | 'waiting';

export interface MemberAnswer {
  userId: string;
  name: string;
  status: AnswerStatus;
  isPinger: boolean;
}

const ORDER: Record<AnswerStatus, number> = { in: 0, maybe: 1, waiting: 2, out: 3 };

/** One row per group member, with their answer to the ping (or "waiting"). */
export function memberAnswers(
  members: { user_id: string; profiles?: { display_name?: string | null } | null }[],
  rsvps: { user_id: string; status: 'in' | 'maybe' | 'out' }[],
  pingerId: string | null,
): MemberAnswer[] {
  const byUser = new Map(rsvps.map((r) => [r.user_id, r.status]));
  return members
    .map((m) => ({
      userId: m.user_id,
      name: m.profiles?.display_name ?? 'Member',
      status: byUser.get(m.user_id) ?? ('waiting' as const),
      isPinger: m.user_id === pingerId,
    }))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name));
}
