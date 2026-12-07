-- Time suggestions (beta feedback). The pinger proposes a time in
-- pings.proposed_time; anyone else in the group can suggest another one, one
-- suggestion each, which they can change or withdraw. The pinger picks a time
-- by setting pings.proposed_time (the existing pings update policy). The
-- notify-time function tells the pinger about a suggestion, and everyone who
-- answered about a new time.

CREATE TABLE time_suggestions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ping_id        UUID NOT NULL REFERENCES pings(id) ON DELETE CASCADE,
  -- Personal, like an RSVP: goes with the account (017 keeps only shared data).
  user_id        UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  suggested_time TIMESTAMPTZ NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ping_id, user_id)
);

CREATE TRIGGER time_suggestions_updated_at
  BEFORE UPDATE ON time_suggestions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Realtime: UPDATE and DELETE events need the old row to check the SELECT
-- policy (see 008).
ALTER TABLE time_suggestions REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE time_suggestions;
  END IF;
END $$;

-- ─── RLS ─────────────────────────────────────────────────────
ALTER TABLE time_suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "time_suggestions: group members can read"
  ON time_suggestions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM pings p
      WHERE p.id = time_suggestions.ping_id AND is_group_member(p.group_id)
    )
  );

-- Members other than the pinger (who sets the time directly), on an active
-- ping, for a time in the next 60 days.
CREATE POLICY "time_suggestions: members suggest on active pings"
  ON time_suggestions FOR INSERT
  WITH CHECK (
    time_suggestions.user_id = auth.uid()
    AND time_suggestions.suggested_time > NOW()
    AND time_suggestions.suggested_time < NOW() + INTERVAL '60 days'
    AND EXISTS (
      SELECT 1 FROM pings p
      WHERE p.id = time_suggestions.ping_id
        AND p.status IN ('open', 'voting')
        AND p.created_by IS DISTINCT FROM auth.uid()
        AND is_group_member(p.group_id)
    )
  );

CREATE POLICY "time_suggestions: own suggestion update on active pings"
  ON time_suggestions FOR UPDATE
  USING (time_suggestions.user_id = auth.uid())
  WITH CHECK (
    time_suggestions.user_id = auth.uid()
    AND time_suggestions.suggested_time > NOW()
    AND time_suggestions.suggested_time < NOW() + INTERVAL '60 days'
    AND EXISTS (
      SELECT 1 FROM pings p
      WHERE p.id = time_suggestions.ping_id
        AND p.status IN ('open', 'voting')
        AND p.created_by IS DISTINCT FROM auth.uid()
        AND is_group_member(p.group_id)
    )
  );

CREATE POLICY "time_suggestions: own suggestion delete"
  ON time_suggestions FOR DELETE
  USING (time_suggestions.user_id = auth.uid());

-- ─── Notifications ───────────────────────────────────────────
CREATE TRIGGER notify_time_on_suggestion
  AFTER INSERT ON time_suggestions
  FOR EACH ROW EXECUTE FUNCTION call_edge_function('notify-time');

CREATE TRIGGER notify_time_on_suggestion_change
  AFTER UPDATE ON time_suggestions
  FOR EACH ROW WHEN (OLD.suggested_time IS DISTINCT FROM NEW.suggested_time)
  EXECUTE FUNCTION call_edge_function('notify-time');

CREATE TRIGGER notify_time_on_ping_time
  AFTER UPDATE ON pings
  FOR EACH ROW WHEN (OLD.proposed_time IS DISTINCT FROM NEW.proposed_time)
  EXECUTE FUNCTION call_edge_function('notify-time');

-- ─── Data export (018, 020): add the user's time suggestions ──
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
        'ping', pi.message, 'status', r.status,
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
