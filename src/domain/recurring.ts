import { addMonths, daysBetween, monthsBetween, parseIso, toIso } from '@/lib/dates';
import { Frequency, RecurringItem } from '@/types';

/** Mirrors the Recurring sheet formulas exactly (columns H-N) so app and Sheet always agree. */
export const STEP_MONTHS: Record<Frequency, number> = {
  Weekly: 0,
  Monthly: 1,
  Quarterly: 3,
  'Half-yearly': 6,
  Yearly: 12,
};

export function nextDue(cycleDate: string, freq: Frequency, today: string): string {
  if (cycleDate >= today) return cycleDate;
  if (freq === 'Weekly') {
    const weeks = Math.ceil(daysBetween(cycleDate, today) / 7);
    return toIso(new Date(parseIso(cycleDate).getTime() + weeks * 7 * 86_400_000));
  }
  const step = STEP_MONTHS[freq];
  const k = Math.floor(monthsBetween(cycleDate, today) / step);
  const cand = addMonths(cycleDate, step * k);
  return cand >= today ? cand : addMonths(cycleDate, step * (k + 1));
}

export const monthlyEquivalent = (amount: number, freq: Frequency): number =>
  freq === 'Weekly' ? (amount * 52) / 12 : amount / STEP_MONTHS[freq];

export interface RecurringView extends RecurringItem {
  nextDue: string;
  daysUntil: number;
  monthlyEq: number;
  status: 'Due today' | 'Due soon' | 'Upcoming';
  monthsToDue: number;
  /** Sinking fund: what you should already have set aside today if saving evenly (periodic items only). */
  setAsideNow: number | null;
}

export function viewRecurring(r: RecurringItem, today: string, dueAlertDays: number): RecurringView {
  const nd = nextDue(r.cycleDate, r.frequency, today);
  const daysUntil = daysBetween(today, nd);
  const monthlyEq = monthlyEquivalent(r.amount, r.frequency);
  const monthsToDue = Math.ceil(daysUntil / 30.4375);
  const periodic = STEP_MONTHS[r.frequency] > 1;
  return {
    ...r,
    nextDue: nd,
    daysUntil,
    monthlyEq,
    monthsToDue,
    status: daysUntil === 0 ? 'Due today' : daysUntil <= dueAlertDays ? 'Due soon' : 'Upcoming',
    setAsideNow: periodic ? Math.max(0, r.amount - monthlyEq * monthsToDue) : null,
  };
}

/** Total money that should be parked today for quarterly / half-yearly / yearly obligations (bank fees, insurance...). */
export const sinkingFundTotal = (views: RecurringView[]): number =>
  views.filter((v) => v.type === 'Expense').reduce((s, v) => s + (v.setAsideNow ?? 0), 0);

/** Every date an item falls on within [from, to] - computed from the cycle date each time (no month-end drift). */
export function occurrences(
  r: { cycleDate: string; frequency: Frequency },
  from: string,
  to: string,
  cap = 400,
): string[] {
  const out: string[] = [];
  if (!r.cycleDate) return out;
  if (r.frequency === 'Weekly') {
    for (let d = nextDue(r.cycleDate, 'Weekly', from), g = 0; d <= to && g < cap; g++) {
      out.push(d);
      d = toIso(new Date(parseIso(d).getTime() + 7 * 86_400_000));
    }
    return out;
  }
  const step = STEP_MONTHS[r.frequency];
  let k = r.cycleDate < from ? Math.max(0, Math.floor(monthsBetween(r.cycleDate, from) / step) - 1) : 0;
  for (let g = 0; g < cap; g++, k++) {
    const d = addMonths(r.cycleDate, step * k);
    if (d > to) break;
    if (d >= from) out.push(d);
  }
  return out;
}
