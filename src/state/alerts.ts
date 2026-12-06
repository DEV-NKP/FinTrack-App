import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { AlertRule, STARTER_RULES } from '@/domain/alerts';

interface AlertsState {
  enabled: boolean;
  rules: AlertRule[];
  notified: string[];
  seeded: boolean;
  setEnabled: (v: boolean) => void;
  upsert: (r: AlertRule) => void;
  remove: (id: string) => void;
  toggle: (id: string) => void;
  setNotified: (keys: string[]) => void;
  seedStarters: () => void;
  clear: () => void;
}
export const useAlerts = create<AlertsState>()(
  persist(
    (set, get) => ({
      enabled: false,
      rules: [],
      notified: [],
      seeded: false,
      setEnabled: (v) => set({ enabled: v }),
      upsert: (r) =>
        set({
          rules: get().rules.some((x) => x.id === r.id)
            ? get().rules.map((x) => (x.id === r.id ? r : x))
            : [...get().rules, r],
        }),
      remove: (id) => set({ rules: get().rules.filter((x) => x.id !== id) }),
      toggle: (id) =>
        set({ rules: get().rules.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x)) }),
      setNotified: (keys) => set({ notified: keys.slice(-300) }),
      seedStarters: () => {
        if (!get().seeded) set({ rules: [...STARTER_RULES, ...get().rules], seeded: true });
      },
      clear: () => set({ enabled: false, rules: [], notified: [], seeded: false }),
    }),
    { name: 'fintrack.alerts.v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
