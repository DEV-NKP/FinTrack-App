import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_FORMAT, FormatPrefs } from '@/lib/format';
import { DEFAULT_ACCENT } from '@/theme/tokens';

export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled';
export type AppMode = 'simple' | 'standard' | 'advanced';
export interface CategoryMeta {
  icon?: string;
  color?: string;
}
export interface Prefs extends FormatPrefs {
  themeMode: ThemeMode;
  accent: string;
  compact: boolean;
  textScale: number;
  mode: AppMode;
  decimals: 0 | 2;
  fiscalStartMonth: number;
  privacyScreen: boolean;
  lockEnabled: boolean;
  lockAfterSec: number;
  haptics: boolean;
  defaultAccount: string;
  defaultPayment: string;
  safeExclude: string[];
  categoryMeta: Record<string, CategoryMeta>;
  onboarded: boolean;
}
const DEFAULTS: Prefs = {
  ...DEFAULT_FORMAT,
  themeMode: 'dark',
  accent: DEFAULT_ACCENT,
  compact: false,
  textScale: 1,
  mode: 'standard',
  decimals: 0,
  haptics: true,
  fiscalStartMonth: 7,
  privacyScreen: false,
  lockEnabled: false,
  lockAfterSec: 30,
  defaultAccount: '',
  defaultPayment: '',
  safeExclude: [],
  categoryMeta: {},
  onboarded: false,
};
interface Store extends Prefs {
  set: (p: Partial<Prefs>) => void;
  reset: () => void;
}
export const usePrefs = create<Store>()(
  persist((set) => ({ ...DEFAULTS, set: (p) => set(p), reset: () => set(DEFAULTS) }), {
    name: 'fintrack.prefs.v1',
    version: 2,
    storage: createJSONStorage(() => AsyncStorage),
    // v1 -> v2: new brand theme defaults (dark + electric blue); keep everything else the user chose.
    migrate: (old) => ({
      ...DEFAULTS,
      ...(old as Partial<Prefs>),
      accent: DEFAULT_ACCENT,
      themeMode: 'dark',
      categoryMeta: {},
      onboarded: true,
    }),
  }),
);
export const useFormatPrefs = (): FormatPrefs => {
  const { currencySymbol, lakhCrore, hideAmounts, bnDigits, decimals } = usePrefs();
  return { currencySymbol, lakhCrore, hideAmounts, bnDigits, decimals };
};
