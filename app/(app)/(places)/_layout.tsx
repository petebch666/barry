import { Stack } from 'expo-router';
import { pushedScreen, tabRootScreen } from '@/lib/headerOptions';

export default function PlacesLayout() {
  return (
    <Stack screenOptions={pushedScreen}>
      <Stack.Screen name="index" options={{ ...tabRootScreen, title: 'Places' }} />
      <Stack.Screen name="[id]" options={{ title: 'Place' }} />
    </Stack>
  );
}
