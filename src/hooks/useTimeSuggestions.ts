import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { uniqueTopic } from '@/lib/realtime';
import { SuggestTimeSchema, type SuggestTime, type TimeSuggestion } from '@/schemas';

const QUERY_KEY = 'time_suggestions';

export type TimeSuggestionWithName = TimeSuggestion & {
  profiles: { id: string; display_name: string } | null;
};

/** Other members' suggested times for a ping, earliest first. */
export function useTimeSuggestions(pingId: string) {
  return useQuery({
    queryKey: [QUERY_KEY, pingId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('time_suggestions')
        .select('*, profiles(id, display_name)')
        .eq('ping_id', pingId)
        .order('suggested_time', { ascending: true });

      if (error) throw error;
      return data as TimeSuggestionWithName[];
    },
    enabled: !!pingId,
  });
}

export function useTimeSuggestionsRealtime(pingId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!pingId) return;

    const channel = supabase
      .channel(uniqueTopic(`time_suggestions:${pingId}`))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'time_suggestions', filter: `ping_id=eq.${pingId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: [QUERY_KEY, pingId] });
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [pingId, queryClient]);
}

/** Suggests a time, or replaces the user's earlier suggestion (one each). */
export function useSuggestTime() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SuggestTime) => {
      const parsed = SuggestTimeSchema.parse(input);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { error } = await supabase
        .from('time_suggestions')
        .upsert(
          { ping_id: parsed.ping_id, user_id: user.id, suggested_time: parsed.suggested_time },
          { onConflict: 'ping_id,user_id' },
        );
      if (error) throw error;
    },
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, input.ping_id] });
    },
  });
}

export function useWithdrawTimeSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (pingId: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { error } = await supabase
        .from('time_suggestions')
        .delete()
        .eq('ping_id', pingId)
        .eq('user_id', user.id);
      if (error) throw error;
    },
    onSuccess: (_data, pingId) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, pingId] });
    },
  });
}
