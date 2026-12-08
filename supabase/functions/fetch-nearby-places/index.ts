/**
 * Triggered via DB Webhook on UPDATE of pings WHERE status = 'voting'.
 *
 * 1. Reads "in" RSVPs with location for the ping.
 * 2. Computes the barycenter of member locations.
 * 3. Looks up restaurants/bars within SEARCH_RADIUS_M from OpenStreetMap
 *    (Geoapify, falling back to Overpass and Nominatim; see _shared/osm.ts).
 * 4. Times each member's trip, by their own travel mode, to the nearest
 *    POOL_SIZE candidates and to participants' saved places (_shared/travel.ts),
 *    and keeps the MAX_PLACES with the shortest longest trip.
 * 5. Inserts them into the places table with the longest and average trip.
 *
 * The client subscribes to the places Realtime channel and renders cards as
 * they arrive — no polling required.
 *
 * Batches: pings.places_batch starts at 1 and is bumped by the
 * request_more_places() RPC when the group wants another round of
 * suggestions. Since this webhook fires on any UPDATE of pings (not just
 * the initial 'open'→'voting' transition), this function tracks the
 * highest places.batch already inserted for the ping and skips re-fetching
 * unless places_batch has actually advanced past that — re-querying with a
 * wider result limit and inserting only places not already present
 * (deduped by external_id / proximity).
 */
import { createServiceClient } from '../_shared/supabase-client.ts';
import { forbidden, isServiceCall } from '../_shared/auth.ts';
import { findVenues, type LatLng } from '../_shared/osm.ts';
import { haversineMeters, rankVenues, travelTimes, TRAVEL_MODES, type TravelMode } from '../_shared/travel.ts';

// Wide enough that ranking by time can prefer a venue off the midpoint when
// it's better connected.
const SEARCH_RADIUS_M = 800;
const SAVED_RADIUS_M = 800;
const MAX_PLACES = 8;
// Candidates timed per batch: the nearest ones to the midpoint.
const POOL_SIZE = 25;
const RESULT_LIMIT = 30;
const DUPLICATE_M = 50;

function computeBarycenter(points: LatLng[]): LatLng | null {
  if (!points.length) return null;
  let latSum = 0, lngSum = 0;
  for (const p of points) { latSum += p.latitude; lngSum += p.longitude; }
  return { latitude: latSum / points.length, longitude: lngSum / points.length };
}

const asMode = (m: string | null): TravelMode =>
  (TRAVEL_MODES as readonly string[]).includes(m ?? '') ? m as TravelMode : 'transit';

Deno.serve(async (req) => {
  if (!(await isServiceCall(req))) return forbidden();

  try {
    const { record } = await req.json();
    const { id: pingId, status, places_batch: placesBatch } = record as {
      id: string; group_id: string; status: string; places_batch: number;
    };

    if (status !== 'voting') return Response.json({ skipped: true });

    const supabase = createServiceClient();

    // Batch-aware idempotency guard: skip only if we've already fetched up
    // to (or past) the ping's current places_batch — lets a places_batch
    // bump re-trigger a fetch, while ignoring unrelated re-deliveries of
    // this same webhook for the same batch.
    const { data: existingPlaces } = await supabase
      .from('places')
      .select('external_id, latitude, longitude, batch')
      .eq('ping_id', pingId);

    const maxExistingBatch = (existingPlaces ?? []).reduce((max, p) => Math.max(max, p.batch ?? 1), 0);
    if (maxExistingBatch >= placesBatch) return Response.json({ skipped: 'already_fetched_this_batch' });

    const existingExternalIds = new Set(
      (existingPlaces ?? []).map((p: { external_id: string | null }) => p.external_id).filter(Boolean),
    );
    const existingPoints: LatLng[] = (existingPlaces ?? []).map(
      (p: { latitude: number; longitude: number }) => ({ latitude: p.latitude, longitude: p.longitude }),
    );

    const { data: rsvps } = await supabase
      .from('rsvps')
      .select('user_id, latitude, longitude, travel_mode')
      .eq('ping_id', pingId)
      .eq('status', 'in')
      .not('latitude', 'is', null);

    const travellers = (rsvps ?? []).map((r: { latitude: number; longitude: number; travel_mode: string | null }) => ({
      location: { latitude: r.latitude, longitude: r.longitude },
      mode: asMode(r.travel_mode),
    }));
    const barycenter = computeBarycenter(travellers.map((t) => t.location));
    if (!barycenter) return Response.json({ skipped: 'no_location_data' });

    // Each batch widens the result window, so "Find more places" has a real
    // pool of not-yet-seen venues.
    const { source, candidates } = await findVenues(barycenter, SEARCH_RADIUS_M, RESULT_LIMIT * placesBatch);
    const pool = candidates
      .filter((c) => !existingExternalIds.has(c.externalId))
      .sort((x, y) => haversineMeters(barycenter, x) - haversineMeters(barycenter, y))
      .slice(0, POOL_SIZE);

    type Saved = { name: string; address: string | null; latitude: number; longitude: number; category: string | null; osm_id: string | null; user_id: string };
    let saved: Saved[] = [];
    if (rsvps?.length) {
      const { data } = await supabase
        .from('saved_places')
        .select('name, address, latitude, longitude, category, osm_id, user_id')
        .in('user_id', rsvps.map((r: { user_id: string }) => r.user_id));
      saved = (data ?? []).filter((sp: Saved) =>
        haversineMeters(barycenter, sp) <= SAVED_RADIUS_M &&
        !existingPoints.some((p) => haversineMeters(p, sp) < DUPLICATE_M)
      );
    }

    const venues: LatLng[] = [...pool, ...saved];
    const savedIndexes = saved.map((_, k) => pool.length + k);
    const { times, measured, comparable } = await travelTimes(travellers, venues, { alwaysMeasure: savedIndexes });
    const scores = new Map(rankVenues(times).map((s) => [s.index, s]));
    const minutes = (j: number) => {
      const score = scores.get(j);
      // Estimates only (no key, every call failed): rank with them, don't show them.
      return measured && score
        ? { travel_minutes_max: score.maxMinutes, travel_minutes_avg: score.avgMinutes }
        : { travel_minutes_max: null, travel_minutes_avg: null };
    };

    const chosen = [...scores.values()]
      .filter((s) => s.index < pool.length && comparable.includes(s.index))
      .slice(0, MAX_PLACES)
      .map((s) => s.index);
    console.log(`Venues from ${source}: ${candidates.length} found, ${pool.length} timed (${measured ? 'measured' : 'estimated'}), ${chosen.length} kept`);

    const placesToInsert: Record<string, unknown>[] = chosen.map((j) => {
      const c = pool[j];
      return {
        ping_id: pingId,
        name: c.name,
        address: c.address,
        latitude: c.latitude,
        longitude: c.longitude,
        category: c.category,
        source: 'osm',
        external_id: c.externalId,
        photo_url: null,
        rating: null,
        suggested_by: null,
        batch: placesBatch,
        ...minutes(j),
      };
    });

    // Members' own favorites stay in whatever their time, unless one of the
    // chosen venues is the same place.
    const chosenPoints = chosen.map((j) => pool[j]);
    saved.forEach((sp, k) => {
      if (chosenPoints.some((p) => haversineMeters(p, sp) < DUPLICATE_M)) return;
      placesToInsert.push({
        ping_id: pingId,
        name: sp.name,
        address: sp.address ?? null,
        latitude: sp.latitude,
        longitude: sp.longitude,
        category: sp.category ?? null,
        source: 'manual',
        external_id: sp.osm_id ?? null,
        photo_url: null,
        rating: null,
        suggested_by: sp.user_id,
        batch: placesBatch,
        ...minutes(pool.length + k),
      });
    });

    if (placesToInsert.length) {
      const { error } = await supabase.from('places').insert(placesToInsert);
      if (error) throw error;
    }

    return Response.json({ inserted: placesToInsert.length });
  } catch (err) {
    console.error('fetch-nearby-places error:', err);
    return Response.json({ error: String(err) }, { status: 500 });
  }
});
