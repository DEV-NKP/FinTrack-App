import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { todayIso } from '@/lib/dates';
import { buildDerived, type Derived } from './buildDerived';
import { useData, type AppData } from './data';
import { usePrefs } from './prefs';

export { shiftMonth } from './buildDerived';
interface Ui {
  ym: string;
  setYm: (ym: string) => void;
}
export const useUi = create<Ui>((set) => ({ ym: todayIso().slice(0, 7), setYm: (ym) => set({ ym }) }));

/** Today's date, kept up to date: it changes at midnight and when the app comes back to the front, so "due today" is never a day late. */
export function useToday(): string {
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    const sync = () => setToday((t) => (t === todayIso() ? t : todayIso()));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && sync());
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime();
    const timer = setTimeout(sync, Math.max(1_000, midnight - now.getTime()));
    return () => {
      sub.remove();
      clearTimeout(timer);
    };
  }, [today]);
  return today;
}

/**
 * Several parts of the app (every screen, the automation, the notifications) ask for the same derived numbers. The work is
 * done once per set of inputs and shared, which keeps big Sheets responsive.
 */
let last: { data: AppData; sig: string; out: Derived } | null = null;
function derive(
  data: AppData,
  o: { today: string; ym: string; safeExclude: string[]; defaultAccount?: string },
): Derived {
  const sig = `${o.today}|${o.ym}|${o.safeExclude.join(',')}|${o.defaultAccount ?? ''}`;
  if (last && last.data === data && last.sig === sig) return last.out;
  const out = buildDerived(data, o);
  last = { data, sig, out };
  return out;
}

/** Everything the screens need, derived once from the sheet data. */
export function useDerived() {
  const q = useData();
  const safeExclude = usePrefs((s) => s.safeExclude);
  const defaultAccount = usePrefs((s) => s.defaultAccount);
  const ym = useUi((s) => s.ym);
  const today = useToday();
  const data = q.data;
  const d = useMemo(
    () => (data ? derive(data, { today, ym, safeExclude, defaultAccount }) : null),
    [data, today, ym, safeExclude, defaultAccount],
  );
  return { ...q, d };
}
