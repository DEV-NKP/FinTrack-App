import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as ScreenCapture from 'expo-screen-capture';
import { useEffect } from 'react';
import '@/services/backgroundAlerts';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient, wireQueryClient } from '@/state/queryClient';
import { LockGate } from '@/hooks/useAppLock';
import { autoFlush, initQueue } from '@/services/sync/offlineQueue';
import { getRepo } from '@/state/data';
import { useSession } from '@/state/session';
import { startProfileSync } from '@/services/profiles';
import { useInvestmentAutomation } from '@/hooks/useInvestmentAutomation';
import { useDueNotifications } from '@/hooks/useDueNotifications';
import * as Notifications from 'expo-notifications';
import { useTheme } from '@/theme/useTheme';
import { useDerived } from '@/state/derived';
import { useAlerts } from '@/state/alerts';
import { useFormatPrefs } from '@/state/prefs';
import { runAlerts } from '@/services/alertRunner';
import { setBackgroundAlerts } from '@/services/backgroundAlerts';
import { ToastProvider } from '@/ui/toast';
import { SessionExpired } from '@/ui/SessionExpired';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { usePrefs } from '@/state/prefs';
import * as SplashScreen from 'expo-splash-screen';
import { useHydrated } from '@/state/hydrated';
import { startSettingsSync, useSettingsStatus } from '@/services/settingsSync';
SplashScreen.preventAutoHideAsync().catch(() => undefined);

function Shell() {
  const { c, dark } = useTheme();
  const id = useSession((s) => s.spreadsheetId);
  const profiles = useSession((s) => s.profiles);
  const segments = useSegments();
  const router = useRouter();
  const onboarded = usePrefs((p) => p.onboarded);
  const privacyScreen = usePrefs((p) => p.privacyScreen);
  const { d } = useDerived();
  const fmtPrefs = useFormatPrefs();
  const alertsOn = useAlerts((a) => a.enabled);
  const backgroundSync = usePrefs((x) => x.backgroundSync);
  const settingsReady = useSettingsStatus((x) => x.readyFor) === id;
  useInvestmentAutomation();
  useDueNotifications();
  // Settings live in the Sheet: load them when a Sheet opens (so a reinstall restores everything), save changes back.
  useEffect(() => {
    if (!id) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    useSettingsStatus.getState().set(null);
    void startSettingsSync(id)
      .then((fn) => (cancelled ? fn() : (stop = fn)))
      .catch(() => useSettingsStatus.getState().set(id));
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [id]);
  // Tapping a notification opens the screen it names (for example the due payments).
  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const route = lastResponse?.notification.request.content.data?.route;
    if (typeof route === 'string' && id && route !== '/') router.push(route as never);
  }, [lastResponse]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void initQueue();
  }, []);
  // Coming back to the app (or getting internet back) refreshes the lists by itself.
  useEffect(() => wireQueryClient(), []);
  useEffect(() => startProfileSync(), []);
  useEffect(() => {
    // The background job also runs automatic payments, reminders and recaps, so it is on by default.
    if (id) void setBackgroundAlerts(alertsOn);
  }, [alertsOn, id, backgroundSync]);
  // Privacy screen: hides the app in the recent-apps list and blocks screenshots/screen recording.
  useEffect(() => {
    (privacyScreen
      ? ScreenCapture.preventScreenCaptureAsync()
      : ScreenCapture.allowScreenCaptureAsync()
    ).catch(() => undefined);
  }, [privacyScreen]);
  // Evaluate alert rules whenever fresh data arrives (debounced); failures must never crash the app.
  useEffect(() => {
    if (!d || !alertsOn) return;
    const t = setTimeout(() => {
      runAlerts(d, fmtPrefs).catch(() => undefined);
    }, 1500);
    return () => clearTimeout(t);
  }, [d?.data, alertsOn]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sync waiting changes for EVERY profile when the phone is online, not just the open one.
  useEffect(() => {
    if (!id) return;
    return autoFlush(
      profiles.length ? profiles.map((p) => getRepo(p.spreadsheetId, p.templateVersion)) : [getRepo(id)],
    );
  }, [id, profiles]);
  useEffect(() => {
    const first = segments[0] as string | undefined;
    const onConnect = first === 'connect';
    if (first === 'oauthredirect') return; // Google sign-in is returning; never navigate away mid-sign-in
    if (!id && !onConnect) router.replace('/connect');
    else if (id && onConnect && settingsReady) router.replace(onboarded ? '/' : ('/welcome' as never));
    else if (id && settingsReady && !onboarded && first !== 'welcome') router.replace('/welcome' as never);
  }, [id, onboarded, segments, router, settingsReady]);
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
  const ready = useHydrated();
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <ErrorBoundary>
            <LockGate>
              <Shell />
              <SessionExpired />
            </LockGate>
          </ErrorBoundary>
        </ToastProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
