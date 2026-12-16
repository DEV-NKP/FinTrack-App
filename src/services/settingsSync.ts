import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { useAlerts } from '@/state/alerts';
import { Prefs, usePrefs } from '@/state/prefs';
import { loadMeta, saveMeta } from './sheet/metaStore';

/**
 * App settings that follow the Sheet. They are saved in the hidden `_App` sheet of the same Google file, so after a reinstall (or on
 * a new phone) signing in brings back the look, number format, default accounts, category icons, notification rules and so on.
 * Settings that protect THIS phone (app lock, hide-from-recents) are deliberately not synced.
 */
const KEY = 'settings:main';
const SYNCED_PREFS = [
  'themeMode',
  'accent',
  'compact',
  'textScale',
  'mode',
  'decimals',
  'haptics',
  'fiscalStartMonth',
  'currencySymbol',
  'lakhCrore',
  'bnDigits',
  'defaultAccount',
  'defaultPayment',
  'safeExclude',
  'categoryMeta',
  'onboarded',
  'recapWeekly',
  'recapWeekday',
  'recapHour',
  'recapMonthly',
  'recapMonthDay',
  'forecastBuffer',
  'forecastAlerts',
  'assumedRate',
  'taxEnabled',
  'zakatEnabled',
  'taxCategory',
  'taxFirstTime',
  'taxPaid',
  'taxDeductions',
  'taxInvestmentOverride',
  'taxHeads',
  'zakatBasis',
  'goldPrice',
  'silverPrice',
  'goldGrams',
  'silverGrams',
  'zakatReceivables',
  'zakatStock',
  'zakatOther',
  'zakatDebtMode',
  'zakatDate',
] as const satisfies readonly (keyof Prefs)[];

export interface SettingsBlob {
  v: 1;
  updatedAt: number;
  prefs: Partial<Prefs>;
  alerts: { enabled: boolean; rules: unknown[]; seeded: boolean };
}

/** Which Sheet's settings have been checked (applied or pushed) in this session. The app waits for this before first-run setup. */
export const useSettingsStatus = create<{ readyFor: string | null; set: (id: string | null) => void }>(
  (set) => ({
    readyFor: null,
    set: (id) => set({ readyFor: id }),
  }),
);

let suspended = false;
/** Stops saving settings to the Sheet (used while wiping this phone, so the reset is not written back). */
export const suspendSettingsSync = (): void => {
  suspended = true;
};
const syncedAtKey = (sheetId: string) => `fintrack.settingsAt.v1.${sheetId}`;

/** What is on this phone right now (without the timestamp, so it can be compared). */
export function collectSettings(): Omit<SettingsBlob, 'updatedAt'> {
  const p = usePrefs.getState();
  const a = useAlerts.getState();
  const prefs: Partial<Prefs> = {};
  for (const k of SYNCED_PREFS) (prefs as Record<string, unknown>)[k] = p[k];
  return { v: 1, prefs, alerts: { enabled: a.enabled, rules: a.rules, seeded: a.seeded } };
}

/** Puts settings from the Sheet onto this phone. */
export function applySettings(b: SettingsBlob): void {
  usePrefs.getState().set({ ...b.prefs });
  const a = useAlerts.getState();
  useAlerts.setState({
    enabled: !!b.alerts?.enabled,
    rules: (b.alerts?.rules as never[]) ?? a.rules,
    seeded: b.alerts?.seeded ?? a.seeded,
  });
}

async function readRemote(sheetId: string): Promise<SettingsBlob | null> {
  try {
    const raw = (await loadMeta(sheetId))[KEY];
    return raw ? (JSON.parse(raw) as SettingsBlob) : null;
  } catch {
    return null;
  }
}

/**
 * Called once per Sheet when it becomes the open one. The newest copy wins: a Sheet with settings and a phone that never synced
 * (a fresh install) takes the Sheet's; otherwise this phone's settings are saved to the Sheet. Returns a function that stops watching.
 */
export async function startSettingsSync(sheetId: string): Promise<() => void> {
  suspended = false;
  const remote = await readRemote(sheetId);
  const localAt = Number((await AsyncStorage.getItem(syncedAtKey(sheetId))) ?? 0);
  let last = '';
  const push = async () => {
    if (suspended) return;
    const now = collectSettings();
    const text = JSON.stringify(now);
    if (text === last) return;
    last = text;
    const at = Date.now();
    await saveMeta(sheetId, KEY, JSON.stringify({ ...now, updatedAt: at }));
    await AsyncStorage.setItem(syncedAtKey(sheetId), String(at));
  };

  if (remote && remote.updatedAt > localAt) {
    applySettings(remote);
    last = JSON.stringify(collectSettings()); // what the Sheet now matches; no need to save it back
    await AsyncStorage.setItem(syncedAtKey(sheetId), String(remote.updatedAt));
  } else {
    await push().catch(() => undefined);
  }
  useSettingsStatus.getState().set(sheetId);

  // From now on, any change is saved to the Sheet shortly after (a burst of changes becomes one save).
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void push().catch(() => undefined), 2000);
  };
  const a = usePrefs.subscribe(schedule);
  const b = useAlerts.subscribe(schedule);
  return () => {
    clearTimeout(timer);
    a();
    b();
  };
}
