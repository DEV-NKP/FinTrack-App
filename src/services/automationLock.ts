import AsyncStorage from '@react-native-async-storage/async-storage';
import { readRemoteValue, writeRemoteValue } from './sheet/metaStore';

/**
 * A short "I am working on it" note stored in the Sheet, so two phones do not run the automatic payments at the same moment.
 * It is not a perfect lock (Google Sheets has no atomic compare-and-set), but combined with fixed entry ids, an existence
 * check before every append and the duplicate cleaner, a second copy becomes practically impossible and any that slips
 * through is removed automatically.
 */
const KEY = 'lock:auto';
const TTL_MS = 2 * 60_000;
const DEVICE_KEY = 'fintrack.device.v1';

let cachedDevice: string | null = null;
export async function deviceId(): Promise<string> {
  if (cachedDevice) return cachedDevice;
  let id = await AsyncStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    await AsyncStorage.setItem(DEVICE_KEY, id);
  }
  cachedDevice = id;
  return id;
}

interface Lock {
  by: string;
  at: number;
}
const parse = (raw: string | null): Lock | null => {
  try {
    return raw ? (JSON.parse(raw) as Lock) : null;
  } catch {
    return null;
  }
};

/** True when this phone now holds the lock. When the Sheet cannot store it (older Sheet), work goes ahead unprotected. */
export async function acquireAutomationLock(sheetId: string, wait = 700): Promise<boolean> {
  try {
    const me = await deviceId();
    const held = parse(await readRemoteValue(sheetId, KEY));
    if (held && held.by !== me && Date.now() - held.at < TTL_MS) return false;
    if (!(await writeRemoteValue(sheetId, KEY, JSON.stringify({ by: me, at: Date.now() })))) return true;
    await new Promise((r) => setTimeout(r, wait));
    return parse(await readRemoteValue(sheetId, KEY))?.by === me; // somebody wrote after us -> they own it
  } catch {
    return true;
  }
}
export async function releaseAutomationLock(sheetId: string): Promise<void> {
  try {
    const me = await deviceId();
    if (parse(await readRemoteValue(sheetId, KEY))?.by === me) await writeRemoteValue(sheetId, KEY, null);
  } catch {
    /* the lock expires by itself after two minutes */
  }
}

/** Runs `job` only if this phone gets the lock. Returns false when another phone was already working. */
export async function withAutomationLock(sheetId: string, job: () => Promise<void>): Promise<boolean> {
  if (!(await acquireAutomationLock(sheetId))) return false;
  try {
    await job();
  } finally {
    await releaseAutomationLock(sheetId);
  }
  return true;
}
