-- Only the pinger can suggest a place by hand (beta feedback). Anyone who is
-- in still gets automatic suggestions and can ask for more (request_more_places);
-- the Edge Functions insert those with the service role, so this policy
-- doesn't apply to them.
DROP POLICY "places: in-rsvp members can insert" ON places;

CREATE POLICY "places: the pinger can suggest while the ping is active"
  ON places FOR INSERT
  WITH CHECK (
    (places.suggested_by IS NULL OR places.suggested_by = auth.uid())
    AND EXISTS (
      SELECT 1 FROM pings p
      WHERE p.id = places.ping_id
        AND p.created_by = auth.uid()
        AND p.status IN ('open', 'voting')
        AND is_group_member(p.group_id)
    )
  );
