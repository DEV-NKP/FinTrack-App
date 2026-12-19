import { QueryClient, focusManager, onlineManager } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { AppState, Platform } from 'react-native';

/**
 * One shared client, so code outside React components (pull-to-refresh, background hooks) can refresh the same data the
 * screens show.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      // Keep unused data for a day: leaving a screen and coming back is instant, never a blank page.
      gcTime: 24 * 60 * 60 * 1000,
      refetchOnReconnect: true,
    },
  },
});

let wired = false;
/** Makes "app came back to the foreground" and "internet came back" count as focus / online for React Query. */
export function wireQueryClient(): () => void {
  if (wired || Platform.OS === 'web') return () => undefined;
  wired = true;
  const app = AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((s) => setOnline(!!s.isConnected && s.isInternetReachable !== false)),
  );
  return () => {
    app.remove();
    wired = false;
  };
}
