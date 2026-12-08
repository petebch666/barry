-- Travel modes (beta feedback: Barry must work in big cities). Each "in"
-- answer says how that person travels; venues are ranked by everyone's travel
-- time instead of distance from the midpoint (fetch-nearby-places,
-- _shared/travel.ts). The profile remembers the last mode used as the default.
-- No new policy: the existing rsvps and profiles policies cover these columns.

ALTER TABLE rsvps
  ADD COLUMN travel_mode TEXT NOT NULL DEFAULT 'transit'
    CHECK (travel_mode IN ('transit', 'bicycle', 'walk', 'drive'));

ALTER TABLE profiles
  ADD COLUMN preferred_travel_mode TEXT NOT NULL DEFAULT 'transit'
    CHECK (preferred_travel_mode IN ('transit', 'bicycle', 'walk', 'drive'));

-- Aggregates only, rounded to the minute: each member's own trip time is
-- derived from their location, which must not outlive the ping.
ALTER TABLE places
  ADD COLUMN travel_minutes_max INTEGER CHECK (travel_minutes_max >= 0),
  ADD COLUMN travel_minutes_avg INTEGER CHECK (travel_minutes_avg >= 0);

-- ─── Data export (018, 020, 028): add the travel modes ─────────
CREATE OR REPLACE FUNCTION export_my_data()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'exported_at', NOW(),
    'account', jsonb_build_object('id', auth.uid(), 'email', auth.jwt() ->> 'email'),
    'profile', (
      SELECT jsonb_build_object(
        'display_name', p.display_name, 'avatar_url', p.avatar_url,
        'preferred_travel_mode', p.preferred_travel_mode,
        'created_at', p.created_at, 'updated_at', p.updated_at)
      FROM profiles p WHERE p.id = auth.uid()
    ),
    'groups', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'group', g.name, 'role', gm.role, 'joined_at', gm.joined_at,
        'created_by_you', g.created_by = auth.uid()) ORDER BY gm.joined_at)
      FROM group_members gm JOIN groups g ON g.id = gm.group_id
      WHERE gm.user_id = auth.uid()
    ), '[]'::jsonb),
    'pings_sent', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'group', g.name, 'message', pi.message, 'proposed_time', pi.proposed_time,
        'status', pi.status, 'created_at', pi.created_at) ORDER BY pi.created_at)
      FROM pings pi JOIN groups g ON g.id = pi.group_id
      WHERE pi.created_by = auth.uid()
    ), '[]'::jsonb),
    'rsvps', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'ping', pi.message, 'status', r.status, 'travel_mode', r.travel_mode,
        'latitude', r.latitude, 'longitude', r.longitude,
        'location_updated_at', r.location_updated_at, 'updated_at', r.updated_at)
        ORDER BY r.updated_at)
      FROM rsvps r JOIN pings pi ON pi.id = r.ping_id
      WHERE r.user_id = auth.uid()
    ), '[]'::jsonb),
    'time_suggestions', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'ping', pi.message, 'suggested_time', ts.suggested_time,
        'created_at', ts.created_at, 'updated_at', ts.updated_at)
        ORDER BY ts.created_at)
      FROM time_suggestions ts JOIN pings pi ON pi.id = ts.ping_id
      WHERE ts.user_id = auth.uid()
    ), '[]'::jsonb),
    'venues_suggested', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'ping', pi.message, 'name', pl.name, 'address', pl.address,
        'created_at', pl.created_at) ORDER BY pl.created_at)
      FROM places pl JOIN pings pi ON pi.id = pl.ping_id
      WHERE pl.suggested_by = auth.uid()
    ), '[]'::jsonb),
    'votes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'ping', pi.message, 'venue', pl.name, 'created_at', v.created_at)
        ORDER BY v.created_at)
      FROM votes v
      JOIN pings pi ON pi.id = v.ping_id
      JOIN places pl ON pl.id = v.place_id
      WHERE v.user_id = auth.uid()
    ), '[]'::jsonb),
    'saved_places', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'name', sp.name, 'address', sp.address, 'category', sp.category,
        'latitude', sp.latitude, 'longitude', sp.longitude,
        'created_at', sp.created_at) ORDER BY sp.created_at)
      FROM saved_places sp WHERE sp.user_id = auth.uid()
    ), '[]'::jsonb),
    'place_ratings', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'place', sp.name, 'rating', pr.rating,
        'created_at', pr.created_at, 'updated_at', pr.updated_at)
        ORDER BY pr.created_at)
      FROM place_ratings pr JOIN saved_places sp ON sp.id = pr.place_id
      WHERE pr.user_id = auth.uid()
    ), '[]'::jsonb),
    'push_tokens', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'platform', pt.platform, 'updated_at', pt.updated_at))
      FROM push_tokens pt WHERE pt.user_id = auth.uid()
    ), '[]'::jsonb),
    'feedback', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'kind', f.kind, 'rating', f.rating, 'message', f.message,
        'app_version', f.app_version, 'platform', f.platform,
        'created_at', f.created_at) ORDER BY f.created_at)
      FROM feedback f WHERE f.user_id = auth.uid()
    ), '[]'::jsonb)
  )
$$;
