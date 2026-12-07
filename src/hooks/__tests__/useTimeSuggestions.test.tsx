import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, act } from '@testing-library/react-native';
import { supabase } from '@/lib/supabase';
import { useSuggestTime, useWithdrawTimeSuggestion } from '@/hooks/useTimeSuggestions';
import { useSetPingTime } from '@/hooks/usePings';
import { MeetupTimeSchema, SuggestTimeSchema } from '@/schemas';

jest.mock('@/lib/supabase', () => ({
  supabase: { from: jest.fn(), auth: { getUser: jest.fn() } },
}));

const PING = '550e8400-e29b-41d4-a716-446655440000';
const ME = '9b2d7c1e-1111-4a2b-9c3d-123456789abc';
const HOUR = 60 * 60 * 1000;
const inHours = (h: number) => new Date(Date.now() + h * HOUR).toISOString();
const from = jest.mocked(supabase.from);

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(supabase.auth.getUser).mockResolvedValue({ data: { user: { id: ME } } } as never);
});

describe('MeetupTimeSchema', () => {
  it('accepts a time in the next 60 days', () => {
    expect(MeetupTimeSchema.safeParse(inHours(2)).success).toBe(true);
    expect(MeetupTimeSchema.safeParse(inHours(59 * 24)).success).toBe(true);
  });

  it('rejects the past, more than 60 days ahead, and non-dates', () => {
    expect(MeetupTimeSchema.safeParse(inHours(-1)).success).toBe(false);
    expect(MeetupTimeSchema.safeParse(inHours(61 * 24)).success).toBe(false);
    expect(MeetupTimeSchema.safeParse('tonight').success).toBe(false);
  });

  it('explains why', () => {
    const r = SuggestTimeSchema.safeParse({ ping_id: PING, suggested_time: inHours(-1) });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Pick a time in the future');
  });
});

describe('useSuggestTime', () => {
  it('upserts one suggestion per person', async () => {
    const upsert = jest.fn().mockResolvedValue({ error: null });
    from.mockReturnValue({ upsert } as never);
    const { result } = await renderHook(() => useSuggestTime(), { wrapper });
    const time = inHours(3);
    await act(() => result.current.mutateAsync({ ping_id: PING, suggested_time: time }));

    expect(from).toHaveBeenCalledWith('time_suggestions');
    expect(upsert).toHaveBeenCalledWith(
      { ping_id: PING, user_id: ME, suggested_time: time },
      { onConflict: 'ping_id,user_id' },
    );
  });

  it('rejects a past time before touching the database', async () => {
    const { result } = await renderHook(() => useSuggestTime(), { wrapper });
    await expect(
      act(() => result.current.mutateAsync({ ping_id: PING, suggested_time: inHours(-2) })),
    ).rejects.toThrow();
    expect(from).not.toHaveBeenCalled();
  });

  it('surfaces a database refusal', async () => {
    from.mockReturnValue({ upsert: jest.fn().mockResolvedValue({ error: new Error('row-level security') }) } as never);
    const { result } = await renderHook(() => useSuggestTime(), { wrapper });
    await expect(
      act(() => result.current.mutateAsync({ ping_id: PING, suggested_time: inHours(3) })),
    ).rejects.toThrow('row-level security');
  });
});

describe('useWithdrawTimeSuggestion', () => {
  it("deletes only the user's own suggestion", async () => {
    const second = jest.fn().mockResolvedValue({ error: null });
    const first = jest.fn().mockReturnValue({ eq: second });
    const del = jest.fn().mockReturnValue({ eq: first });
    from.mockReturnValue({ delete: del } as never);
    const { result } = await renderHook(() => useWithdrawTimeSuggestion(), { wrapper });
    await act(() => result.current.mutateAsync(PING));

    expect(first).toHaveBeenCalledWith('ping_id', PING);
    expect(second).toHaveBeenCalledWith('user_id', ME);
  });
});

describe('useSetPingTime', () => {
  it("updates the ping's time", async () => {
    const eq = jest.fn().mockResolvedValue({ error: null });
    const update = jest.fn().mockReturnValue({ eq });
    from.mockReturnValue({ update } as never);
    const { result } = await renderHook(() => useSetPingTime(), { wrapper });
    const time = inHours(5);
    await act(() => result.current.mutateAsync({ ping_id: PING, proposed_time: time }));

    expect(from).toHaveBeenCalledWith('pings');
    expect(update).toHaveBeenCalledWith({ proposed_time: time });
    expect(eq).toHaveBeenCalledWith('id', PING);
  });
});
