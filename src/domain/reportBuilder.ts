import { addMonths, daysBetween, parseIso, toIso } from '@/lib/dates';
import { AccountDef, KeywordRule, Transaction } from '@/types';
import { accountBalances, resolveCategory } from './aggregate';
import { inPeriod, paymentMix, Period, periodTotals, weekdayTotals } from './reports';

/**
 * Everything a report shows (screen and PDF), worked out from the transactions. Pure and tested: no formatting of money
 * here except in `insights`, which receives a formatter.
 */
export type Grain = 'day' | 'week' | 'month' | 'year';
export type Totals = ReturnType<typeof periodTotals>;

export interface Bucket {
  key: string;
  label: string;
  income: number;
  expense: number;
  invested: number;
  net: number;
}
export interface CategoryLine {
  category: string;
  amount: number;
  share: number;
  /** Same category in the previous period, and the change in percent (null when there was nothing before). */
  prev: number;
  change: number | null;
}
export interface Report {
  period: Period;
  grain: Grain;
  prev: Period | null;
  totals: Totals;
  prevTotals: Totals | null;
  buckets: Bucket[];
  /** Cash & bank balance at the end of each bucket. */
  balance: number[];
  openingBalance: number;
  closingBalance: number;
  expenseCats: CategoryLine[];
  incomeCats: CategoryLine[];
  biggest: Transaction[];
  weekday: number[];
  payments: { label: string; value: number }[];
  accounts: { name: string; opening: number; change: number; closing: number }[];
  stats: {
    days: number;
    avgDailySpend: number;
    avgDailyIncome: number;
    noSpendDays: number;
    highestSpendDay: { date: string; amount: number } | null;
    txCount: number;
  };
  insights: string[];
}

const DAY = 86_400_000;
const addDays = (iso: string, n: number): string => toIso(new Date(parseIso(iso).getTime() + n * DAY));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Picks bars that stay readable: days for a month, weeks for a quarter, months for a year, years for "all time". */
export function grainFor(p: Period): Grain {
  const days = daysBetween(p.from, p.to) + 1;
  return days <= 62 ? 'day' : days <= 200 ? 'week' : days <= 1100 ? 'month' : 'year';
}

const mondayOf = (iso: string): string => addDays(iso, -((parseIso(iso).getUTCDay() + 6) % 7));
export const bucketKey = (iso: string, g: Grain): string =>
  g === 'day' ? iso : g === 'week' ? mondayOf(iso) : g === 'month' ? iso.slice(0, 7) : iso.slice(0, 4);

const nextKey = (key: string, g: Grain): string =>
  g === 'day'
    ? addDays(key, 1)
    : g === 'week'
      ? addDays(key, 7)
      : g === 'month'
        ? addMonths(`${key}-01`, 1).slice(0, 7)
        : String(Number(key) + 1);

const labelOf = (key: string, g: Grain): string =>
  g === 'day'
    ? String(Number(key.slice(8, 10)))
    : g === 'week'
      ? `${Number(key.slice(8, 10))} ${MONTHS[Number(key.slice(5, 7)) - 1]}`
      : g === 'month'
        ? MONTHS[Number(key.slice(5, 7)) - 1]!
        : key;

/** The last date inside a bucket. */
const bucketEnd = (key: string, g: Grain): string =>
  g === 'day'
    ? key
    : g === 'week'
      ? addDays(key, 6)
      : g === 'month'
        ? addDays(addMonths(`${key}-01`, 1), -1)
        : `${key}-12-31`;

/** Totals per bar. Every bucket in the period is listed, even empty ones. */
export function bucketize(txs: Transaction[], p: Period, g: Grain): Bucket[] {
  const map = new Map<string, Bucket>();
  for (let k = bucketKey(p.from, g), n = 0; k <= bucketKey(p.to, g) && n < 800; k = nextKey(k, g), n++)
    map.set(k, { key: k, label: labelOf(k, g), income: 0, expense: 0, invested: 0, net: 0 });
  for (const t of inPeriod(txs, p)) {
    const b = map.get(bucketKey(t.date, g));
    if (!b) continue;
    if (t.type === 'Income') b.income += t.amount;
    else if (t.type === 'Expense') b.expense += t.amount;
    else if (t.type === 'Investment') b.invested += t.amount;
  }
  for (const b of map.values()) b.net = b.income - b.expense;
  return [...map.values()];
}

const effect = (t: Transaction): number =>
  t.type === 'Income' ? t.amount : t.type === 'Expense' || t.type === 'Investment' ? -t.amount : 0;

/** The equal-length period right before `p` (null for "all time"). */
export const previousPeriod = (p: Period, all: boolean): Period | null => {
  if (all) return null;
  const len = daysBetween(p.from, p.to) + 1;
  const to = addDays(p.from, -1);
  return { from: addDays(to, -(len - 1)), to, label: 'Previous period' };
};

const lines = (map: Map<string, number>, prev: Map<string, number>, limit = 12): CategoryLine[] => {
  const total = [...map.values()].reduce((s, v) => s + v, 0);
  return [...map.entries()]
    .map(([category, amount]) => {
      const before = prev.get(category) ?? 0;
      return {
        category,
        amount,
        share: total ? amount / total : 0,
        prev: before,
        change: before ? (amount - before) / before : null,
      };
    })
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit);
};
const byCategory = (
  txs: Transaction[],
  rules: KeywordRule[],
  type: 'Expense' | 'Income',
): Map<string, number> => {
  const m = new Map<string, number>();
  for (const t of txs)
    if (t.type === type) m.set(resolveCategory(t, rules), (m.get(resolveCategory(t, rules)) ?? 0) + t.amount);
  return m;
};

export interface BuildInput {
  txs: Transaction[];
  rules: KeywordRule[];
  accounts: AccountDef[];
  period: Period;
  /** "All time" reports have nothing to compare with. */
  all?: boolean;
  /** Formats an amount for the written insights. */
  fmt: (n: number) => string;
}

export function buildReport(input: BuildInput): Report {
  const { txs, rules, accounts, period, fmt } = input;
  const grain = grainFor(period);
  const inside = inPeriod(txs, period);
  const prev = previousPeriod(period, !!input.all);
  const prevTxs = prev ? inPeriod(txs, prev) : [];
  const totals = periodTotals(txs, period);
  const prevTotals = prev ? periodTotals(txs, prev) : null;
  const buckets = bucketize(txs, period, grain);

  // Cash & bank balance at the end of each bucket (one pass over the transactions).
  const sorted = [...txs].sort((a, b) => a.date.localeCompare(b.date));
  const opening = accounts.reduce((s, a) => s + a.opening, 0);
  let running = opening;
  let i = 0;
  const upTo = (date: string) => {
    while (i < sorted.length && sorted[i]!.date <= date) running += effect(sorted[i++]!);
    return running;
  };
  const openingBalance = upTo(addDays(period.from, -1));
  const balance = buckets.map((b) =>
    upTo(bucketEnd(b.key, grain) < period.to ? bucketEnd(b.key, grain) : period.to),
  );
  const closingBalance = balance.at(-1) ?? openingBalance;

  const startBal = accountBalances(
    accounts,
    txs.filter((t) => t.date < period.from),
  );
  const endBal = accountBalances(
    accounts,
    txs.filter((t) => t.date <= period.to),
  );
  const accountLines = accounts.map((a) => ({
    name: a.name,
    opening: startBal[a.name] ?? 0,
    closing: endBal[a.name] ?? 0,
    change: (endBal[a.name] ?? 0) - (startBal[a.name] ?? 0),
  }));

  const expenseCats = lines(byCategory(inside, rules, 'Expense'), byCategory(prevTxs, rules, 'Expense'));
  const incomeCats = lines(byCategory(inside, rules, 'Income'), byCategory(prevTxs, rules, 'Income'));
  const biggest = inside
    .filter((t) => t.type === 'Expense')
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10);

  const spendByDay = new Map<string, number>();
  for (const t of inside)
    if (t.type === 'Expense') spendByDay.set(t.date, (spendByDay.get(t.date) ?? 0) + t.amount);
  const days = daysBetween(period.from, period.to) + 1;
  const elapsedDays = Math.max(1, days);
  let highest: { date: string; amount: number } | null = null;
  for (const [date, amount] of spendByDay)
    if (!highest || amount > highest.amount) highest = { date, amount };

  const report: Report = {
    period,
    grain,
    prev,
    totals,
    prevTotals,
    buckets,
    balance,
    openingBalance,
    closingBalance,
    expenseCats,
    incomeCats,
    biggest,
    weekday: weekdayTotals(txs, period),
    payments: paymentMix(txs, period),
    accounts: accountLines,
    stats: {
      days,
      avgDailySpend: totals.expense / elapsedDays,
      avgDailyIncome: totals.income / elapsedDays,
      noSpendDays: days - spendByDay.size,
      highestSpendDay: highest,
      txCount: inside.length,
    },
    insights: [],
  };
  report.insights = buildInsights(report, fmt);
  return report;
}

const pctText = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Short plain-language findings, most important first. */
export function buildInsights(r: Report, fmt: (n: number) => string): string[] {
  const out: string[] = [];
  const { totals: t, prevTotals: p } = r;
  if (!r.stats.txCount) return ['No transactions in this period.'];

  if (t.income > 0 && t.expense > t.income)
    out.push(`You spent ${fmt(t.expense - t.income)} more than you earned in this period.`);
  else if (t.income > 0) out.push(`You saved ${pctText(t.savingsRate)} of your income (${fmt(t.net)}).`);

  if (p && p.expense > 0) {
    const ch = (t.expense - p.expense) / p.expense;
    if (Math.abs(ch) >= 0.03)
      out.push(
        `Spending is ${pctText(ch)} ${ch > 0 ? 'higher' : 'lower'} than the previous period (${fmt(t.expense)} vs ${fmt(p.expense)}).`,
      );
  }
  if (p && p.income > 0) {
    const ch = (t.income - p.income) / p.income;
    if (Math.abs(ch) >= 0.03)
      out.push(`Income is ${pctText(ch)} ${ch > 0 ? 'higher' : 'lower'} than the previous period.`);
  }
  const top = r.expenseCats[0];
  if (top)
    out.push(`${top.category} is your biggest cost: ${pctText(top.share)} of spending (${fmt(top.amount)}).`);
  const rise = r.expenseCats
    .filter((c) => c.change !== null && c.change > 0.2 && c.amount - c.prev > 0)
    .sort((a, b) => b.amount - b.prev - (a.amount - a.prev))[0];
  if (rise) out.push(`${rise.category} grew by ${pctText(rise.change!)} compared with the previous period.`);
  if (r.stats.highestSpendDay && r.stats.days > 1)
    out.push(
      `Your highest-spending day was ${r.stats.highestSpendDay.date} (${fmt(r.stats.highestSpendDay.amount)}).`,
    );
  if (r.stats.days > 7 && r.stats.noSpendDays > 0)
    out.push(`You had ${r.stats.noSpendDays} no-spend day${r.stats.noSpendDays === 1 ? '' : 's'}.`);
  const maxWd = Math.max(...r.weekday);
  if (maxWd > 0 && r.stats.days > 14)
    out.push(`You spend the most on ${WEEKDAYS[r.weekday.indexOf(maxWd)]}s.`);
  return out.slice(0, 8);
}
