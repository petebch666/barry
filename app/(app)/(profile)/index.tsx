import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Modal,
  Image,
  ScrollView,
} from 'react-native';
import { LoadError } from '@/components/LoadError';
import { showAlert, confirmAction } from '@/lib/alert';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useProfile, useUpdateProfile, useSavedPlaces } from '@/hooks/useProfile';
import { useGroups, useJoinGroup } from '@/hooks/useGroups';
import { deregisterPushToken } from '@/hooks/usePushToken';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { radii, makeStyles, useColors } from '@/lib/theme';
import { Icon } from '@/components/Icon';
import type { Group } from '@/schemas';

export default function ProfileScreen() {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const { data: groups = [], isLoading: groupsLoading, isError: groupsError, refetch: refetchGroups } = useGroups();
  const { data: savedPlaces = [], isLoading: placesLoading } = useSavedPlaces();
  const { mutateAsync: joinGroup, isPending: isJoining } = useJoinGroup();
  const { mutateAsync: updateProfile, isPending: isSavingName } = useUpdateProfile();

  const [showJoinModal, setShowJoinModal] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');

  const initials = profile?.display_name
    ? profile.display_name.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase()
    : '?';

  function startEditName() {
    setNameInput(profile?.display_name ?? '');
    setEditingName(true);
  }

  async function submitName() {
    const trimmed = nameInput.trim();
    if (!trimmed || trimmed === profile?.display_name) {
      setEditingName(false);
      return;
    }
    try {
      await updateProfile({ display_name: trimmed });
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Could not update name.');
    } finally {
      setEditingName(false);
    }
  }

  async function performSignOut() {
    try { await deregisterPushToken(); } catch {}
    await supabase.removeAllChannels();
    await supabase.auth.signOut();
  }

  async function signOut() {
    const ok = await confirmAction({
      title: 'Sign out',
      message: 'Are you sure?',
      confirmText: 'Sign out',
      destructive: true,
    });
    if (ok) await performSignOut();
  }

  async function handleJoin() {
    const code = inviteCode.trim().toUpperCase();
    if (code.length !== 8) {
      showAlert('Invalid code', 'Invite codes are 8 characters long.');
      return;
    }
    try {
      const group = await joinGroup(code);
      setShowJoinModal(false);
      setInviteCode('');
      router.push(`/(app)/(profile)/group/${group.id}` as never);
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Invalid invite code.');
    }
  }

  return (
    <View style={styles.root}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* ── Profile header ── */}
        <Card style={styles.profileCard}>
          <View style={styles.avatarRow}>
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            )}
            <View style={styles.nameBlock}>
              {profileLoading ? (
                <ActivityIndicator color={colors.accent} />
              ) : editingName ? (
                <TextInput
                  style={styles.nameInput}
                  value={nameInput}
                  onChangeText={setNameInput}
                  onBlur={submitName}
                  onSubmitEditing={submitName}
                  autoFocus
                  maxLength={60}
                  returnKeyType="done"
                  accessibilityLabel="Display name"
                />
              ) : (
                <TouchableOpacity
                  onPress={startEditName}
                  accessibilityRole="button"
                  accessibilityLabel="Edit display name"
                >
                  <Text style={styles.displayName}>{profile?.display_name ?? '—'}</Text>
                  <Text style={styles.editHint}>
                    {isSavingName ? 'Saving…' : 'Tap to edit'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </Card>

        {/* ── Groups section ── */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Groups</Text>
          <View style={styles.sectionActions}>
            <TouchableOpacity
              hitSlop={8}
              onPress={() => setShowJoinModal(true)}
              style={styles.sectionBtn}
              accessibilityRole="button"
              accessibilityLabel="Join a group"
            >
              <Text style={styles.sectionBtnText}>Join</Text>
            </TouchableOpacity>
            <TouchableOpacity
              hitSlop={8}
              onPress={() => router.push('/create-group')}
              style={[styles.sectionBtn, styles.sectionBtnPrimary]}
              accessibilityRole="button"
              accessibilityLabel="Create a group"
            >
              <Text style={[styles.sectionBtnText, styles.sectionBtnTextPrimary]}>+ New</Text>
            </TouchableOpacity>
          </View>
        </View>

        {groupsLoading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} />
        ) : groupsError && groups.length === 0 ? (
          <LoadError what="your groups" onRetry={refetchGroups} />
        ) : groups.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={styles.emptyText}>No groups yet</Text>
            <Text style={styles.emptyHint}>
              Create one or ask a friend for an invite link.
            </Text>
          </Card>
        ) : (
          <View style={styles.groupsList}>
            {groups.map((group) => (
              <GroupRow key={group.id} group={group} />
            ))}
          </View>
        )}

        {/* ── Saved Places section ── */}
        <View style={[styles.sectionHeader, { marginTop: 8 }]}>
          <Text style={styles.sectionTitle}>Saved Places</Text>
        </View>

        {placesLoading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} />
        ) : (
          <TouchableOpacity
            onPress={() => router.push('/(app)/(places)' as never)}
            accessibilityRole="button"
            accessibilityLabel="See all places"
            activeOpacity={0.75}
          >
            <Card style={styles.placesSummaryCard}>
              <Text style={styles.placesSummaryText}>
                {savedPlaces.length === 0
                  ? 'No places saved yet'
                  : `You have saved ${savedPlaces.length} place${savedPlaces.length === 1 ? '' : 's'}`}
              </Text>
              <Icon sf="chevron.right" md="chevron_right" size={14} color={colors.textTertiary} />
            </Card>
          </TouchableOpacity>
        )}

        {/* ── Settings / Sign out ── */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => router.push('/(app)/(profile)/settings')}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <Text style={styles.menuRowText}>Settings</Text>
            <Icon sf="chevron.right" md="chevron_right" size={14} color={colors.textTertiary} />
          </TouchableOpacity>

          <Button
            label="Sign out"
            variant="danger"
            onPress={signOut}
            style={styles.signOutBtn}
          />
        </View>
      </ScrollView>

      {/* Join with code modal */}
      <Modal
        visible={showJoinModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowJoinModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Join with invite code</Text>
              <TextInput
                style={styles.codeInput}
                placeholder="Enter 8-character code"
                placeholderTextColor={colors.textTertiary}
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="characters"
                maxLength={8}
                autoFocus
              />
              <Button
                label="Join group"
                loading={isJoining}
                onPress={handleJoin}
                style={{ marginTop: 4 }}
              />
              <TouchableOpacity
                hitSlop={12}
                onPress={() => { setShowJoinModal(false); setInviteCode(''); }}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function GroupRow({ group }: { group: Group }) {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const initial = group.name[0]?.toUpperCase() ?? '?';
  return (
    <TouchableOpacity
      onPress={() => router.push(`/(app)/(profile)/group/${group.id}` as never)}
      accessibilityRole="button"
      accessibilityLabel={`Open group: ${group.name}`}
      activeOpacity={0.75}
    >
      <Card style={styles.groupRow}>
        <View style={styles.groupAvatar}>
          <Text style={styles.groupAvatarText}>{initial}</Text>
        </View>
        <View style={styles.groupInfo}>
          <Text style={styles.groupName}>{group.name}</Text>
          {group.description ? (
            <Text style={styles.groupDesc} numberOfLines={1}>{group.description}</Text>
          ) : null}
        </View>
        <Icon sf="chevron.right" md="chevron_right" size={14} color={colors.textTertiary} />
      </Card>
    </TouchableOpacity>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 12,
  },

  profileCard: { padding: 20 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  avatarPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { color: colors.onAccent, fontSize: 20, fontWeight: '700' },
  nameBlock: { flex: 1 },
  displayName: { fontSize: 20, fontWeight: '700', color: colors.text },
  editHint: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
  nameInput: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    borderBottomWidth: 1,
    borderBottomColor: colors.accent,
    paddingVertical: 2,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  sectionActions: { flexDirection: 'row', gap: 8 },
  sectionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionBtnPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  sectionBtnText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  sectionBtnTextPrimary: { color: colors.onAccent },

  groupsList: { gap: 8 },
  groupRow: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  groupAvatar: {
    width: 38,
    minHeight: 38,
    borderRadius: 19,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupAvatarText: { fontSize: 16, fontWeight: '700', color: colors.accent },
  groupInfo: { flex: 1 },
  groupName: { fontSize: 16, fontWeight: '600', color: colors.text },
  groupDesc: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },

  placesSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  placesSummaryText: { fontSize: 15, fontWeight: '600', color: colors.text },

  emptyCard: { padding: 24, alignItems: 'center', gap: 6 },
  emptyText: { fontSize: 16, fontWeight: '600', color: colors.textSecondary },
  emptyHint: { fontSize: 14, color: colors.textTertiary, textAlign: 'center' },

  footer: { gap: 12, marginTop: 4 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
  },
  menuRowText: { fontSize: 16, fontWeight: '500', color: colors.text },
  signOutBtn: { width: '100%' },

  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: colors.scrim,
  },
  modalBox: {
    width: '100%',
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: colors.card,
    padding: 24,
    gap: 14,
  },
  modalContent: { position: 'relative', gap: 14 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  codeInput: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
    paddingHorizontal: 16,
    fontSize: 20,
    color: colors.text,
    letterSpacing: 4,
    textAlign: 'center',
    fontWeight: '700',
  },
  cancelText: {
    textAlign: 'center',
    fontSize: 15,
    color: colors.textSecondary,
    fontWeight: '500',
  },
}));
