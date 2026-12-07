import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useColors } from '@/lib/theme';

// The system tab bar: Liquid Glass on iOS 26, Material on Android, and a
// plain bar on web. SF Symbols on iOS, Material icons on Android. It shrinks
// while scrolling down so content gets the room (Apple: tabBarMinimizeBehavior).
export default function AppLayout() {
  const colors = useColors();
  return (
    <NativeTabs tintColor={colors.accent} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="(feed)">
        <NativeTabs.Trigger.Label>Pings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="dot.radiowaves.left.and.right" md="campaign" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(places)">
        <NativeTabs.Trigger.Label>Places</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'heart', selected: 'heart.fill' }} md="favorite" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(profile)">
        <NativeTabs.Trigger.Label>Me</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }}
          md="person"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
