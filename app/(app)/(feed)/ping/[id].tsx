import { useState, useEffect, type ComponentProps } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { LoadError } from '@/components/LoadError';
import { confirmAction, showAlert } from '@/lib/alert';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ScreenScroll } from '@/components/ScreenScroll';
import { usePing, usePingRealtime, useStartVoting, useCancelPing, useRequestMorePlaces } from '@/hooks/usePings';
import { useRsvps, useRsvpsRealtime, useMyRsvp, useUpsertRsvp } from '@/hooks/useRsvps';
import { usePlaces, usePlacesRealtime } from '@/hooks/usePlaces';
import { useVotes, useVotesRealtime, useCastVote, useMyVote, useVoteCounts } from '@/hooks/useVotes';
import { useProfile, useSavePlace } from '@/hooks/useProfile';
import { useMyPingOutcome } from '@/hooks/useFeedback';
import { useGroupMembers } from '@/hooks/useGroups';
import { memberAnswers, type AnswerStatus } from '@/utils/answers';
import { computeBarycenter, haversineMeters } from '@/utils/barycenter';
import { openDirections } from '@/utils/openDirections';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { makeStyles, useColors, type Palette } from '@/lib/theme';
import { Icon } from '@/components/Icon';
import { PingWhen } from '@/components/PingWhen';
import { TravelModeIcon, TRAVEL_MODE_OPTIONS } from '@/components/TravelModePicker';
import PingMap from '@/components/PingMap';
import { MapErrorBoundary } from '@/components/MapErrorBoundary';
import type { Place } from '@/schemas';

function formatCountdown(deadline: string): string {
  const msLeft = new Date(deadline).getTime() - Date.now();
  if (msLeft <= 0) return 'finalizing…';
  const minutes = Math.ceil(msLeft / 60_000);
  if (minutes < 60) return `${minutes}m left`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m left`;
}

export default function PingDetailScreen() {
  const styles = useStyles();
  const colors = useColors();
  const { id: pingId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const { data: ping, isLoading, isError, refetch } = usePing(pingId);
  const { data: rsvps = [] } = useRsvps(pingId);
  const { data: profile } = useProfile();
  const { data: groupMembers = [] } = useGroupMembers(ping?.group_id ?? '');
  const { data: places = [] } = usePlaces(pingId);
  const { data: myRsvp } = useMyRsvp(pingId);
  const { data: myOutcome, isLoading: outcomeLoading } = useMyPingOutcome(pingId);
  const { data: myVote } = useMyVote(pingId);
  const voteCounts = useVoteCounts(pingId);

  usePingRealtime(pingId);
  useRsvpsRealtime(pingId);
  usePlacesRealtime(pingId);
  useVotesRealtime(pingId);

  const inRsvpsWithLocation = rsvps.filter(
    (r) => r.status === 'in' && r.latitude != null && r.longitude != null,
  );
  const barycenter = computeBarycenter(
    inRsvpsWithLocation.map((r) => ({ latitude: r.latitude!, longitude: r.longitude! })),
  );
  const inCount = rsvps.filter((r) => r.status === 'in').length;
  const totalCount = rsvps.length;

  // If the edge function finds nothing (or no one shared a location), the
  // realtime channel never fires. Detect both cases so the spinner doesn't run forever.
  const hasLocationData = inRsvpsWithLocation.length > 0;
  const [placesTimedOut, setPlacesTimedOut] = useState(false);
  useEffect(() => {
    if (ping?.status !== 'voting' || places.length > 0) { setPlacesTimedOut(false); return; }
    const t = setTimeout(() => setPlacesTimedOut(true), 30_000);
    return () => clearTimeout(t);
  }, [ping?.status, places.length]);

  // Re-render every 30s while a vote timer is running so the countdown stays fresh.
  const [, forceTick] = useState(0);
  useEffect(() => {
    if (ping?.status !== 'voting' || !ping.voting_deadline) return;
    const t = setInterval(() => forceTick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, [ping?.status, ping?.voting_deadline]);

  const { mutateAsync: startVoting, isPending: isStartingVoting } = useStartVoting();
  const { mutateAsync: requestMorePlaces, isPending: isRequestingMorePlaces } = useRequestMorePlaces();
  const { mutateAsync: cancelPing, isPending: isCancelling } = useCancelPing();
  const { mutateAsync: castVote, isPending: isCasting } = useCastVote();
  const { mutateAsync: savePlace } = useSavePlace();
  const { mutateAsync: upsertRsvp } = useUpsertRsvp();

  if (isLoading) {
    return (
      <View style={styles.root}>
        <ActivityIndicator style={{ flex: 1 }} color={colors.accent} />
      </View>
    );
  }

  if (!ping) {
    return (
      <View style={styles.root}>
        <ScreenScroll>
          {isError ? (
            <LoadError what="this ping" onRetry={refetch} />
          ) : (
            <Text style={{ fontSize: 16, color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>
              This ping no longer exists.
            </Text>
          )}
        </ScreenScroll>
      </View>
    );
  }

  // From the profile, not the RSVP: a pinger who hasn't answered is still the pinger.
  const isCreator = !!profile?.id && ping.created_by === profile.id;
  const canStartVoting = ping.status === 'open' && inCount >= 2;
  const isConfirmed = ping.status === 'confirmed';
  const isActive = ping.status === 'open' || ping.status === 'voting';

  async function handleCancelPing() {
    const ok = await confirmAction({
      title: 'Cancel ping',
      message: 'All members will be notified. This cannot be undone.',
      confirmText: 'Cancel ping',
      cancelText: 'Keep it',
      destructive: true,
    });
    if (ok) cancelPing(pingId);
  }

  async function handleLeavePing() {
    const ok = await confirmAction({
      title: 'Leave ping',
      message: 'Others may be notified if the meeting point shifts significantly.',
      confirmText: 'Leave',
      cancelText: 'Stay',
      destructive: true,
    });
    if (!ok) return;
    try {
      await upsertRsvp({ ping_id: pingId, status: 'out', location: null });
      router.replace('/(app)/(feed)');
      showAlert('You left this ping', `You're out of “${ping!.message}”. You can rejoin anytime from the feed.`);
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Could not leave the ping.');
    }
  }

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ title: ping.groups?.name ?? 'Ping' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll}>
        {/* Header card */}
        <Card style={styles.section}>
          <Text style={styles.message}>{ping.message}</Text>
          <View style={styles.meta}>
            <Badge status={ping.status} />
            <Text style={styles.rsvpCount}>{inCount}/{totalCount} in</Text>
          </View>
        </Card>

        <PingWhen ping={ping} myUserId={profile?.id} />

        <WhoIsComing answers={memberAnswers(groupMembers, rsvps, ping.created_by)} />

        {/* RSVP button */}
        {!myRsvp && ping.status === 'open' && (
          <Button
            label="Are you in?"
            onPress={() => router.push(`/rsvp/${pingId}`)}
            accessibilityLabel="Respond to this ping"
          />
        )}

        {/* My RSVP status */}
        {myRsvp && (
          <View style={styles.myRsvpRow}>
            <Text style={styles.myRsvpLabel}>
              Your answer:{' '}
              <Text style={styles.myRsvpValue}>{myRsvp.status}</Text>
            </Text>
            {/* Also during voting; "out" gets the rejoin banner below instead. */}
            {isActive && myRsvp.status !== 'out' && (
              <TouchableOpacity
                onPress={() => router.push(`/rsvp/${pingId}`)}
                hitSlop={14}
                accessibilityRole="button"
                accessibilityLabel="Change your answer"
              >
                <Text style={styles.changeLink}>Change</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {myRsvp?.status === 'out' && isActive && (
          <View style={styles.outBanner}>
            <Text style={styles.outTitle}>You're out of this ping</Text>
            <Text style={styles.outHint}>
              {ping.status === 'voting' ? 'Rejoin to vote on a place.' : 'Changed your mind? You can still join.'}
            </Text>
            <Button
              label="I'm in after all"
              onPress={() => router.push(`/rsvp/${pingId}`)}
              accessibilityLabel="Rejoin this ping"
            />
          </View>
        )}

        {/* Location nudge — shown when user is 'in' but hasn't shared location yet */}
        {myRsvp?.status === 'in' && !myRsvp.latitude && ping.status === 'open' && (
          <Button
            label="Share your location"
            onPress={() => router.push(`/rsvp/${pingId}`)}
            accessibilityLabel="Share your location to help compute the meeting point"
          />
        )}

        {/* Map (native only via platform-specific file) */}
        {barycenter && (
          <MapErrorBoundary>
            <PingMap
              barycenter={barycenter}
              memberLocations={inRsvpsWithLocation.map((r) => ({
                id: r.id,
                latitude: r.latitude!,
                longitude: r.longitude!,
              }))}
              places={places.map((p) => ({
                id: p.id,
                latitude: p.latitude,
                longitude: p.longitude,
                name: p.name,
              }))}
            />
          </MapErrorBoundary>
        )}

        {/* Start voting */}
        {isCreator && canStartVoting && (
          <Button
            label={isStartingVoting ? '' : 'Find places & vote'}
            loading={isStartingVoting}
            onPress={() => startVoting(pingId)}
            accessibilityLabel="Find places and start voting"
          />
        )}

        {/* Places + voting */}
        {(ping.status === 'voting' || isConfirmed) && places.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.sectionTitle}>
                {isConfirmed ? 'Confirmed venue' : 'Vote for a place'}
              </Text>
              {!isConfirmed && ping.voting_deadline && (
                <Text style={styles.countdown}>{formatCountdown(ping.voting_deadline)}</Text>
              )}
            </View>
            {places.map((place) => (
              <PlaceCard
                key={place.id}
                place={place}
                votes={voteCounts[place.id] ?? 0}
                totalIn={inCount}
                myVotePlaceId={myVote}
                barycenter={barycenter}
                isConfirmed={isConfirmed && ping.confirmed_place_id === place.id}
                // Votes are for people who are coming (RLS enforces it too).
                canVote={myRsvp?.status === 'in'}
                onVote={async () => {
                  if (ping.status !== 'voting') return;
                  await castVote({ ping_id: pingId, place_id: place.id });
                }}
                isCasting={isCasting}
                onSave={async () => {
                  await savePlace({
                    name: place.name,
                    address: place.address,
                    latitude: place.latitude,
                    longitude: place.longitude,
                    category: place.category,
                    osm_id: place.external_id,
                  });
                }}
              />
            ))}

            {ping.status === 'voting' && isCreator && (
              <TouchableOpacity
                style={styles.suggestBtn}
                onPress={() => router.push(`/suggest-place/${pingId}`)}
                accessibilityRole="button"
                accessibilityLabel="Suggest a place"
              >
                <Text style={styles.suggestBtnText}>+ Suggest a place</Text>
              </TouchableOpacity>
            )}

            {ping.status === 'voting' && myRsvp?.status === 'in' && ping.places_batch < 3 && (
              <TouchableOpacity
                style={[styles.suggestBtn, isRequestingMorePlaces && { opacity: 0.5 }]}
                onPress={() => requestMorePlaces(pingId)}
                disabled={isRequestingMorePlaces}
                accessibilityRole="button"
                accessibilityLabel="Find more places"
              >
                {isRequestingMorePlaces ? (
                  <ActivityIndicator color={colors.textSecondary} />
                ) : (
                  <Text style={styles.suggestBtnText}>Find more places</Text>
                )}
              </TouchableOpacity>
            )}

            {isConfirmed && myRsvp?.status === 'in' && !outcomeLoading && (
              myOutcome ? (
                <Text style={styles.outcomeThanks}>Thanks for rating this meetup</Text>
              ) : (
                <View style={styles.outcomeCard}>
                  <Text style={styles.outcomeTitle}>How did choosing the place go?</Text>
                  <View style={styles.outcomeRow}>
                    {(['up', 'down'] as const).map((value) => (
                      <TouchableOpacity
                        key={value}
                        style={styles.outcomeBtn}
                        onPress={() => router.push(`/feedback?pingId=${pingId}&rating=${value}`)}
                        accessibilityRole="button"
                        accessibilityLabel={value === 'up' ? 'It went well' : 'It went badly'}
                      >
                        <Icon
                          sf={value === 'up' ? 'hand.thumbsup.fill' : 'hand.thumbsdown.fill'}
                          md={value === 'up' ? 'thumb_up' : 'thumb_down'}
                          size={24}
                          color={value === 'up' ? colors.success : colors.error}
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )
            )}

            {isConfirmed && (
              <Button
                label="Done — back to home"
                onPress={() => router.replace('/(app)/(feed)')}
                accessibilityLabel="Done, back to home"
              />
            )}
          </View>
        )}

        {ping.status === 'voting' && places.length === 0 && (
          !hasLocationData ? (
            // Nobody shared a location — edge function will skip, no point waiting
            <View style={styles.loadingPlaces}>
              <Text style={styles.loadingPlacesText}>
                No one has shared their location yet, so we can't suggest nearby places automatically.
              </Text>
              {isCreator && (
                <TouchableOpacity
                  style={[styles.suggestBtn, { marginTop: 8 }]}
                  onPress={() => router.push(`/suggest-place/${pingId}`)}
                  accessibilityRole="button"
                  accessibilityLabel="Suggest a place"
                >
                  <Text style={styles.suggestBtnText}>+ Suggest a place</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : placesTimedOut ? (
            // Edge function ran but found nothing
            <View style={styles.loadingPlaces}>
              <Text style={styles.loadingPlacesText}>
                No venues found nearby. Try suggesting one manually.
              </Text>
              {isCreator && (
                <TouchableOpacity
                  style={[styles.suggestBtn, { marginTop: 8 }]}
                  onPress={() => router.push(`/suggest-place/${pingId}`)}
                  accessibilityRole="button"
                  accessibilityLabel="Suggest a place"
                >
                  <Text style={styles.suggestBtnText}>+ Suggest a place</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.loadingPlaces}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.loadingPlacesText}>Finding places near your meeting point…</Text>
            </View>
          )
        )}

        {/* Cancel ping — creator only, while still active */}
        {isCreator && isActive && (
          <TouchableOpacity
            style={[styles.dangerBtn, isCancelling && { opacity: 0.5 }]}
            onPress={handleCancelPing}
            disabled={isCancelling}
            accessibilityRole="button"
            accessibilityLabel="Cancel this ping"
          >
            {isCancelling
              ? <ActivityIndicator color={colors.error} />
              : <Text style={styles.dangerBtnText}>Cancel ping</Text>}
          </TouchableOpacity>
        )}

        {/* Leave ping — non-creator 'in' members, while still active */}
        {!isCreator && myRsvp?.status === 'in' && isActive && (
          <TouchableOpacity
            style={styles.dangerBtn}
            onPress={handleLeavePing}
            accessibilityRole="button"
            accessibilityLabel="Leave this ping"
          >
            <Text style={styles.dangerBtnText}>Leave ping</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
}

const ANSWER: Record<AnswerStatus, { label: string; color: keyof Palette } & Pick<ComponentProps<typeof Icon>, 'sf' | 'md'>> = {
  in: { label: 'In', sf: 'checkmark.circle.fill', md: 'check_circle', color: 'success' },
  maybe: { label: 'Maybe', sf: 'questionmark.circle.fill', md: 'help', color: 'warning' },
  waiting: { label: 'No answer yet', sf: 'clock', md: 'schedule', color: 'textTertiary' },
  out: { label: "Can't make it", sf: 'xmark.circle.fill', md: 'cancel', color: 'textTertiary' },
};

function WhoIsComing({ answers }: { answers: ReturnType<typeof memberAnswers> }) {
  const styles = useStyles();
  const colors = useColors();
  if (!answers.length) return null;
  return (
    <Card style={styles.section}>
      <Text style={styles.sectionTitle}>Who's coming</Text>
      {answers.map((a) => (
        <View
          key={a.userId}
          style={styles.answerRow}
          accessible
          accessibilityLabel={`${a.name}: ${ANSWER[a.status].label}${a.travelMode ? `, ${TRAVEL_MODE_OPTIONS.find((o) => o.value === a.travelMode)?.label.toLowerCase()}` : ''}`}
        >
          <View style={styles.answerNameRow}>
            <Text style={[styles.answerName, a.status === 'out' && styles.answerOut]} numberOfLines={1}>
              {a.name}{a.isPinger ? ' · pinger' : ''}
            </Text>
            {a.travelMode && <TravelModeIcon mode={a.travelMode} color={colors.textTertiary} />}
          </View>
          <View style={styles.answerStatusRow}>
            <Icon sf={ANSWER[a.status].sf} md={ANSWER[a.status].md} size={15} color={colors[ANSWER[a.status].color]} />
            <Text style={[styles.answerStatus, a.status === 'out' && styles.answerOut]}>{ANSWER[a.status].label}</Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

function PlaceCard({
  place, votes, totalIn, myVotePlaceId, barycenter, isConfirmed, canVote, onVote, isCasting, onSave,
}: {
  place: Place;
  votes: number;
  totalIn: number;
  myVotePlaceId: string | null | undefined;
  barycenter: { latitude: number; longitude: number } | null;
  isConfirmed: boolean;
  canVote: boolean;
  onVote: () => void;
  isCasting: boolean;
  onSave: () => Promise<void>;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const isMyVote = myVotePlaceId === place.id;
  const distanceM = barycenter
    ? Math.round(haversineMeters(barycenter, { latitude: place.latitude, longitude: place.longitude }))
    : null;

  async function handleSave() {
    if (saved || saving) return;
    setSaving(true);
    try {
      await onSave();
      setSaved(true);
    } catch {
      // already saved or network error — silently ignore
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card style={[styles.placeCard, isConfirmed && styles.placeCardConfirmed]}>
      <View style={styles.placeTop}>
        <View style={styles.placeInfo}>
          <Text style={styles.placeName}>{place.name}</Text>
          {place.address && (
            <Text style={styles.placeAddress} numberOfLines={1}>{place.address}</Text>
          )}
          <View style={styles.placeMeta}>
            {place.travel_minutes_max != null ? (
              <View style={styles.placeMetaItem} accessible accessibilityLabel={`Longest trip ${place.travel_minutes_max} minutes, average ${place.travel_minutes_avg} minutes`}>
                <Icon sf="clock" md="schedule" size={12} color={colors.textSecondary} />
                <Text style={[styles.placeMetaText, styles.placeTravel]}>
                  Up to {place.travel_minutes_max} min · avg {place.travel_minutes_avg} min
                </Text>
              </View>
            ) : distanceM != null && (
              <Text style={styles.placeMetaText}>
                {distanceM < 1000 ? `${distanceM} m` : `${(distanceM / 1000).toFixed(1)} km`} away
              </Text>
            )}
            {place.rating != null && (
              <View style={styles.placeMetaItem}>
                <Icon sf="star.fill" md="star" size={12} color={colors.warning} />
                <Text style={styles.placeMetaText}>{place.rating.toFixed(1)}</Text>
              </View>
            )}
            {place.source === 'manual' && (
              <View style={styles.placeMetaItem}>
                <Icon sf="hand.raised.fill" md="front_hand" size={12} color={colors.textTertiary} />
                <Text style={styles.placeMetaText}>suggested</Text>
              </View>
            )}
          </View>
        </View>

        {!isConfirmed && canVote && (
          <TouchableOpacity
            style={[styles.voteBtn, isMyVote && styles.voteBtnActive]}
            onPress={onVote}
            disabled={isCasting}
            accessibilityRole="button"
            accessibilityLabel={isMyVote ? `Voted for ${place.name}` : `Vote for ${place.name}`}
          >
            {isMyVote && <Icon sf="checkmark" md="check" size={13} color={colors.onAccent} />}
            <Text style={[styles.voteBtnText, isMyVote && styles.voteBtnTextActive]}>
              {isMyVote ? 'Voted' : 'Vote'}
            </Text>
          </TouchableOpacity>
        )}

        {isConfirmed && (
          <View style={styles.confirmedBadge}>
            <Icon sf="checkmark" md="check" size={13} color={colors.success} />
            <Text style={styles.confirmedText}>Yes!</Text>
          </View>
        )}
      </View>

      <View style={styles.voteBar}>
        <View
          style={[
            styles.voteBarFill,
            { width: totalIn > 0 ? `${(votes / totalIn) * 100}%` : '0%' as any },
          ]}
        />
      </View>
      <View style={styles.voteFooter}>
        <Text style={styles.voteCount}>{votes}/{totalIn} votes</Text>
        <TouchableOpacity
          hitSlop={12}
          onPress={handleSave}
          disabled={saved || saving}
          accessibilityRole="button"
          accessibilityLabel={saved ? 'Place saved' : 'Save place'}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Icon
              sf={saved ? 'heart.fill' : 'heart'}
              md={saved ? 'favorite' : 'favorite_border'}
              size={20}
              color={saved ? colors.error : colors.textTertiary}
            />
          )}
        </TouchableOpacity>
      </View>

      {isConfirmed && (
        <TouchableOpacity
          style={styles.directionsBtn}
          onPress={() => openDirections(place.latitude, place.longitude, place.name)}
          accessibilityRole="button"
          accessibilityLabel={`Get directions to ${place.name}`}
        >
          <Icon sf="arrow.triangle.turn.up.right.diamond.fill" md="directions" size={16} color={colors.accent} />
          <Text style={styles.directionsBtnText}>Get directions</Text>
        </TouchableOpacity>
      )}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  safeArea: { flex: 1 },
  navBar: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 8,
  },
  backBtn: { paddingVertical: 4, alignSelf: 'flex-start' },
  backText: { fontSize: 17, color: colors.accent, fontWeight: '500' },
  scroll: { padding: 16, gap: 12, paddingBottom: 24 },
  section: { padding: 16, gap: 10 },
  sectionTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  countdown: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  message: { fontSize: 20, fontWeight: '700', color: colors.text, lineHeight: 26 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rsvpCount: { fontSize: 14, color: colors.textSecondary, fontWeight: '500' },
  myRsvpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  myRsvpLabel: { fontSize: 14, color: colors.textSecondary },
  myRsvpValue: { fontWeight: '700', color: colors.text, textTransform: 'capitalize' },
  changeLink: { fontSize: 14, color: colors.accent, fontWeight: '500' },
  loadingPlaces: { alignItems: 'center', gap: 10, paddingVertical: 20 },
  loadingPlacesText: { fontSize: 14, color: colors.textSecondary },
  suggestBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 12,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  answerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  answerNameRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  answerName: { flexShrink: 1, fontSize: 15, color: colors.text },
  answerStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  answerStatus: { fontSize: 14, color: colors.textSecondary },
  answerOut: { color: colors.textTertiary },
  outBanner: {
    gap: 8,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  outTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  outHint: { fontSize: 14, color: colors.textSecondary },
  outcomeCard: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  outcomeTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  outcomeRow: { flexDirection: 'row', gap: 16 },
  outcomeBtn: {
    width: 64,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  outcomeThanks: { fontSize: 14, color: colors.textSecondary, textAlign: 'center' },
  suggestBtnText: { fontSize: 15, fontWeight: '500', color: colors.textSecondary },
  placeCard: { padding: 14, gap: 8 },
  placeCardConfirmed: { borderColor: colors.success },
  placeTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  placeInfo: { flex: 1, gap: 3 },
  placeName: { fontSize: 16, fontWeight: '600', color: colors.text },
  placeAddress: { fontSize: 13, color: colors.textSecondary },
  placeMeta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2, marginTop: 4 },
  placeMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  placeMetaText: { fontSize: 12, color: colors.textTertiary },
  placeTravel: { color: colors.textSecondary, fontWeight: '600' },
  voteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: colors.accent,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 44,
    justifyContent: 'center',
  },
  voteBtnActive: { backgroundColor: colors.accent },
  voteBtnText: { fontSize: 14, fontWeight: '600', color: colors.accent },
  voteBtnTextActive: { color: colors.onAccent },
  confirmedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.success + '28',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  confirmedText: { fontSize: 13, fontWeight: '600', color: colors.success },
  voteBar: {
    height: 3,
    backgroundColor: colors.surfaceHigh,
    borderRadius: 2,
    overflow: 'hidden',
  },
  voteBarFill: { height: '100%', backgroundColor: colors.accent, borderRadius: 2 },
  voteFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  voteCount: { fontSize: 12, color: colors.textTertiary },
  directionsBtn: {
    marginTop: 8,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
    borderRadius: 8,
    paddingVertical: 10,
    minHeight: 44,
    alignItems: 'center',
  },
  directionsBtnText: { fontSize: 14, fontWeight: '600', color: colors.accent },
  dangerBtn: {
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: 10,
    paddingVertical: 12,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dangerBtnText: { fontSize: 15, fontWeight: '500', color: colors.error },
}));
