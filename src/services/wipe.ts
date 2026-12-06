import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { signOut } from './google/auth';
import { clearQueue } from './sync/offlineQueue';
import { useAlerts } from '@/state/alerts';
import { usePrefs } from '@/state/prefs';
import { useSession } from '@/state/session';

/** "Delete data on this phone": removes everything the app stored locally, revokes Google access and disconnects. The Sheet itself is untouched. */
export async function wipeLocalAndSignOut(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
  await signOut().catch(() => undefined);
  await clearQueue();
  useAlerts.getState().clear();
  usePrefs.getState().reset();
  useSession.getState().disconnect();
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('fintrack.')); // offline copies, profiles, options, alerts, session
  await AsyncStorage.multiRemove(keys);
}
