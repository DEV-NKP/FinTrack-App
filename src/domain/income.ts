import { monthKey } from '@/lib/dates';
import { KeywordRule, Transaction } from '@/types';
import { resolveCategory } from './aggregate';
import { RecurringView } from './recurring';

export interface IncomeSource {
  name: string;
  expected: number;
  frequency: string;
  nextDue: string;
  received: number;
  status: 'Received' | 'Expected' | 'Partly received';
}
export interface IncomeOverview {
  expectedMonthly: number;
  receivedThisMonth: number;
  byCategory: { category: string; amount: number }[];
  sources: IncomeSource[];
  nextPay?: { name: string; date: string; amount: number };
}
/** Brings salary & other recurring income to the surface: what is expected, what arrived, and what is next. */
export function incomeOverview(
  recurring: RecurringView[],
  txs: Transaction[],
  ym: string,
  rules: KeywordRule[],
): IncomeOverview {
  const inc = recurring.filter((r) => r.type === 'Income');
  const month = txs.filter((t) => t.type === 'Income' && monthKey(t.date) === ym);
  const byCat = new Map<string, number>();
  for (const t of month) {
    const c = resolveCategory(t, rules);
    byCat.set(c, (byCat.get(c) ?? 0) + t.amount);
  }
  const sources: IncomeSource[] = inc.map((r) => {
    const got = month
      .filter(
        (t) =>
          (r.category && resolveCategory(t, rules) === r.category) ||
          t.note.toLowerCase().includes(r.name.toLowerCase()),
      )
      .reduce((s, t) => s + t.amount, 0);
    return {
      name: r.name,
      expected: r.amount,
      frequency: r.frequency,
      nextDue: r.nextDue,
      received: got,
      status: got >= r.amount * 0.99 ? 'Received' : got > 0 ? 'Partly received' : 'Expected',
    };
  });
  const next = [...inc].sort((a, b) => a.nextDue.localeCompare(b.nextDue))[0];
  return {
    expectedMonthly: inc.reduce((s, r) => s + r.monthlyEq, 0),
    receivedThisMonth: month.reduce((s, t) => s + t.amount, 0),
    byCategory: [...byCat.entries()]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount),
    sources,
    nextPay: next ? { name: next.name, date: next.nextDue, amount: next.amount } : undefined,
  };
}
