import { addMonths, daysBetween, monthKey, toIso, parseIso } from '@/lib/dates';
import { AccountDef, Goal, KeywordRule, Loan, SheetConfig, Transaction } from '@/types';
import { accountBalances, monthTotals, resolveCategory } from './aggregate';
import { InvestmentView } from './investments';
import { LoanView } from './loans';
import { occurrences, RecurringView, sinkingFundTotal } from './recurring';

const addDays = (iso: string, n: number) => toIso(new Date(parseIso(iso).getTime() + n * 86_400_000));
const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export const liquidBalance = (accounts: AccountDef[], txs: Transaction[], exclude: string[] = []): number => {
  const b = accountBalances(accounts, txs);
  return Object.entries(b)
    .filter(([n]) => !exclude.includes(n))
    .reduce((s, [, v]) => s + v, 0);
};

export interface SafeToSpend {
  liquid: number;
  dueBeforeIncome: number;
  sinking: number;
  safe: number;
  daysToIncome: number;
  perDay: number;
  nextIncomeDate: string;
}
/** Safe-to-spend = spendable balance - bills due before next income - sinking-fund target. */
export function safeToSpend(a: {
  today: string;
  accounts: AccountDef[];
  txs: Transaction[];
  recurring: RecurringView[];
  loans: LoanView[];
  exclude: string[];
}): SafeToSpend {
  const income = a.recurring
    .filter((r) => r.type === 'Income')
    .map((r) => r.nextDue)
    .sort()[0];
  const eom = addDays(addMonths(`${a.today.slice(0, 7)}-01`, 1), -1);
  const nextIncomeDate = income ?? eom;
  const daysToIncome = Math.max(1, daysBetween(a.today, nextIncomeDate));
  const hasLoans = a.loans.length > 0;
  const bills = a.recurring
    .filter(
      (r) => r.type !== 'Income' && r.nextDue <= nextIncomeDate && !(hasLoans && r.category === 'Loan EMI'),
    )
    .reduce((s, r) => s + r.amount, 0);
  const emis = a.loans.filter((l) => l.nextDue && l.nextDue <= nextIncomeDate).reduce((s, l) => s + l.emi, 0);
  const sinking = sinkingFundTotal(a.recurring);
  const liquid = liquidBalance(a.accounts, a.txs, a.exclude);
  const dueBeforeIncome = bills + emis;
  const safe = liquid - dueBeforeIncome - sinking;
  return {
    liquid,
    dueBeforeIncome,
    sinking,
    safe,
    daysToIncome,
    perDay: Math.max(0, safe) / daysToIncome,
    nextIncomeDate,
  };
}

export interface ForecastPoint {
  date: string;
  balance: number;
}
export interface Forecast {
  points: ForecastPoint[];
  min: ForecastPoint;
  end: number;
  events: { date: string; label: string; amount: number }[];
}
export function forecast(a: {
  today: string;
  days: number;
  liquid: number;
  txs: Transaction[];
  recurring: RecurringView[];
  loans: LoanView[];
  investments: InvestmentView[];
}): Forecast {
  const events: Forecast['events'] = [];
  for (const r of a.recurring) {
    for (const d of occurrences(r, a.today, addDays(a.today, a.days)))
      events.push({ date: d, label: r.name, amount: r.type === 'Income' ? r.amount : -r.amount });
  }
  const hasLoans = a.loans.length > 0;
  for (const l of a.loans)
    if (l.nextDue)
      for (let k = 0; k < 12; k++) {
        const d = addMonths(l.nextDue, k);
        if (daysBetween(a.today, d) > a.days || l.paid + k + 1 > l.tenureMonths) break;
        events.push({ date: d, label: `${l.name} EMI`, amount: -l.emi });
      }
  if (hasLoans)
    for (let i = events.length - 1; i >= 0; i--)
      if (a.recurring.some((r) => r.category === 'Loan EMI' && r.name === events[i]!.label))
        events.splice(i, 1);
  for (const v of a.investments)
    if (
      v.alert !== 'Closed' &&
      v.daysToMaturity !== null &&
      v.daysToMaturity >= 0 &&
      v.daysToMaturity <= a.days
    )
      events.push({ date: v.maturity, label: `${v.name} matures`, amount: v.netMaturity });
  // everyday spending outside recurring items: avg of last 90 days
  const from = addDays(a.today, -90);
  const spent90 = a.txs
    .filter((t) => t.type === 'Expense' && t.date > from && t.date <= a.today)
    .reduce((s, t) => s + t.amount, 0);
  const recurringMonthly = a.recurring
    .filter((r) => r.type === 'Expense')
    .reduce((s, r) => s + r.monthlyEq, 0);
  const daily = Math.max(0, spent90 / 90 - recurringMonthly / 30.4375);
  const byDate = new Map<string, number>();
  for (const e of events) byDate.set(e.date, (byDate.get(e.date) ?? 0) + e.amount);
  const points: ForecastPoint[] = [];
  let bal = a.liquid;
  for (let i = 0; i <= a.days; i++) {
    const d = addDays(a.today, i);
    if (i > 0) bal -= daily;
    bal += byDate.get(d) ?? 0;
    points.push({ date: d, balance: bal });
  }
  const min = points.reduce((m, p) => (p.balance < m.balance ? p : m), points[0]!);
  return { points, min, end: bal, events: events.sort((x, y) => x.date.localeCompare(y.date)) };
}

export interface HealthPart {
  key: string;
  label: string;
  score: number;
  weight: number;
  detail: string;
}
export interface Health {
  score: number;
  parts: HealthPart[];
  tip: string;
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function healthScore(a: {
  today: string;
  txs: Transaction[];
  cfg: SheetConfig;
  efSaved: number;
  loans: LoanView[];
  budgetUsed: number;
}): Health {
  const months = [1, 2, 3].map((k) => addMonths(`${a.today.slice(0, 7)}-01`, -k).slice(0, 7));
  const tot = months.map((m) => monthTotals(a.txs, m));
  const inc = tot.reduce((s, t) => s + t.income, 0) / 3,
    exp = tot.reduce((s, t) => s + t.expense, 0) / 3,
    inv = tot.reduce((s, t) => s + t.invested, 0) / 3;
  const rate = inc ? (inc - exp) / inc : 0;
  const cover = exp ? a.efSaved / exp : 0;
  const emi = a.loans.reduce((s, l) => s + (l.status === 'Paid off' ? 0 : l.emi), 0);
  const dti = inc ? emi / inc : 0;
  const parts: HealthPart[] = [
    {
      key: 'save',
      label: 'Savings rate',
      weight: 25,
      score: clamp(rate / Math.max(0.01, a.cfg.saveRate)),
      detail: `${(rate * 100).toFixed(0)}% vs ${(a.cfg.saveRate * 100).toFixed(0)}% target`,
    },
    {
      key: 'ef',
      label: 'Emergency fund',
      weight: 25,
      score: clamp(cover / Math.max(1, a.cfg.efMonths)),
      detail: `${cover.toFixed(1)} of ${a.cfg.efMonths} months covered`,
    },
    {
      key: 'debt',
      label: 'Debt load',
      weight: 20,
      score: emi === 0 ? 1 : clamp(1 - Math.max(0, dti - 0.2) / 0.3),
      detail: emi === 0 ? 'No EMIs' : `EMIs are ${(dti * 100).toFixed(0)}% of income (aim under 20%)`,
    },
    {
      key: 'budget',
      label: 'Budget discipline',
      weight: 15,
      score: clamp(a.budgetUsed),
      detail: `${(a.budgetUsed * 100).toFixed(0)}% of categories within budget this month`,
    },
    {
      key: 'invest',
      label: 'Investing habit',
      weight: 15,
      score: clamp((inc ? inv / inc : 0) / 0.1),
      detail: `${(inc ? (inv / inc) * 100 : 0).toFixed(0)}% of income invested (aim 10%)`,
    },
  ];
  const score = Math.round(parts.reduce((s, p) => s + p.score * p.weight, 0));
  const worst = [...parts]
    .sort((x, y) => x.score * x.weight - y.score * y.weight)
    .reverse()
    .sort((x, y) => (1 - y.score) * y.weight - (1 - x.score) * x.weight)[0]!;
  const tips: Record<string, string> = {
    save: 'Raise your savings rate: trim the largest discretionary category first.',
    ef: 'Top up your emergency fund until it covers your target months of spending.',
    debt: 'Consider extra EMI payments on the highest-rate loan.',
    budget: 'Review the categories flagged Warning/EXCEEDED and reset realistic budgets.',
    invest: 'Automate a monthly DPS or investment transfer right after salary.',
  };
  return { score, parts, tip: tips[worst.key]! };
}

export interface Anomaly {
  tx: Transaction;
  reason: string;
}
export function anomalies(txs: Transaction[], rules: KeywordRule[], today: string): Anomaly[] {
  const recentFrom = addDays(today, -30),
    histFrom = addDays(today, -210);
  const hist = new Map<string, number[]>();
  for (const t of txs)
    if (t.type === 'Expense' && t.date >= histFrom && t.date < recentFrom) {
      const c = resolveCategory(t, rules);
      (hist.get(c) ?? hist.set(c, []).get(c)!).push(t.amount);
    }
  const out: Anomaly[] = [];
  for (const t of txs)
    if (t.type === 'Expense' && t.date >= recentFrom && t.date <= today) {
      const c = resolveCategory(t, rules),
        h = hist.get(c);
      if (!h || h.length < 5) continue;
      const med = median(h),
        mad = median(h.map((x) => Math.abs(x - med)));
      if (t.amount > 2.5 * med && t.amount > med + 3 * mad)
        out.push({ tx: t, reason: `${(t.amount / med).toFixed(1)}x your usual ${c} spend` });
    }
  return out.sort((a, b) => b.tx.amount - a.tx.amount).slice(0, 8);
}
export function duplicates(txs: Transaction[]): Transaction[][] {
  const m = new Map<string, Transaction[]>();
  for (const t of txs) {
    const k = [t.date, t.type, t.account, t.amount, t.note.trim().toLowerCase()].join('|');
    (m.get(k) ?? m.set(k, []).get(k)!).push(t);
  }
  return [...m.values()].filter((g) => g.length > 1);
}

/** What-if: extra monthly saving -> months saved on a goal. */
export function whatIfGoal(
  g: Goal,
  extraMonthly: number,
  today: string,
): { monthsNow: number | null; monthsWith: number | null } {
  const remaining = Math.max(0, g.target - g.saved);
  const f = (rate: number) => (rate > 0 ? Math.ceil(remaining / rate) : null);
  void today;
  void monthKey;
  return { monthsNow: f(g.monthlyPlan), monthsWith: f(g.monthlyPlan + extraMonthly) };
}
