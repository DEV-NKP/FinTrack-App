import { useMemo } from 'react';
import { create } from 'zustand';
import { todayIso } from '@/lib/dates';
import { buildDerived } from './buildDerived';
import { useData } from './data';
import { usePrefs } from './prefs';

export { shiftMonth } from './buildDerived';
interface Ui {
  ym: string;
  setYm: (ym: string) => void;
}
export const useUi = create<Ui>((set) => ({ ym: todayIso().slice(0, 7), setYm: (ym) => set({ ym }) }));

/** Everything the screens need, derived once from the sheet data. */
export function useDerived() {
  const q = useData();
  const safeExclude = usePrefs((s) => s.safeExclude);
  const defaultAccount = usePrefs((s) => s.defaultAccount);
  const ym = useUi((s) => s.ym);
  const data = q.data;
  const today = todayIso();
  const d = useMemo(
    () => (data ? buildDerived(data, { today, ym, safeExclude, defaultAccount }) : null),
    [data, today, ym, safeExclude, defaultAccount],
  );
  return { ...q, d };
}
