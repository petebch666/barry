import { Stack } from 'expo-router';
import { useHeaderOptions } from '@/lib/headerOptions';

export default function ProfileLayout() {
  const { pushedScreen, tabRootScreen } = useHeaderOptions();
  return (
    <Stack screenOptions={pushedScreen}>
      <Stack.Screen name="index" options={{ ...tabRootScreen, title: 'Me' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="group/[id]" options={{ title: 'Group' }} />
      <Stack.Screen name="group/[id]/members" options={{ title: 'Members' }} />
    </Stack>
  );
}
