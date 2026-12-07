import { Stack } from 'expo-router';
import { useHeaderOptions } from '@/lib/headerOptions';

export default function FeedLayout() {
  const { pushedScreen, tabRootScreen } = useHeaderOptions();
  return (
    <Stack screenOptions={pushedScreen}>
      <Stack.Screen name="index" options={{ ...tabRootScreen, title: 'Barry' }} />
      <Stack.Screen name="ping/[id]" options={{ title: 'Ping' }} />
    </Stack>
  );
}
