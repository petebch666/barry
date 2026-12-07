import { Stack } from 'expo-router';
import { useHeaderOptions } from '@/lib/headerOptions';

export default function PlacesLayout() {
  const { pushedScreen, tabRootScreen } = useHeaderOptions();
  return (
    <Stack screenOptions={pushedScreen}>
      <Stack.Screen name="index" options={{ ...tabRootScreen, title: 'Places' }} />
      <Stack.Screen name="[id]" options={{ title: 'Place' }} />
    </Stack>
  );
}
