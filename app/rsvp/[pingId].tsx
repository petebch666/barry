import { useState, type ComponentProps } from 'react';
import {
  View, Text, TouchableOpacity, ActivityIndicator, ScrollView, Modal,
} from 'react-native';
import { showAlert } from '@/lib/alert';
import { Stack, useLocalSearchParams } from 'expo-router';
import { HeaderButton } from '@/components/HeaderButton';
import { useGoBack } from '@/lib/navigation';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useMyRsvp, useUpsertRsvp } from '@/hooks/useRsvps';
import { useProfile } from '@/hooks/useProfile';
import { TravelModePicker } from '@/components/TravelModePicker';
import { usePing } from '@/hooks/usePings';
import { radii, makeStyles, useColors, type Palette } from '@/lib/theme';
import { Icon } from '@/components/Icon';
import { useA11ySetting } from '@/lib/accessibility';
import type { RsvpStatus, TravelMode } from '@/schemas';
import PinMapPicker from '@/components/PinMapPicker';
import { GlassControl } from '@/components/GlassControl';
import { GlassSurface } from '@/components/GlassSurface';

type IconName = Pick<ComponentProps<typeof Icon>, 'sf' | 'md'>;

const STATUS_OPTIONS: ({ value: RsvpStatus; label: string; color: keyof Palette } & IconName)[] = [
  { value: 'in',    label: "I'm in!",       sf: 'checkmark.circle.fill', md: 'check_circle', color: 'success' },
  { value: 'maybe', label: 'Maybe',         sf: 'questionmark.circle.fill', md: 'help', color: 'warning' },
  { value: 'out',   label: "Can't make it", sf: 'xmark.circle.fill', md: 'cancel', color: 'error' },
];

type LocationMode = 'gps' | 'pin' | 'none';

const LOCATION_MODES: ({ value: LocationMode; label: string } & IconName)[] = [
  { value: 'gps',  label: 'Current location', sf: 'location.fill', md: 'near_me' },
  { value: 'pin',  label: 'Set on map',       sf: 'mappin', md: 'location_on' },
  { value: 'none', label: 'No location',      sf: 'location.slash', md: 'location_off' },
];

const DEFAULT_REGION = { latitude: 48.8566, longitude: 2.3522 };

export default function RsvpModal() {
  const styles = useStyles();
  const colors = useColors();
  const reduceMotion = useA11ySetting('reduceMotion');
  const { pingId } = useLocalSearchParams<{ pingId: string }>();
  const goBack = useGoBack({ pathname: '/(app)/(feed)/ping/[id]', params: { id: pingId } });
  const { data: ping } = usePing(pingId);
  const { mutateAsync: upsertRsvp, isPending } = useUpsertRsvp();
  const { data: myRsvp } = useMyRsvp(pingId);
  const { data: profile } = useProfile();

  const [selected, setSelected] = useState<RsvpStatus>('in');
  // null until the person picks: then this answer's mode, else their last one.
  const [pickedMode, setPickedMode] = useState<TravelMode | null>(null);
  const travelMode = pickedMode ?? myRsvp?.travel_mode ?? profile?.preferred_travel_mode ?? 'transit';
  const [locationMode, setLocationMode] = useState<LocationMode>('none');
  const [pinnedLocation, setPinnedLocation] = useState(DEFAULT_REGION);
  const [pendingLocation, setPendingLocation] = useState(DEFAULT_REGION);
  const [showMapModal, setShowMapModal] = useState(false);
  const [locating, setLocating] = useState(false);

  async function handleLocationTap(mode: LocationMode) {
    setLocationMode(mode);
    if (mode === 'none') return;

    if (mode === 'gps') {
      setShowMapModal(true);
      setLocating(true);
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          showAlert(
            'Location permission denied',
            'Barry needs location access. You can still RSVP without sharing your location.',
          );
          setShowMapModal(false);
          setLocationMode('none');
          return;
        }
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setPendingLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      } catch {
        // Browser/OS-level failures (e.g. web geolocation blocked on an
        // insecure origin) surface here rather than leaving the modal in an
        // inconsistent state.
        showAlert(
          "Couldn't get your location",
          "Try 'Set on map' instead.",
        );
        setShowMapModal(false);
        setLocationMode('none');
      } finally {
        setLocating(false);
      }
    } else {
      setPendingLocation(pinnedLocation);
      setShowMapModal(true);
    }
  }

  function confirmMapLocation() {
    setPinnedLocation(pendingLocation);
    setShowMapModal(false);
  }

  function cancelMapModal() {
    setShowMapModal(false);
    setLocationMode('none');
  }

  // System-triggered dismissal (e.g. Modal's onRequestClose, which
  // react-native-web can fire from browser events beyond an explicit user
  // tap — such as focus loss when the browser's geolocation permission UI
  // appears). Unlike the explicit Cancel button, this must not reset
  // locationMode: doing so can silently discard a location fetch that was
  // still in flight or had just succeeded. Ignored entirely while a fetch
  // is in progress, since that shouldn't be interruptible by an incidental
  // event.
  function dismissMapModal() {
    if (locating) return;
    setShowMapModal(false);
  }

  async function submit() {
    let location: { latitude: number; longitude: number } | null = null;
    if (selected === 'in' && (locationMode === 'gps' || locationMode === 'pin')) {
      location = pinnedLocation;
    }
    try {
      await upsertRsvp({
        ping_id: pingId,
        status: selected,
        location: location ?? undefined,
        travel_mode: selected === 'in' ? travelMode : undefined,
      });
      goBack();
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Could not save your RSVP.');
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderButton label="Cancel" onPress={goBack} />,
        }}
      />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {ping && (
          <View style={styles.pingPreview}>
            <Text style={styles.pingMessage} numberOfLines={2}>{ping.message}</Text>
          </View>
        )}

        {/* Status options — horizontal row */}
        <View style={styles.options}>
          {STATUS_OPTIONS.map((opt) => {
            const color = colors[opt.color];
            const isSelected = selected === opt.value;
            return (
            <TouchableOpacity
              key={opt.value}
              style={[
                styles.option,
                isSelected && { borderColor: color, backgroundColor: color + '22' },
              ]}
              onPress={() => setSelected(opt.value)}
              accessibilityRole="radio"
              accessibilityLabel={opt.label}
              accessibilityState={{ checked: selected === opt.value }}
            >
              <Icon sf={opt.sf} md={opt.md} size={22} color={isSelected ? color : colors.textSecondary} />
              <Text style={[styles.optionLabel, isSelected && { color }]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
            );
          })}
        </View>

        {selected === 'in' && (
          <View style={styles.locationSection}>
            <Text style={styles.locationSectionTitle}>How are you getting there?</Text>
            <TravelModePicker value={travelMode} onChange={setPickedMode} />
          </View>
        )}

        {/* Location mode — horizontal row, only when 'in' */}
        {selected === 'in' && (
          <View style={styles.locationSection}>
            <Text style={styles.locationSectionTitle}>Location</Text>
            <View style={styles.locationRow}>
              {LOCATION_MODES.map((mode) => (
                <TouchableOpacity
                  key={mode.value}
                  style={[
                    styles.locationOption,
                    locationMode === mode.value && styles.locationOptionActive,
                  ]}
                  onPress={() => handleLocationTap(mode.value)}
                  accessibilityRole="radio"
                  accessibilityLabel={mode.label}
                  accessibilityState={{ checked: locationMode === mode.value }}
                >
                  <Icon
                    sf={mode.sf}
                    md={mode.md}
                    size={18}
                    color={locationMode === mode.value ? colors.accent : colors.textSecondary}
                  />
                  <Text style={[styles.locationOptionLabel, locationMode === mode.value && styles.locationOptionLabelActive]}>
                    {mode.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.submitButton, isPending && styles.submitDisabled]}
          onPress={submit}
          disabled={isPending}
          accessibilityRole="button"
          accessibilityLabel="Confirm RSVP"
        >
          {isPending ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <Text style={styles.submitText}>Confirm</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Location map modal */}
      <Modal
        visible={showMapModal}
        // Reduce Motion: a cross-fade instead of sliding up (Apple HIG).
        animationType={reduceMotion ? 'fade' : 'slide'}
        // Not pageSheet: its swipe-to-close gesture fights pans on the map.
        presentationStyle="fullScreen"
        onRequestClose={dismissMapModal}
      >
        {/* A Modal is a separate native root: without its own provider the
            insets are 0 and the header slides under the status bar. */}
        <SafeAreaProvider>
          {/* Full bleed at the top so the controls float on glass over the map;
              the bottom inset keeps the map credit off the home indicator. */}
          <SafeAreaView style={styles.modalContainer} edges={['bottom']}>
            {locating ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" color={colors.accent} />
                <Text style={styles.modalLoadingText}>Finding your location…</Text>
              </View>
            ) : (
              <View style={{ flex: 1 }}>
                <PinMapPicker
                  initialLocation={pendingLocation}
                  onLocationChange={setPendingLocation}
                />
              </View>
            )}
            <MapModalControls
              title={locationMode === 'gps' ? 'Your location' : 'Set location'}
              onCancel={cancelMapModal}
              onConfirm={confirmMapLocation}
              confirmDisabled={locating}
            />
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </SafeAreaView>
  );
}

// Inside the Modal's own SafeAreaProvider, so the insets are the real ones.
function MapModalControls({ title, onCancel, onConfirm, confirmDisabled }: {
  title: string;
  onCancel: () => void;
  onConfirm: () => void;
  confirmDisabled: boolean;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.mapControls, { top: insets.top + 8 }]} pointerEvents="box-none">
      <GlassControl label="Cancel" onPress={onCancel} />
      <GlassSurface style={styles.mapTitle} fallbackStyle={styles.mapTitleFallback} pointerEvents="none">
        <Text style={styles.modalTitle} numberOfLines={1}>{title}</Text>
      </GlassSurface>
      <GlassControl label="Confirm" prominent onPress={onConfirm} disabled={confirmDisabled} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cancel: { fontSize: 16, color: colors.textSecondary },
  title: { fontSize: 17, fontWeight: '600', color: colors.text },
  scroll: { padding: 20, gap: 16, paddingBottom: 8 },
  pingPreview: {
    padding: 16,
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pingMessage: { fontSize: 16, fontWeight: '600', color: colors.text },

  // Status options — horizontal row of compact chips
  options: { flexDirection: 'row', gap: 8 },
  option: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 14,
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionLabel: { fontSize: 13, fontWeight: '600', color: colors.text, textAlign: 'center' },

  // Location section
  locationSection: { gap: 8 },
  locationSectionTitle: {
    fontSize: 15, fontWeight: '600', color: colors.textSecondary,
  },
  locationRow: { flexDirection: 'row', gap: 8 },
  locationOption: {
    flex: 1,
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  locationOptionActive: { borderColor: colors.accent, backgroundColor: colors.accent + '14' },
  locationOptionLabel: { fontSize: 12, fontWeight: '600', color: colors.text, textAlign: 'center' },
  locationOptionLabelActive: { color: colors.accent },

  // Footer
  footer: { padding: 20, paddingTop: 8 },
  submitButton: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    paddingVertical: 18,
    alignItems: 'center',
  },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: colors.onAccent, fontSize: 17, fontWeight: '600' },

  // Map modal
  modalContainer: { flex: 1, backgroundColor: colors.bg },
  mapControls: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mapTitle: {
    flexShrink: 1,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    justifyContent: 'center',
  },
  mapTitleFallback: { backgroundColor: colors.glassFallback },
  modalTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  modalLoading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  modalLoadingText: { fontSize: 14, color: colors.textSecondary },
}));
