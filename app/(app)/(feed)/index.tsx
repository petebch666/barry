import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Pressable,
  RefreshControl,
} from 'react-native';
import { LoadError } from '@/components/LoadError';
import { useRouter } from 'expo-router';
import { useFeedPings, useFeedPingsRealtime } from '@/hooks/usePings';
import { useGroups } from '@/hooks/useGroups';
import { useProfile } from '@/hooks/useProfile';
import { Card } from '@/components/Card';
import { GlassSurface } from '@/components/GlassSurface';
import { Badge } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { makeStyles, useColors } from '@/lib/theme';
import { openDirections } from '@/utils/openDirections';
import type { Ping, Place } from '@/schemas';

type FeedPing = Ping & {
  groups?: { name: string };
  rsvps?: { id: string; user_id: string; status: 'in' | 'out' | 'maybe' }[];
  places?: Pick<Place, 'id' | 'name' | 'address' | 'latitude' | 'longitude'> | null;
};

export default function FeedScreen() {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const { data: pings, isLoading, isError, refetch, isRefetching } = useFeedPings();
  const { data: groups, isLoading: groupsLoading, isError: groupsError, refetch: refetchGroups } = useGroups();
  useFeedPingsRealtime();
  const { data: profile } = useProfile();

  const hasGroups = (groups?.length ?? 0) > 0;
  // A failed groups load must not look like "no groups yet".
  const loadFailed = (isError && !pings) || (groupsError && !groups);
  const initialized = !isLoading && !groupsLoading && !loadFailed;
  const dim = !hasGroups && initialized;

  return (
    <View style={styles.root}>
      <FlatList
        // One scroll view first, so the large title and the glass header work.
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={
          <View style={styles.orbSection}>
            {/* The one floating control on the feed, so it gets real glass. */}
            <GlassSurface
              tintColor={dim ? undefined : colors.accent}
              interactive
              style={styles.orb}
              fallbackStyle={dim ? styles.orbFallbackDim : styles.orbFallback}
            >
              <Pressable
                style={styles.orbPress}
                onPress={hasGroups ? () => router.push('/create-ping') : () => router.push('/create-group')}
                disabled={!initialized}
                accessibilityRole="button"
                accessibilityLabel={hasGroups ? 'Send a ping' : 'Create your first group'}
              >
                <Icon
                  sf={hasGroups ? 'dot.radiowaves.left.and.right' : 'person.2.fill'}
                  md={hasGroups ? 'campaign' : 'group_add'}
                  size={28}
                  color={dim ? colors.text : colors.onAccent}
                />
                <Text style={[styles.orbLabel, { color: dim ? colors.text : colors.onAccent }]} maxFontSizeMultiplier={1.2}>
                  {hasGroups ? 'Ping' : 'Create group'}
                </Text>
              </Pressable>
            </GlassSurface>
          </View>
        }
        data={pings ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        renderItem={({ item }) => (
          <PingCard
            ping={item}
            isOut={item.rsvps?.some((r) => r.user_id === profile?.id && r.status === 'out') ?? false}
          />
        )}
        ListEmptyComponent={
          loadFailed ? (
            <LoadError what="your pings" onRetry={() => { refetch(); refetchGroups(); }} />
          ) : initialized ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>No pings yet</Text>
              <Text style={styles.emptyHint}>
                {hasGroups
                  ? 'Tap the button above to send the first ping.'
                  : 'Create a group and send your first ping.'}
              </Text>
            </View>
          ) : null
        }
      />
    </View>
  );
}

// ─── Ping card ────────────────────────────────────────────────────────────────

function PingCard({ ping, isOut }: { ping: FeedPing; isOut: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const confirmedPlace = ping.status === 'confirmed' ? ping.places : null;

  return (
    <Card style={[styles.card, confirmedPlace && styles.cardConfirmed, isOut && styles.cardOut]}>
      <TouchableOpacity
        onPress={() => router.push(`/(app)/(feed)/ping/${ping.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`Ping: ${ping.message}`}
        activeOpacity={0.75}
      >
        <View style={styles.cardTop}>
          <Text style={styles.groupName} numberOfLines={1}>
            {ping.groups?.name ?? 'Group'}
          </Text>
          <Badge status={ping.status} />
        </View>
        <Text style={styles.message} numberOfLines={2}>{ping.message}</Text>
        {isOut && <Text style={styles.outLabel}>You're out · tap to rejoin</Text>}

        {confirmedPlace ? (
          <>
            <Text style={styles.confirmedPlaceName} numberOfLines={1}>{confirmedPlace.name}</Text>
            {confirmedPlace.address && (
              <Text style={styles.confirmedPlaceAddress} numberOfLines={1}>{confirmedPlace.address}</Text>
            )}
            {ping.proposed_time && (
              <Text style={styles.time}>
                {new Date(ping.proposed_time).toLocaleString(undefined, {
                  weekday: 'short', hour: '2-digit', minute: '2-digit',
                })}
              </Text>
            )}
          </>
        ) : (
          ping.proposed_time && (
            <Text style={styles.time}>
              {new Date(ping.proposed_time).toLocaleString(undefined, {
                weekday: 'short', hour: '2-digit', minute: '2-digit',
              })}
            </Text>
          )
        )}
      </TouchableOpacity>

      {confirmedPlace && (
        <TouchableOpacity
          style={styles.directionsBtn}
          onPress={() => openDirections(confirmedPlace.latitude, confirmedPlace.longitude, confirmedPlace.name)}
          accessibilityRole="button"
          accessibilityLabel={`Get directions to ${confirmedPlace.name}`}
        >
          <Icon sf="arrow.triangle.turn.up.right.diamond.fill" md="directions" size={16} color={colors.success} />
          <Text style={styles.directionsBtnText}>Get directions</Text>
        </TouchableOpacity>
      )}
    </Card>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const ORB_SIZE = 96;

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  // ── Ping button, at the top of the list ──────────────────────────────────
  orbSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
  },
  orb: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
  },
  orbPress: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  orbFallback: {
    backgroundColor: colors.accent,
    boxShadow: '0px 4px 16px rgba(124,58,237,0.55)',
  },
  orbFallbackDim: { backgroundColor: colors.cardHigh },
  orbLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },

  // ── Bottom half: list ─────────────────────────────────────────────────────
  listContent: { padding: 12, gap: 10, flexGrow: 1 },

  // ── Ping cards ────────────────────────────────────────────────────────────
  card: { padding: 16, gap: 8 },
  cardConfirmed: { borderColor: colors.success, backgroundColor: colors.success + '14' },
  cardOut: { opacity: 0.55 },
  outLabel: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  groupName: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  message: { fontSize: 17, fontWeight: '600', color: colors.text, lineHeight: 22 },
  time: { fontSize: 13, color: colors.textTertiary },
  confirmedPlaceName: { fontSize: 15, fontWeight: '700', color: colors.success, marginTop: 2 },
  confirmedPlaceAddress: { fontSize: 13, color: colors.textSecondary },
  directionsBtn: {
    marginTop: 4,
    backgroundColor: colors.success + '28',
    borderRadius: 8,
    paddingVertical: 10,
    minHeight: 44,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    alignItems: 'center',
  },
  directionsBtnText: { fontSize: 14, fontWeight: '600', color: colors.success },

  // ── Empty state ───────────────────────────────────────────────────────────
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyText: { fontSize: 16, fontWeight: '600', color: colors.textTertiary, marginBottom: 6 },
  emptyHint: { fontSize: 14, color: colors.textTertiary, textAlign: 'center', lineHeight: 20 },
}));
