import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_FORMAT, FormatPrefs } from '@/lib/format';

export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled';
export interface Prefs extends FormatPrefs {
  themeMode: ThemeMode; accent: string; compact: boolean;
  fiscalStartMonth: number; lockEnabled: boolean; lockAfterSec: number;
  defaultAccount: string; defaultPayment: string; safeExclude: string[]; categoryColors: Record<string, string>;
}
const DEFAULTS: Prefs = {
  ...DEFAULT_FORMAT, themeMode: 'system', accent: '#4F46E5', compact: false, fiscalStartMonth: 7,
  lockEnabled: false, lockAfterSec: 30, defaultAccount: '', defaultPayment: '', safeExclude: [], categoryColors: {},
};
interface Store extends Prefs { set: (p: Partial<Prefs>) => void; reset: () => void }
export const usePrefs = create<Store>()(persist(
  (set) => ({ ...DEFAULTS, set: (p) => set(p), reset: () => set(DEFAULTS) }),
  { name: 'fintrack.prefs.v1', storage: createJSONStorage(() => AsyncStorage) },
));
export const useFormatPrefs = (): FormatPrefs => {
  const { currencySymbol, lakhCrore, hideAmounts, bnDigits } = usePrefs();
  return { currencySymbol, lakhCrore, hideAmounts, bnDigits };
};
