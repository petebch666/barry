import { useState } from 'react';
import {
  View, Text, TouchableOpacity, ActivityIndicator, ScrollView, RefreshControl,
} from 'react-native';
import { LoadError } from '@/components/LoadError';
import { Stack, useRouter } from 'expo-router';
import { HeaderButton } from '@/components/HeaderButton';
import { useFavoritePlaces, useRatePlace, type FavoritePlace } from '@/hooks/useFavoritePlaces';
import { useProfile } from '@/hooks/useProfile';
import { Card } from '@/components/Card';
import { RatingPill } from '@/components/RatingPill';
import { openDirections } from '@/utils/openDirections';
import { radii, makeStyles, useColors } from '@/lib/theme';
import type { PlaceRatingValue } from '@/schemas';

const RATING_VALUES: PlaceRatingValue[] = ['loved_it', 'it_was_fine', 'not_for_me', 'want_to_try'];
const BEEN_THERE_VALUES: PlaceRatingValue[] = ['loved_it', 'it_was_fine', 'not_for_me'];

type Tab = 'want_to_try' | 'been_there';

function myRelationship(place: FavoritePlace, userId: string | undefined): Tab {
  const mine = place.place_ratings.find((r) => r.user_id === userId)?.rating;
  return mine && BEEN_THERE_VALUES.includes(mine) ? 'been_there' : 'want_to_try';
}

export default function PlacesScreen() {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const { data: profile } = useProfile();
  const { data: places = [], isLoading, isError, refetch, isRefetching } = useFavoritePlaces();
  const { mutateAsync: ratePlace } = useRatePlace();
  const [tab, setTab] = useState<Tab>('want_to_try');

  const filteredPlaces = places.filter((p) => myRelationship(p, profile?.id) === tab);

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <HeaderButton label="Add" prominent onPress={() => router.push('/add-saved-place')} accessibilityLabel="Add a place" />
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        <View style={styles.modeRow}>
          <TouchableOpacity
            style={[styles.modeChip, tab === 'want_to_try' && styles.modeChipActive]}
            onPress={() => setTab('want_to_try')}
            accessibilityRole="button"
            accessibilityLabel="Want to try"
          >
            <Text style={[styles.modeChipText, tab === 'want_to_try' && styles.modeChipTextActive]}>
              Want to try
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.modeChip, tab === 'been_there' && styles.modeChipActive]}
            onPress={() => setTab('been_there')}
            accessibilityRole="button"
            accessibilityLabel="Been there"
          >
            <Text style={[styles.modeChipText, tab === 'been_there' && styles.modeChipTextActive]}>
              Been there
            </Text>
          </TouchableOpacity>
        </View>

          {isLoading ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
          ) : isError && places.length === 0 ? (
            <LoadError what="places" onRetry={refetch} />
          ) : filteredPlaces.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                {tab === 'want_to_try' ? 'No places to try yet' : 'No places marked as been-there yet'}
              </Text>
              <Text style={styles.emptyHint}>
                {tab === 'want_to_try'
                  ? 'Add a place you love, or wait for your group to add theirs.'
                  : 'Rate a place you\'ve visited to see it here.'}
              </Text>
            </Card>
          ) : (
            filteredPlaces.map((place) => (
              <PlaceCard
                key={place.id}
                place={place}
                currentUserId={profile?.id}
                onPress={() => router.push(`/(app)/(places)/${place.id}` as never)}
                onRate={(rating) => ratePlace({ place_id: place.id, rating })}
              />
            ))
          )}
      </ScrollView>
    </View>
  );
}

function PlaceCard({
  place, currentUserId, onPress, onRate,
}: {
  place: FavoritePlace;
  currentUserId: string | undefined;
  onPress: () => void;
  onRate: (rating: PlaceRatingValue) => void;
}) {
  const styles = useStyles();
  const counts = place.place_ratings.reduce<Record<PlaceRatingValue, number>>((acc, r) => {
    acc[r.rating] = (acc[r.rating] ?? 0) + 1;
    return acc;
  }, { loved_it: 0, it_was_fine: 0, not_for_me: 0, want_to_try: 0 });

  const myRating = place.place_ratings.find((r) => r.user_id === currentUserId)?.rating;
  const isOwner = place.user_id === currentUserId;

  return (
    // Not one big button: the directions link and rating pills are buttons
    // themselves, and a button inside a button is invalid on web.
    <Card style={styles.card}>
      <TouchableOpacity
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={place.name}
        accessibilityHint="Opens the place"
        activeOpacity={0.75}
        style={styles.cardOpen}
      >
        <View style={styles.cardTop}>
          <Text style={styles.placeName} numberOfLines={1}>{place.name}</Text>
          {place.category && (
            <View style={styles.categoryChip}>
              <Text style={styles.categoryChipText}>{place.category}</Text>
            </View>
          )}
        </View>
        <Text style={styles.attribution}>
          {isOwner ? 'Added by you' : `Added by ${place.profiles?.display_name ?? 'a group member'}`}
        </Text>
      </TouchableOpacity>
      {place.address && (
        <TouchableOpacity
          hitSlop={{ top: 12, bottom: 12 }}
          onPress={() => openDirections(place.latitude, place.longitude, place.name)}
          accessibilityRole="button"
          accessibilityLabel={`Get directions to ${place.name}`}
        >
          <Text style={[styles.placeAddress, styles.addressLink]} numberOfLines={1}>{place.address}</Text>
        </TouchableOpacity>
      )}

      <View style={styles.pillRow}>
        {RATING_VALUES.filter((r) => counts[r] > 0).map((r) => (
          <RatingPill key={r} rating={r} count={counts[r]} />
        ))}
      </View>

      <View style={styles.pillRow}>
        {RATING_VALUES.map((r) => (
          <RatingPill
            key={r}
            rating={r}
            selected={myRating === r}
            onPress={() => onRate(r)}
          />
        ))}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  addBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  addBtnText: { fontSize: 14, fontWeight: '600', color: colors.onAccent },

  modeRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  modeChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 10,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeChipActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  modeChipText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  modeChipTextActive: { color: colors.accent },

  scroll: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },

  card: { padding: 14, gap: 6 },
  cardOpen: { gap: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  placeName: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  categoryChip: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipText: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },
  placeAddress: { fontSize: 13, color: colors.textSecondary },
  addressLink: { color: colors.accent },
  attribution: { fontSize: 12, color: colors.textTertiary },

  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },

  emptyCard: { padding: 24, alignItems: 'center', gap: 6, marginTop: 16 },
  emptyText: { fontSize: 16, fontWeight: '600', color: colors.textSecondary },
  emptyHint: { fontSize: 14, color: colors.textTertiary, textAlign: 'center' },
}));
