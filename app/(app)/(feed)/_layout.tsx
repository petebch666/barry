import { Stack } from 'expo-router';
import { pushedScreen, tabRootScreen } from '@/lib/headerOptions';

export default function FeedLayout() {
  return (
    <Stack screenOptions={pushedScreen}>
      <Stack.Screen name="index" options={{ ...tabRootScreen, title: 'Barry' }} />
      <Stack.Screen name="ping/[id]" options={{ title: 'Ping' }} />
    </Stack>
  );
}
