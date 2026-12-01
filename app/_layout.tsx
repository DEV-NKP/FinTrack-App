import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LockGate } from '@/hooks/useAppLock';
import { autoFlush, initQueue } from '@/services/sync/offlineQueue';
import { getRepo } from '@/state/data';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme/useTheme';
import { ToastProvider } from '@/ui/toast';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

function Shell() {
  const { c, dark } = useTheme();
  const id = useSession((s) => s.spreadsheetId);
  const segments = useSegments(); const router = useRouter();
  useEffect(() => { void initQueue(); }, []);
  useEffect(() => { if (!id) return; return autoFlush(getRepo(id)); }, [id]);
  useEffect(() => {
    const onConnect = segments[0] === 'connect';
    if (!id && !onConnect) router.replace('/connect');
    else if (id && onConnect) router.replace('/');
  }, [id, segments, router]);
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="add" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider><LockGate><Shell /></LockGate></ToastProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
