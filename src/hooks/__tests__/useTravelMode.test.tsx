import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, act } from '@testing-library/react-native';
import { supabase } from '@/lib/supabase';
import { useUpsertRsvp } from '@/hooks/useRsvps';
import { useCreatePing } from '@/hooks/usePings';
import { TravelModeSchema, UpsertRsvpSchema } from '@/schemas';

jest.mock('@/lib/supabase', () => ({
  supabase: { from: jest.fn(), auth: { getUser: jest.fn() } },
}));

const PING = '550e8400-e29b-41d4-a716-446655440000';
const GROUP = '660e8400-e29b-41d4-a716-446655440000';
const ME = '9b2d7c1e-1111-4a2b-9c3d-123456789abc';
const from = jest.mocked(supabase.from);

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// Records every write per table: upsert / insert / update payloads.
function mockTables() {
  const writes: { table: string; op: string; payload: unknown }[] = [];
  from.mockImplementation(((table: string) => {
    const record = (op: string) => (payload: unknown) => {
      writes.push({ table, op, payload });
      const done = Promise.resolve({ data: null, error: null });
      const chain = {
        eq: () => chain,
        select: () => chain,
        single: () => Promise.resolve({ data: { id: PING, group_id: GROUP }, error: null }),
        then: done.then.bind(done),
      };
      return chain;
    };
    return { upsert: record('upsert'), insert: record('insert'), update: record('update') };
  }) as never);
  return writes;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(supabase.auth.getUser).mockResolvedValue({ data: { user: { id: ME } } } as never);
});

describe('travel mode schemas', () => {
  it('accepts the four modes only', () => {
    for (const m of ['transit', 'bicycle', 'walk', 'drive']) expect(TravelModeSchema.safeParse(m).success).toBe(true);
    expect(TravelModeSchema.safeParse('teleport').success).toBe(false);
    expect(UpsertRsvpSchema.safeParse({ ping_id: PING, status: 'in', travel_mode: 'boat' }).success).toBe(false);
  });
});

describe('useUpsertRsvp', () => {
  it('saves the mode with the answer and remembers it on the profile', async () => {
    const writes = mockTables();
    const { result } = await renderHook(() => useUpsertRsvp(), { wrapper });
    await act(() => result.current.mutateAsync({ ping_id: PING, status: 'in', travel_mode: 'bicycle' }));

    expect(writes[0]).toMatchObject({ table: 'rsvps', op: 'upsert', payload: { status: 'in', travel_mode: 'bicycle' } });
    expect(writes[1]).toEqual({ table: 'profiles', op: 'update', payload: { preferred_travel_mode: 'bicycle' } });
  });

  it('leaves the profile alone when the person is not in', async () => {
    const writes = mockTables();
    const { result } = await renderHook(() => useUpsertRsvp(), { wrapper });
    await act(() => result.current.mutateAsync({ ping_id: PING, status: 'out' }));

    expect(writes.map((w) => w.table)).toEqual(['rsvps']);
    expect(writes[0].payload).not.toHaveProperty('travel_mode');
  });
});

describe('useCreatePing', () => {
  it("puts the pinger in with their mode, and never sends the mode to the ping itself", async () => {
    const writes = mockTables();
    const { result } = await renderHook(() => useCreatePing(), { wrapper });
    await act(() => result.current.mutateAsync({ group_id: GROUP, message: 'Drinks?', travel_mode: 'walk' }));

    const ping = writes.find((w) => w.table === 'pings');
    expect(ping?.payload).not.toHaveProperty('travel_mode');
    expect(writes.find((w) => w.table === 'rsvps')?.payload).toMatchObject({ status: 'in', travel_mode: 'walk' });
    expect(writes.find((w) => w.table === 'profiles')?.payload).toEqual({ preferred_travel_mode: 'walk' });
  });
});
