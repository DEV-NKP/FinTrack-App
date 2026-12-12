import { addMonths, monthKey } from '@/lib/dates';
import { fiscalRange, fiscalStartYearOf } from '@/lib/format';
import { AccountDef, KeywordRule, Transaction } from '@/types';
import { monthTotals, resolveCategory } from './aggregate';

export type PeriodKind =
  'day' | 'week' | 'month' | 'quarter' | 'year' | 'fiscal' | 'last30' | 'last90' | 'all' | 'custom';
export interface Period {
  from: string;
  to: string;
  label: string;
}
const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function periodFor(kind: PeriodKind, ref: string, fiscalStartMonth: number, custom?: Period): Period {
  const y = Number(ref.slice(0, 4)),
    m = Number(ref.slice(5, 7));
  switch (kind) {
    case 'day':
      return { from: ref, to: ref, label: ref };
    case 'week': {
      // Monday to Sunday around `ref`.
      const dow = (new Date(ref + 'T00:00:00Z').getUTCDay() + 6) % 7;
      const from = new Date(Date.parse(ref + 'T00:00:00Z') - dow * 86_400_000).toISOString().slice(0, 10);
      const to = new Date(Date.parse(from + 'T00:00:00Z') + 6 * 86_400_000).toISOString().slice(0, 10);
      return { from, to, label: `Week of ${from}` };
    }
    case 'last30': {
      const d = new Date(Date.parse(ref + 'T00:00:00Z') - 29 * 86_400_000).toISOString().slice(0, 10);
      return { from: d, to: ref, label: 'Last 30 days' };
    }
    case 'all':
      return custom ?? { from: ref, to: ref, label: 'All time' };
    case 'month':
      return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${lastDay(y, m)}`, label: ref.slice(0, 7) };
    case 'quarter': {
      const q = Math.floor((m - 1) / 3),
        sm = q * 3 + 1;
      return {
        from: `${y}-${pad(sm)}-01`,
        to: `${y}-${pad(sm + 2)}-${lastDay(y, sm + 2)}`,
        label: `Q${q + 1} ${y}`,
      };
    }
    case 'year':
      return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y) };
    case 'fiscal': {
      const f = fiscalRange(fiscalStartYearOf(ref, fiscalStartMonth), fiscalStartMonth);
      return f;
    }
    case 'last90': {
      const d = new Date(Date.parse(ref + 'T00:00:00Z') - 89 * 86_400_000).toISOString().slice(0, 10);
      return { from: d, to: ref, label: 'Last 90 days' };
    }
    default:
      return custom ?? { from: ref, to: ref, label: 'Custom' };
  }
}
export const inPeriod = (txs: Transaction[], p: Period): Transaction[] =>
  txs.filter((t) => t.date >= p.from && t.date <= p.to);

export const monthsIn = (p: Period): string[] => {
  const out: string[] = [];
  let d = `${p.from.slice(0, 7)}-01`;
  while (d.slice(0, 7) <= p.to.slice(0, 7) && out.length < 60) {
    out.push(d.slice(0, 7));
    d = addMonths(d, 1);
  }
  return out;
};
export const periodTotals = (txs: Transaction[], p: Period) => {
  const l = inPeriod(txs, p);
  let income = 0,
    expense = 0,
    invested = 0;
  for (const t of l) {
    if (t.type === 'Income') income += t.amount;
    else if (t.type === 'Expense') expense += t.amount;
    else if (t.type === 'Investment') invested += t.amount;
  }
  return {
    income,
    expense,
    invested,
    net: income - expense,
    savingsRate: income ? (income - expense) / income : 0,
    count: l.length,
  };
};
export const monthlyTrend = (txs: Transaction[], p: Period) =>
  monthsIn(p).map((ym) => ({ ym, ...monthTotals(txs, ym) }));

export function categoryTrend(txs: Transaction[], p: Period, rules: KeywordRule[], top = 5) {
  const months = monthsIn(p);
  const by = new Map<string, Map<string, number>>();
  for (const t of inPeriod(txs, p))
    if (t.type === 'Expense') {
      const c = resolveCategory(t, rules);
      const mm = by.get(c) ?? new Map<string, number>();
      by.set(c, mm);
      mm.set(monthKey(t.date), (mm.get(monthKey(t.date)) ?? 0) + t.amount);
    }
  const rows = [...by.entries()].map(([category, mm]) => ({
    category,
    total: [...mm.values()].reduce((s, v) => s + v, 0),
    values: months.map((m) => mm.get(m) ?? 0),
  }));
  return { months, rows: rows.sort((a, b) => b.total - a.total).slice(0, top) };
}
export const dayTotals = (txs: Transaction[], p: Period): Map<string, number> => {
  const m = new Map<string, number>();
  for (const t of inPeriod(txs, p)) if (t.type === 'Expense') m.set(t.date, (m.get(t.date) ?? 0) + t.amount);
  return m;
};
export const weekdayTotals = (txs: Transaction[], p: Period): number[] => {
  const out = [0, 0, 0, 0, 0, 0, 0];
  for (const t of inPeriod(txs, p))
    if (t.type === 'Expense') {
      const d = new Date(t.date + 'T00:00:00Z').getUTCDay();
      out[d] = (out[d] ?? 0) + t.amount;
    }
  return out;
};
export const paymentMix = (txs: Transaction[], p: Period) => {
  const m = new Map<string, number>();
  for (const t of inPeriod(txs, p))
    if (t.type === 'Expense')
      m.set(t.payment || 'Unspecified', (m.get(t.payment || 'Unspecified') ?? 0) + t.amount);
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
};
export const topNotes = (txs: Transaction[], p: Period, n = 8) => {
  const m = new Map<string, { total: number; count: number }>();
  for (const t of inPeriod(txs, p))
    if (t.type === 'Expense' && t.note) {
      const k = t.note.trim().toLowerCase();
      const e = m.get(k) ?? { total: 0, count: 0 };
      e.total += t.amount;
      e.count++;
      m.set(k, e);
    }
  return [...m.entries()]
    .map(([note, v]) => ({ note, ...v }))
    .sort((a, b) => b.total - a.total)
    .slice(0, n);
};
/** Month-end cash & bank balance series (matches Summary row 10). */
export function balanceSeries(accounts: AccountDef[], txs: Transaction[], months: string[]): number[] {
  const opening = accounts.reduce((s, a) => s + a.opening, 0);
  return months.map((ym) => {
    const end = `${ym}-31`;
    let v = opening;
    for (const t of txs)
      if (t.date <= end)
        v += t.type === 'Income' ? t.amount : t.type === 'Expense' || t.type === 'Investment' ? -t.amount : 0;
    return v;
  });
}
export const toCsv = (txs: Transaction[], rules: KeywordRule[]): string => {
  const esc = (s: string | number) => {
    const v = String(s);
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const head = ['Date', 'Type', 'Account', 'To Account', 'Category', 'Amount', 'Payment Method', 'Note'];
  const rows = txs.map((t) =>
    [t.date, t.type, t.account, t.toAccount, resolveCategory(t, rules), t.amount, t.payment, t.note]
      .map(esc)
      .join(','),
  );
  return [head.join(','), ...rows].join('\n');
};
