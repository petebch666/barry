import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  estimateMinutes,
  rankVenues,
  TRANSIT_PENALTY_MIN,
  TRANSIT_SHORTLIST,
  travelTimes,
  type Traveller,
} from './travel.ts';

const at = (latitude: number, longitude: number) => ({ latitude, longitude });
const noPause = () => Promise.resolve();

Deno.test('estimateMinutes: slower modes take longer; transit adds its penalty', () => {
  const a = at(48.8566, 2.3522);
  const b = at(48.8738, 2.2950); // ~4.6 km
  const walk = estimateMinutes(a, b, 'walk');
  const bike = estimateMinutes(a, b, 'bicycle');
  const car = estimateMinutes(a, b, 'drive');
  assert(walk > bike && bike > car, `${walk} > ${bike} > ${car}`);
  assertEquals(estimateMinutes(a, a, 'transit'), TRANSIT_PENALTY_MIN);
});

Deno.test('rankVenues: the shortest longest trip first, then the shortest average', () => {
  // times[traveller][venue]
  const times = [
    [10, 25, 20, 20],
    [30, 25, 20, 18],
  ];
  assertEquals(rankVenues(times), [
    { index: 3, maxMinutes: 20, avgMinutes: 19 },
    { index: 2, maxMinutes: 20, avgMinutes: 20 },
    { index: 1, maxMinutes: 25, avgMinutes: 25 },
    { index: 0, maxMinutes: 30, avgMinutes: 20 },
  ]);
  assertEquals(rankVenues([]), []);
});

// A fake Geoapify: the matrix answers 7 minutes per cell per mode index,
// routing answers 12 minutes, and every call is recorded.
function fakeGeoapify(opts: { matrixStatus?: number; routingStatus?: number } = {}) {
  const calls: { kind: 'matrix' | 'routing'; mode: string; sources?: number }[] = [];
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/routematrix')) {
      const body = JSON.parse(String(init?.body));
      calls.push({ kind: 'matrix', mode: body.mode, sources: body.sources.length });
      if (opts.matrixStatus) return new Response('{}', { status: opts.matrixStatus });
      const cell = { bicycle: 7, walk: 30, drive: 4 }[body.mode as string]! * 60;
      return Response.json({
        sources_to_targets: body.sources.map(() => body.targets.map(() => ({ time: cell }))),
      });
    }
    calls.push({ kind: 'routing', mode: new URL(url).searchParams.get('mode')! });
    if (opts.routingStatus) return new Response('{}', { status: opts.routingStatus });
    return Response.json({ features: [{ properties: { time: 12 * 60 } }] });
  }) as typeof fetch;
  return { fetchFn, calls };
}

const venues = Array.from({ length: 14 }, (_, k) => at(48.85 + k * 0.002, 2.35));

Deno.test('travelTimes: one matrix call per non-transit mode, measured times replace estimates', async () => {
  const people: Traveller[] = [
    { location: at(48.84, 2.33), mode: 'bicycle' },
    { location: at(48.86, 2.37), mode: 'bicycle' },
    { location: at(48.87, 2.30), mode: 'drive' },
  ];
  const { fetchFn, calls } = fakeGeoapify();
  const { times, measured, comparable } = await travelTimes(people, venues, { fetchFn, key: 'k', pause: noPause });
  assertEquals(calls, [
    { kind: 'matrix', mode: 'bicycle', sources: 2 },
    { kind: 'matrix', mode: 'drive', sources: 1 },
  ]);
  assert(measured);
  assertEquals(times[0][0], 7);
  assertEquals(times[2][13], 4);
  assertEquals(comparable.length, venues.length);
});

Deno.test('travelTimes: transit riders get routing calls on the shortlist only, plus the penalty', async () => {
  const people: Traveller[] = [
    { location: at(48.84, 2.33), mode: 'transit' },
    { location: at(48.86, 2.37), mode: 'walk' },
  ];
  const { fetchFn, calls } = fakeGeoapify();
  const { times, comparable } = await travelTimes(people, venues, { fetchFn, key: 'k', pause: noPause, alwaysMeasure: [13] });
  const routing = calls.filter((c) => c.kind === 'routing');
  assert(routing.every((c) => c.mode === 'approximated_transit'));
  // Ten best venues by estimate, plus the saved place that must be measured.
  const expected = new Set([...comparable]);
  assert(expected.has(13));
  assertEquals(routing.length, expected.size);
  assert(comparable.length <= TRANSIT_SHORTLIST + 1);
  for (const j of comparable) assertEquals(times[0][j], 12 + TRANSIT_PENALTY_MIN);
});

Deno.test('travelTimes: failed calls fall back to estimates, never drop a venue', async () => {
  const people: Traveller[] = [
    { location: at(48.84, 2.33), mode: 'transit' },
    { location: at(48.86, 2.37), mode: 'drive' },
  ];
  const { fetchFn } = fakeGeoapify({ matrixStatus: 500, routingStatus: 429 });
  const { times, measured } = await travelTimes(people, venues, { fetchFn, key: 'k', pause: noPause });
  assertEquals(measured, false);
  assertEquals(times[1][0], estimateMinutes(people[1].location, venues[0], 'drive'));
  assertEquals(times[0].length, venues.length);
});

Deno.test('travelTimes: without a key, estimates only and no calls', async () => {
  const { fetchFn, calls } = fakeGeoapify();
  const people: Traveller[] = [{ location: at(48.84, 2.33), mode: 'transit' }];
  const { measured, comparable } = await travelTimes(people, venues, { fetchFn, key: null });
  assertEquals(calls.length, 0);
  assertEquals(measured, false);
  assertEquals(comparable.length, venues.length);
});
