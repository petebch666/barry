import { Stack } from 'expo-router';
import { pushedScreen, tabRootScreen } from '@/lib/headerOptions';

export default function ProfileLayout() {
  return (
    <Stack screenOptions={pushedScreen}>
      <Stack.Screen name="index" options={{ ...tabRootScreen, title: 'Me' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="group/[id]" options={{ title: 'Group' }} />
      <Stack.Screen name="group/[id]/members" options={{ title: 'Members' }} />
    </Stack>
  );
}
