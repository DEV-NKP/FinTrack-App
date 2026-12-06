import { addMonths } from '@/lib/dates';
import { GoalView } from './budget';
import { InvestmentView } from './investments';
import { LoanView } from './loans';
import { occurrences, RecurringView } from './recurring';

export type EventKind = 'income' | 'bill' | 'investment' | 'emi' | 'maturity' | 'goal';
export interface CalEvent {
  date: string;
  title: string;
  amount: number;
  kind: EventKind;
}

/** Everything dated in the future (or past month) on one timeline: pay days, bills, EMIs, maturities, goal deadlines. */
export function calendarEvents(a: {
  recurring: RecurringView[];
  loans: LoanView[];
  investments: InvestmentView[];
  goals: GoalView[];
  from: string;
  to: string;
}): CalEvent[] {
  const ev: CalEvent[] = [];
  for (const r of a.recurring)
    for (const d of occurrences(r, a.from, a.to))
      ev.push({
        date: d,
        title: r.name,
        amount: r.type === 'Income' ? r.amount : -r.amount,
        kind: r.type === 'Income' ? 'income' : r.type === 'Investment' ? 'investment' : 'bill',
      });
  for (const l of a.loans)
    if (l.nextDue)
      for (let k = 0; k < 36 && l.paid + k + 1 <= l.tenureMonths; k++) {
        const d = addMonths(l.nextDue, k);
        if (d > a.to) break;
        if (d >= a.from) ev.push({ date: d, title: `${l.name} EMI`, amount: -l.emi, kind: 'emi' });
      }
  for (const v of a.investments)
    if (v.status === 'Active' && v.maturity >= a.from && v.maturity <= a.to)
      ev.push({ date: v.maturity, title: `${v.name} matures`, amount: v.netMaturity, kind: 'maturity' });
  for (const g of a.goals)
    if (g.targetDate && g.targetDate >= a.from && g.targetDate <= a.to && g.status !== 'Achieved')
      ev.push({ date: g.targetDate, title: `Goal: ${g.name}`, amount: g.remaining, kind: 'goal' });
  return ev.sort((x, y) => x.date.localeCompare(y.date));
}
