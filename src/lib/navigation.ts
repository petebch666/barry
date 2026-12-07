import { useRouter, type Href } from 'expo-router';

// On web, router.back() does nothing when there is no history: after a page
// refresh, or when a link opened the screen directly.
export function useGoBack(fallback: Href): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback));
}
