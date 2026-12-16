import { addMonths, parseIso, toIso } from '@/lib/dates';
import { AccountDef, KeywordRule, Transaction } from '@/types';
import { buildReport, Report } from './reportBuilder';
import { Period, periodFor } from './reports';

/**
 * Weekly and monthly recaps (notification text and the Recap screen) and the Year in Review.
 * Pure: give it the transactions and a date, get plain facts back.
 */
export type RecapKind = 'week' | 'month' | 'year';

export interface YearExtras {
  bestMonth: { month: string; net: number } | null;
  worstMonth: { month: string; net: number } | null;
  topSpendMonth: { month: string; expense: number } | null;
  longestNoSpendStreak: number;
  biggestExpense: Transaction | null;
  topPayment: { label: string; value: number } | null;
  /** Net change in cash & bank over the year. */
  balanceChange: number;
  activeDays: number;
}
export interface Recap {
  kind: RecapKind;
  period: Period;
  report: Report;
  title: string;
  /** One or two sentences for a notification. */
  body: string;
  year: YearExtras | null;
}

const addDays = (iso: string, n: number): string => toIso(new Date(parseIso(iso).getTime() + n * 86_400_000));
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** The most recent COMPLETE week / month / year before `today` (a year recap in January covers last year). */
export function recapPeriod(kind: RecapKind, today: string): Period {
  if (kind === 'week') {
    const thisWeek = periodFor('week', today, 1);
    const from = addDays(thisWeek.from, -7);
    return { from, to: addDays(from, 6), label: 'Last week' };
  }
  if (kind === 'month') {
    const first = `${today.slice(0, 7)}-01`;
    const from = addMonths(first, -1);
    return {
      from,
      to: addDays(first, -1),
      label: `${MONTH_NAMES[Number(from.slice(5, 7)) - 1]} ${from.slice(0, 4)}`,
    };
  }
  const year = Number(today.slice(0, 4));
  // Until the new year has a month of data, the review is about the year that just ended; otherwise the year so far.
  if (today.slice(5, 7) === '01')
    return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31`, label: `${year - 1}` };
  return { from: `${year}-01-01`, to: today, label: `${year} so far` };
}

const pct = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;

export function buildRecap(a: {
  kind: RecapKind;
  today: string;
  txs: Transaction[];
  rules: KeywordRule[];
  accounts: AccountDef[];
  fmt: (n: number) => string;
  /** Use this period instead of the last complete one (for browsing older recaps). */
  period?: Period;
}): Recap {
  const period = a.period ?? recapPeriod(a.kind, a.today);
  const report = buildReport({ txs: a.txs, rules: a.rules, accounts: a.accounts, period, fmt: a.fmt });
  const t = report.totals;
  const p = report.prevTotals;
  const top = report.expenseCats[0];
  const name = a.kind === 'week' ? 'Last week' : a.kind === 'month' ? period.label : `Your ${period.label}`;

  let body: string;
  if (!report.stats.txCount)
    body = `No transactions recorded for ${name.toLowerCase()}. Tap to add what you forgot.`;
  else {
    const parts: string[] = [`You spent ${a.fmt(t.expense)}`];
    if (p && p.expense > 0) {
      const ch = (t.expense - p.expense) / p.expense;
      if (Math.abs(ch) >= 0.03) parts[0] += ` (${ch > 0 ? 'up' : 'down'} ${pct(ch)})`;
    }
    if (t.income > 0)
      parts.push(
        t.net >= 0
          ? `saved ${pct(t.savingsRate)} of your income`
          : `spent ${a.fmt(-t.net)} more than you earned`,
      );
    if (top) parts.push(`${top.category} was the biggest cost (${a.fmt(top.amount)})`);
    body = `${parts.join(', ')}.`;
  }

  let year: YearExtras | null = null;
  if (a.kind === 'year') {
    const months = report.buckets; // 'month' grain for a year
    const withData = months.filter((b) => b.income > 0 || b.expense > 0);
    const byNet = [...withData].sort((x, y) => y.net - x.net);
    const byExpense = [...withData].sort((x, y) => y.expense - x.expense);
    const spendDays = new Set(
      report.biggest.length
        ? a.txs
            .filter((x) => x.type === 'Expense' && x.date >= period.from && x.date <= period.to)
            .map((x) => x.date)
        : [],
    );
    let streak = 0;
    let run = 0;
    for (let d = period.from; d <= period.to; d = addDays(d, 1)) {
      run = spendDays.has(d) ? 0 : run + 1;
      streak = Math.max(streak, run);
    }
    const label = (k: string) => MONTH_NAMES[Number(k.slice(5, 7)) - 1] ?? k;
    year = {
      bestMonth: byNet[0] ? { month: label(byNet[0].key), net: byNet[0].net } : null,
      worstMonth: byNet.length > 1 ? { month: label(byNet.at(-1)!.key), net: byNet.at(-1)!.net } : null,
      topSpendMonth: byExpense[0] ? { month: label(byExpense[0].key), expense: byExpense[0].expense } : null,
      longestNoSpendStreak: streak,
      biggestExpense: report.biggest[0] ?? null,
      topPayment: report.payments[0] ?? null,
      balanceChange: report.closingBalance - report.openingBalance,
      activeDays: spendDays.size,
    };
  }
  const title = a.kind === 'year' ? `Your ${period.label} in review` : `${name} recap`;
  return { kind: a.kind, period, report, title, body, year };
}

/** When a recap notification is due, as a local Date (or null when the recap is switched off). */
export function nextRecapTime(
  kind: 'week' | 'month',
  now: Date,
  s: { weekday: number; hour: number; monthDay: number },
): Date {
  const at = (d: Date) => {
    d.setHours(s.hour, 0, 0, 0);
    return d;
  };
  if (kind === 'week') {
    const d = at(new Date(now));
    d.setDate(d.getDate() + ((s.weekday - d.getDay() + 7) % 7));
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 7);
    return d;
  }
  const d = at(new Date(now.getFullYear(), now.getMonth(), Math.min(s.monthDay, 28)));
  if (d.getTime() <= now.getTime())
    return at(new Date(now.getFullYear(), now.getMonth() + 1, Math.min(s.monthDay, 28)));
  return d;
}

/** The most recent time a recap was due (at or before `now`), or null if there has been none. */
export function lastRecapTime(
  kind: 'week' | 'month',
  now: Date,
  s: { weekday: number; hour: number; monthDay: number },
): Date {
  if (kind === 'week') {
    const d = new Date(now);
    d.setHours(s.hour, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() - s.weekday + 7) % 7));
    if (d.getTime() > now.getTime()) d.setDate(d.getDate() - 7);
    return d;
  }
  const d = new Date(now.getFullYear(), now.getMonth(), Math.min(s.monthDay, 28), s.hour, 0, 0, 0);
  if (d.getTime() > now.getTime())
    return new Date(now.getFullYear(), now.getMonth() - 1, Math.min(s.monthDay, 28), s.hour, 0, 0, 0);
  return d;
}
