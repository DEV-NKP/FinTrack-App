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

  // ---- Recaps and forecast (synced with the Sheet)
  recapWeekly: boolean;
  /** 0 = Sunday ... 6 = Saturday. */
  recapWeekday: number;
  recapHour: number;
  recapMonthly: boolean;
  recapMonthDay: number;
  /** Lowest cash & bank balance you want to keep; the forecast warns when it may go under. */
  forecastBuffer: number;
  forecastAlerts: boolean;
  /** Yearly rate used in investment ideas when you have no FDR to learn from. */
  assumedRate: number;

  // ---- Optional features (switched on in Settings > Features)
  taxEnabled: boolean;
  zakatEnabled: boolean;
  taxCategory: 'general' | 'womanSenior' | 'disabled' | 'freedomFighter';
  taxFirstTime: boolean;
  /** Tax already paid in the income year (deducted from salary, advance tax...). */
  taxPaid: number;
  taxDeductions: number;
  /** Eligible investment for the rebate. -1 = work it out from your transactions. */
  taxInvestmentOverride: number;
  taxHeads: Record<string, 'salary' | 'interest' | 'rent' | 'business' | 'other' | 'exempt' | 'ignore'>;
  zakatBasis: 'silver' | 'gold';
  goldPrice: number;
  silverPrice: number;
  goldGrams: number;
  silverGrams: number;
  zakatReceivables: number;
  zakatStock: number;
  zakatOther: number;
  zakatDebtMode: 'emi' | 'none' | 'full';
  /** The day your zakat year ends (ISO date). */
  zakatDate: string;

  /** This phone only: run payments, reminders and recaps in the background. */
  backgroundSync: boolean;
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
  recapWeekly: true,
  recapWeekday: 5,
  recapHour: 19,
  recapMonthly: true,
  recapMonthDay: 1,
  forecastBuffer: 0,
  forecastAlerts: true,
  assumedRate: 0.08,
  taxEnabled: false,
  zakatEnabled: false,
  taxCategory: 'general',
  taxFirstTime: false,
  taxPaid: 0,
  taxDeductions: 0,
  taxInvestmentOverride: -1,
  taxHeads: {},
  zakatBasis: 'silver',
  goldPrice: 0,
  silverPrice: 0,
  goldGrams: 0,
  silverGrams: 0,
  zakatReceivables: 0,
  zakatStock: 0,
  zakatOther: 0,
  zakatDebtMode: 'emi',
  zakatDate: '',
  backgroundSync: true,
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
