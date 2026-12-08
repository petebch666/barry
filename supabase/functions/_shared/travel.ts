// Travel times from each member, by their own mode, to candidate venues, so
// venues can be ranked by time instead of distance from the midpoint.
//
// Bike, walk and car: one Geoapify Route Matrix call per mode. Public transport:
// the Matrix API has no transit mode, so it takes one Routing call per
// (member, venue) with `approximated_transit` (OSM transit routes, no timetables;
// `transit` was far off in Paris). Those calls are slow and rate limited, so
// only a shortlist of venues gets them, chosen with estimates first.
//
// Logs never carry coordinates: they come from members' locations, which must
// not outlive the ping.
import type { LatLng } from './osm.ts';

export const TRAVEL_MODES = ['transit', 'bicycle', 'walk', 'drive'] as const;
export type TravelMode = typeof TRAVEL_MODES[number];

export interface Traveller {
  location: LatLng;
  mode: TravelMode;
}

// approximated_transit leaves out waiting and transfers: it ran 5–10 min short
// of real trips in Paris (Dec 2026 test).
export const TRANSIT_PENALTY_MIN = 5;
export const TRANSIT_SHORTLIST = 10;
const MATRIX_URL = 'https://api.geoapify.com/v1/routematrix';
const ROUTING_URL = 'https://api.geoapify.com/v1/routing';
const TIMEOUT_MS = 10_000;
// Free plan: 5 requests per second.
const BURST = 4;
const BURST_PAUSE_MS = 1_000;

// First-pass speeds over a straight line stretched by 30% for the street
// network. Only used to choose the transit shortlist, or when a call fails.
const ESTIMATE_KMH: Record<TravelMode, number> = { transit: 18, bicycle: 15, walk: 4.5, drive: 25 };
const DETOUR = 1.3;

export function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const toRad = (d: number) => d * Math.PI / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

export function estimateMinutes(from: LatLng, to: LatLng, mode: TravelMode): number {
  const km = (haversineMeters(from, to) / 1000) * DETOUR;
  const minutes = (km / ESTIMATE_KMH[mode]) * 60;
  return Math.round(mode === 'transit' ? minutes + TRANSIT_PENALTY_MIN : minutes);
}

export interface VenueScore {
  index: number;
  maxMinutes: number;
  avgMinutes: number;
}

/**
 * times[traveller][venue] in minutes. Fairest first: the shortest longest
 * trip, then the shortest average.
 */
export function rankVenues(times: number[][]): VenueScore[] {
  if (!times.length) return [];
  const venueCount = times[0].length;
  const scores: VenueScore[] = [];
  for (let j = 0; j < venueCount; j++) {
    const column = times.map((row) => row[j]);
    scores.push({
      index: j,
      maxMinutes: Math.max(...column),
      avgMinutes: Math.round(column.reduce((a, b) => a + b, 0) / column.length),
    });
  }
  return scores.sort((a, b) => a.maxMinutes - b.maxMinutes || a.avgMinutes - b.avgMinutes);
}

const lonLat = (p: LatLng) => [p.longitude, p.latitude];

async function matrixMinutes(
  mode: Exclude<TravelMode, 'transit'>,
  sources: LatLng[],
  targets: LatLng[],
  key: string,
  fetchFn: typeof fetch,
): Promise<(number | null)[][] | null> {
  try {
    const res = await fetchFn(`${MATRIX_URL}?apiKey=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode,
        sources: sources.map((p) => ({ location: lonLat(p) })),
        targets: targets.map((p) => ({ location: lonLat(p) })),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel();
      console.warn(`Route Matrix (${mode}) returned ${res.status}`);
      return null;
    }
    const body = await res.json() as { sources_to_targets?: { time?: number | null }[][] };
    return sources.map((_, i) =>
      targets.map((_, j) => {
        const time = body.sources_to_targets?.[i]?.[j]?.time;
        return typeof time === 'number' ? Math.round(time / 60) : null;
      })
    );
  } catch (err) {
    console.warn(`Route Matrix (${mode}) failed:`, err instanceof Error ? err.name : err);
    return null;
  }
}

async function transitMinutes(from: LatLng, to: LatLng, key: string, fetchFn: typeof fetch): Promise<number | null> {
  try {
    const waypoints = `${from.latitude},${from.longitude}|${to.latitude},${to.longitude}`;
    const res = await fetchFn(`${ROUTING_URL}?waypoints=${waypoints}&mode=approximated_transit&apiKey=${key}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const body = await res.json() as { features?: { properties?: { time?: number } }[] };
    const time = body.features?.[0]?.properties?.time;
    return typeof time === 'number' ? Math.round(time / 60) + TRANSIT_PENALTY_MIN : null;
  } catch {
    return null;
  }
}

export interface TravelOptions {
  fetchFn?: typeof fetch;
  // null = no key (tests): estimates only. Omitted = the Edge Function secret.
  key?: string | null;
  pause?: (ms: number) => Promise<void>;
  // Venues that get real transit times whatever their estimate (members' saved places).
  alwaysMeasure?: number[];
}

/**
 * Minutes from each traveller to each venue, times[traveller][venue]. Every
 * cell starts as an estimate and is replaced by Geoapify's time when a call
 * succeeds, so a failed call degrades to the estimate rather than dropping a
 * venue. `measured` says whether any real time came back. `comparable` lists
 * the venues whose times can be ranked against each other: with public
 * transport in the mix, only the shortlist got real transit times.
 */
export async function travelTimes(
  travellers: Traveller[],
  venues: LatLng[],
  {
    fetchFn = fetch,
    key = Deno.env.get('GEOAPIFY_API_KEY') ?? null,
    pause = (ms) => new Promise((r) => setTimeout(r, ms)),
    alwaysMeasure = [],
  }: TravelOptions = {},
): Promise<{ times: number[][]; measured: boolean; comparable: number[] }> {
  const times = travellers.map((t) => venues.map((v) => estimateMinutes(t.location, v, t.mode)));
  let comparable = venues.map((_, j) => j);
  if (!key || !travellers.length || !venues.length) return { times, measured: false, comparable };
  let measured = false;

  for (const mode of ['bicycle', 'walk', 'drive'] as const) {
    const who = travellers.map((t, i) => (t.mode === mode ? i : -1)).filter((i) => i >= 0);
    if (!who.length) continue;
    const result = await matrixMinutes(mode, who.map((i) => travellers[i].location), venues, key, fetchFn);
    if (!result) continue;
    who.forEach((i, row) => result[row].forEach((m, j) => {
      if (m !== null) { times[i][j] = m; measured = true; }
    }));
  }

  const riders = travellers.map((t, i) => (t.mode === 'transit' ? i : -1)).filter((i) => i >= 0);
  if (riders.length) {
    const best = rankVenues(times).slice(0, TRANSIT_SHORTLIST).map((s) => s.index);
    const shortlist = [...new Set([...best, ...alwaysMeasure])];
    comparable = shortlist;
    const jobs = riders.flatMap((i) => shortlist.map((j) => [i, j] as const));
    for (let k = 0; k < jobs.length; k += BURST) {
      if (k > 0) await pause(BURST_PAUSE_MS);
      const burst = jobs.slice(k, k + BURST);
      const minutes = await Promise.all(
        burst.map(([i, j]) => transitMinutes(travellers[i].location, venues[j], key, fetchFn)),
      );
      burst.forEach(([i, j], n) => {
        const m = minutes[n];
        if (m !== null) { times[i][j] = m; measured = true; }
      });
    }
  }

  return { times, measured, comparable };
}
