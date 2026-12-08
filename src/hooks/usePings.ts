import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { uniqueTopic } from '@/lib/realtime';
import {
  CreatePingSchema, SetPingTimeSchema, TravelModeSchema,
  type Ping, type Place, type CreatePing, type SetPingTime, type TravelMode,
} from '@/schemas';

const QUERY_KEY = 'pings';

type FeedPlace = Pick<Place, 'id' | 'name' | 'address' | 'latitude' | 'longitude'>;

/** All active pings across the current user's groups, for the Feed screen. */
export function useFeedPings() {
  return useQuery({
    queryKey: [QUERY_KEY, 'feed'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pings')
        .select(`
          *,
          groups(id, name),
          profiles!pings_created_by_fkey(id, display_name, avatar_url),
          rsvps(id, user_id, status),
          places!pings_confirmed_place_id_fkey(id, name, address, latitude, longitude)
        `)
        .in('status', ['open', 'voting', 'confirmed'])
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as (Ping & {
        groups: { id: string; name: string };
        places: FeedPlace | null;
        rsvps: { id: string; user_id: string; status: 'in' | 'out' | 'maybe' }[];
      })[];
    },
  });
}

/** Subscribes to real-time changes across all pings, for the Feed screen. */
export function useFeedPingsRealtime() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel(uniqueTopic('feed-pings'))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pings' },
        () => {
          queryClient.invalidateQueries({ queryKey: [QUERY_KEY, 'feed'] });
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [queryClient]);
}

/** Pings for a specific group. */
export function useGroupPings(groupId: string) {
  return useQuery({
    queryKey: [QUERY_KEY, 'group', groupId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pings')
        .select('*')
        .eq('group_id', groupId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as Ping[];
    },
    enabled: !!groupId,
  });
}

/** Single ping with full detail — used by PingDetailScreen. */
export function usePing(pingId: string) {
  return useQuery({
    queryKey: [QUERY_KEY, pingId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pings')
        .select(`
          *,
          groups(id, name),
          profiles!pings_created_by_fkey(id, display_name, avatar_url)
        `)
        .eq('id', pingId)
        .single();

      if (error) throw error;
      return data as Ping & { groups: { id: string; name: string } | null };
    },
    enabled: !!pingId,
  });
}

/** Subscribes to real-time status changes on a single ping. */
export function usePingRealtime(pingId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!pingId) return;

    const channel = supabase
      .channel(uniqueTopic(`ping-status:${pingId}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'pings', filter: `id=eq.${pingId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: [QUERY_KEY, pingId] });
          queryClient.invalidateQueries({ queryKey: [QUERY_KEY, 'feed'] });
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [pingId, queryClient]);
}

export function useCreatePing() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ travel_mode, ...input }: CreatePing & { travel_mode?: TravelMode }) => {
      CreatePingSchema.parse(input);
      if (travel_mode) TravelModeSchema.parse(travel_mode);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('pings')
        .insert({ ...input, created_by: user.id })
        .select()
        .single();

      if (error) throw error;

      // Creator is implicitly "in" — auto-RSVP so they're counted without extra steps.
      // Location is null here; the ping detail prompts them to share it.
      await supabase
        .from('rsvps')
        .insert({ ping_id: data.id, user_id: user.id, status: 'in', ...(travel_mode ? { travel_mode } : {}) });
      if (travel_mode) {
        await supabase.from('profiles').update({ preferred_travel_mode: travel_mode }).eq('id', user.id);
      }

      return data as Ping;
    },
    onSuccess: (ping, input) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, 'feed'] });
      if (input.travel_mode) queryClient.invalidateQueries({ queryKey: ['profile'] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, 'group', ping.group_id] });
    },
  });
}

/** The pinger sets or changes the meetup time, or picks a suggested one. */
export function useSetPingTime() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SetPingTime) => {
      const parsed = SetPingTimeSchema.parse(input);
      const { error } = await supabase
        .from('pings')
        .update({ proposed_time: parsed.proposed_time })
        .eq('id', parsed.ping_id);
      if (error) throw error;
    },
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, input.ping_id] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, 'feed'] });
    },
  });
}

export function useCancelPing() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (pingId: string) => {
      const { error } = await supabase
        .from('pings')
        .update({ status: 'cancelled' })
        .eq('id', pingId);
      if (error) throw error;
    },
    onSuccess: (_data, pingId) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, pingId] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, 'feed'] });
    },
  });
}

export function useStartVoting() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (pingId: string) => {
      // Deadline (if any) is computed server-side by start_ping_voting from
      // vote_timer_minutes, avoiding client clock-skew.
      const { error } = await supabase.rpc('start_ping_voting', { p_ping_id: pingId });

      if (error) throw error;
    },
    onSuccess: (_data, pingId) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, pingId] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, 'feed'] });
    },
  });
}

/**
 * Bumps pings.places_batch, which re-triggers the existing
 * fetch-nearby-places webhook (it fires on any pings UPDATE) to fetch
 * another round of suggestions. Capped server-side at 3 batches; the RPC
 * returns no row once the cap is reached or the caller isn't an "in" member.
 */
export function useRequestMorePlaces() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (pingId: string) => {
      const { error } = await supabase.rpc('request_more_places', { p_ping_id: pingId });
      if (error) throw error;
    },
    onSuccess: (_data, pingId) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, pingId] });
    },
  });
}
