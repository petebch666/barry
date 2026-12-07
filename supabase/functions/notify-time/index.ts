/**
 * Triggered by the notify_time triggers (028):
 * - time_suggestions INSERT, or UPDATE of suggested_time: tells the pinger.
 * - pings UPDATE of proposed_time: tells everyone who answered or suggested a
 *   time, except the pinger.
 */
import { z } from 'https://esm.sh/zod@3.23.8';
import { createServiceClient } from '../_shared/supabase-client.ts';
import { forbidden, isServiceCall } from '../_shared/auth.ts';
import { newTimeMessage, suggestionMessage } from './message.ts';

const SuggestionPayload = z.object({
  table: z.literal('time_suggestions'),
  record: z.object({
    ping_id: z.string().uuid(),
    user_id: z.string().uuid(),
    suggested_time: z.string(),
  }),
});

const PingPayload = z.object({
  table: z.literal('pings'),
  record: z.object({
    id: z.string().uuid(),
    created_by: z.string().uuid().nullable(),
    message: z.string(),
    status: z.string(),
    proposed_time: z.string().nullable(),
  }),
  old_record: z.object({ proposed_time: z.string().nullable() }),
});

const Payload = z.discriminatedUnion('table', [SuggestionPayload, PingPayload]);

async function push(tokens: string[], message: { title: string; body: string }, pingId: string) {
  return fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-push-notification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
    },
    body: JSON.stringify({ tokens, ...message, data: { pingId, type: 'time_update' } }),
  });
}

Deno.serve(async (req) => {
  if (!(await isServiceCall(req))) return forbidden();

  const parsed = Payload.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid payload' }, { status: 400 });
  const payload = parsed.data;

  try {
    const supabase = createServiceClient();

    if (payload.table === 'time_suggestions') {
      const { record } = payload;
      const { data: ping } = await supabase
        .from('pings')
        .select('id, created_by, message, status, proposed_time')
        .eq('id', record.ping_id)
        .single();
      if (!ping?.created_by) return Response.json({ skipped: 'no_pinger' });
      if (ping.status !== 'open' && ping.status !== 'voting') return Response.json({ skipped: 'ping_terminal' });
      if (ping.created_by === record.user_id) return Response.json({ skipped: 'pinger_suggested' });

      const [{ data: profile }, { data: tokenRows }] = await Promise.all([
        supabase.from('profiles').select('display_name').eq('id', record.user_id).single(),
        supabase.from('push_tokens').select('token').eq('user_id', ping.created_by),
      ]);
      const tokens = (tokenRows ?? []).map((t: { token: string }) => t.token);
      if (!tokens.length) return Response.json({ sent: 0 });

      const res = await push(tokens, suggestionMessage({
        name: profile?.display_name ?? 'Someone',
        pingMessage: ping.message,
        suggestedTime: record.suggested_time,
        proposedTime: ping.proposed_time,
      }), ping.id);
      return Response.json({ sent: tokens.length, push_status: res.status });
    }

    const { record, old_record } = payload;
    if (record.status !== 'open' && record.status !== 'voting') return Response.json({ skipped: 'ping_terminal' });
    const message = newTimeMessage({
      pingMessage: record.message,
      oldTime: old_record.proposed_time,
      newTime: record.proposed_time,
    });
    if (!message) return Response.json({ skipped: 'time_removed' });

    const [{ data: answers }, { data: suggestions }] = await Promise.all([
      supabase.from('rsvps').select('user_id').eq('ping_id', record.id),
      supabase.from('time_suggestions').select('user_id').eq('ping_id', record.id),
    ]);
    // created_by is null once the pinger deleted their account: filter in code.
    const userIds = [...new Set([...(answers ?? []), ...(suggestions ?? [])]
      .map((r: { user_id: string }) => r.user_id))]
      .filter((id) => id !== record.created_by);
    if (!userIds.length) return Response.json({ sent: 0 });

    const { data: tokenRows } = await supabase.from('push_tokens').select('token').in('user_id', userIds);
    const tokens = (tokenRows ?? []).map((t: { token: string }) => t.token);
    if (!tokens.length) return Response.json({ sent: 0 });

    const res = await push(tokens, message, record.id);
    return Response.json({ sent: tokens.length, push_status: res.status });
  } catch (err) {
    console.error('notify-time error:', err);
    return Response.json({ error: String(err) }, { status: 500 });
  }
});
