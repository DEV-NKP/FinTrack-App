import { addMonths, daysBetween, parseIso, toIso } from '@/lib/dates';
import { Transaction } from '@/types';
import { InvestmentLink } from '@/types';
import type { InvestmentView } from './investments';
import { expectedPayout, linkKey, PayoutDue } from './investmentLinks';
import type { LoanView } from './loans';
import { occurrences, RecurringView } from './recurring';
import type { DueItem } from './schedules';

/**
 * 90-day cash-flow forecast: starting from the cash & bank you have today, it adds every known payment (salary, bills,
 * subscriptions, EMIs, goal savings, DPS instalments, FDR payouts, dues you have not confirmed yet) and a daily allowance for
 * everyday spending learned from your own history. Two lines are produced:
 *  - expected: everything arrives as planned and spending stays as usual;
 *  - cautious: everyday spending 25% higher and uncertain money (FDR payouts) does not arrive.
 * The warning date is the first day the cautious line falls under your safety buffer. PURE and tested.
 */
export type CashKind = 'income' | 'bill' | 'emi' | 'goal' | 'dps' | 'maturity' | 'due';
export interface CashEvent {
  date: string;
  label: string;
  /** Positive = money in, negative = money out. */
  amount: number;
  kind: CashKind;
  /** false = may not arrive on time (an FDR payout). The cautious line leaves these out. */
  certain: boolean;
}
export interface CashPoint {
  date: string;
  expected: number;
  cautious: number;
}
export interface CashWarning {
  level: 'none' | 'low' | 'negative';
  /** First day the line goes under the buffer (or under zero). */
  date: string | null;
  /** How far under the buffer it ends up at its lowest. */
  shortfall: number;
}
export interface CashForecast {
  today: string;
  days: number;
  startBalance: number;
  buffer: number;
  points: CashPoint[];
  events: CashEvent[];
  /** Everyday spending per day (outside bills and instalments), from the last 90 days. */
  dailyFlex: number;
  lowestExpected: { date: string; balance: number };
  lowestCautious: { date: string; balance: number };
  warningExpected: CashWarning;
  warningCautious: CashWarning;
  endExpected: number;
  endCautious: number;
  /** Money in and out per calendar month inside the window. */
  monthly: { month: string; income: number; outflow: number }[];
  /** Highest everyday spending per day that still keeps the cautious line above the buffer (null = no limit needed). */
  safeDailySpend: number | null;
}

export interface CashInput {
  today: string;
  days?: number;
  startBalance: number;
  /** Lowest balance you want to keep (rent buffer, emergency cash). */
  buffer: number;
  txs: Transaction[];
  recurring: RecurringView[];
  loans: LoanView[];
  investments: InvestmentView[];
  links: Record<string, InvestmentLink>;
  /** Goal and bill payments of the payment plans: dues, automatic ones and future ones. */
  scheduled: DueItem[];
  /** Matured investments waiting for "Received". */
  payoutDues: PayoutDue[];
}

const DAY = 86_400_000;
const addDays = (iso: string, n: number): string => toIso(new Date(parseIso(iso).getTime() + n * DAY));
const CAUTIOUS_SPEND = 1.25;

/** Average everyday spending per day, leaving out recurring bills, instalments and EMIs (they are added as events). */
export function flexibleDailySpend(txs: Transaction[], recurring: RecurringView[], today: string): number {
  const from = addDays(today, -90);
  const scheduledCategories = new Set(
    recurring
      .filter((r) => r.type === 'Expense')
      .map((r) => r.category)
      .filter(Boolean),
  );
  const recurringNames = recurring.filter((r) => r.type === 'Expense').map((r) => r.name.toLowerCase());
  let first = today;
  let total = 0;
  for (const t of txs) {
    if (t.date <= from || t.date > today) continue;
    if (t.date < first) first = t.date;
    if (t.type !== 'Expense') continue;
    if (t.id.startsWith('auto:rec:') || t.id.startsWith('auto:dps:')) continue;
    if (scheduledCategories.has(t.category) || t.category === 'Loan EMI') continue;
    if (recurringNames.some((n) => n && t.note.toLowerCase().includes(n))) continue;
    total += t.amount;
  }
  // A new user has little history: use the days they actually have (at least two weeks) so the average is not diluted.
  const span = Math.min(90, Math.max(14, daysBetween(first, today) + 1));
  return total / span;
}

export function buildCashForecast(input: CashInput): CashForecast {
  const days = input.days ?? 90;
  const { today } = input;
  const end = addDays(today, days);
  const events: CashEvent[] = [];
  const push = (e: CashEvent) => {
    if (e.amount !== 0) events.push(e);
  };

  // Payments of payment plans. Past-dated ones that are not confirmed yet will be paid "now".
  const scheduledKeys = new Set<string>();
  for (const s of input.scheduled) {
    const date = s.date < today ? today : s.date;
    if (date > end) continue;
    scheduledKeys.add(`${s.name.toLowerCase()}@${date}`);
    scheduledKeys.add(`${s.name.toLowerCase()}@${s.date}`);
    if (s.kind === 'goal') {
      // Saving into another account of yours does not change how much you have in total.
      if (s.tx.type === 'Transfer') continue;
      push({ date, label: `Goal: ${s.name}`, amount: -s.amount, kind: 'goal', certain: true });
    } else {
      const incoming = s.tx.type === 'Income';
      push({
        date,
        label: s.name,
        amount: incoming ? s.amount : -s.amount,
        kind: s.date < today ? 'due' : incoming ? 'income' : 'bill',
        certain: true,
      });
    }
  }

  // Recurring salary, bills and subscriptions (those already covered by a plan above are not counted twice).
  const paidToday = (name: string, amount: number) =>
    input.txs.some(
      (t) =>
        t.date === today &&
        t.note.toLowerCase().includes(name.toLowerCase()) &&
        Math.abs(t.amount - amount) < 1,
    );
  const hasLoans = input.loans.length > 0;
  for (const r of input.recurring) {
    if (hasLoans && r.category === 'Loan EMI') continue;
    for (const date of occurrences(r, today, end)) {
      if (scheduledKeys.has(`${r.name.toLowerCase()}@${date}`)) continue;
      if (date === today && paidToday(r.name, r.amount)) continue;
      const incoming = r.type === 'Income';
      push({
        date,
        label: r.name,
        amount: incoming ? r.amount : -r.amount,
        kind: incoming ? 'income' : 'bill',
        certain: true,
      });
    }
  }

  // Loan EMIs.
  for (const l of input.loans) {
    if (!l.nextDue) continue;
    for (let k = 0; k < 24; k++) {
      const date = addMonths(l.nextDue, k);
      if (date > end || l.paid + k + 1 > l.tenureMonths) break;
      push({ date, label: `${l.name} EMI`, amount: -l.emi, kind: 'emi', certain: true });
    }
  }

  // Investments: DPS instalments go out; FDR payouts come in (uncertain).
  for (const v of input.investments) {
    if (v.status !== 'Active') continue;
    if (v.method === 'DPS') {
      for (let k = 0; k < v.tenureMonths; k++) {
        const date = addMonths(v.start, k);
        if (date <= today) continue;
        if (date > end) break;
        push({ date, label: `${v.name} instalment`, amount: -v.amount, kind: 'dps', certain: true });
      }
    }
    if (v.maturity > today && v.maturity <= end) {
      const pay = expectedPayout(v, input.links[linkKey(v)]);
      push({
        date: v.maturity,
        label: `${v.name} matures`,
        amount: pay.toBank,
        kind: 'maturity',
        certain: false,
      });
    }
  }
  for (const p of input.payoutDues)
    push({
      date: today,
      label: `${p.label} payout`,
      amount: p.expectedCash,
      kind: 'maturity',
      certain: false,
    });

  events.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));

  // Day by day.
  const dailyFlex = flexibleDailySpend(input.txs, input.recurring, today);
  const byDate = new Map<string, { all: number; certain: number }>();
  for (const e of events) {
    const x = byDate.get(e.date) ?? { all: 0, certain: 0 };
    x.all += e.amount;
    if (e.certain) x.certain += e.amount;
    byDate.set(e.date, x);
  }
  const points: CashPoint[] = [];
  let expected = input.startBalance;
  let cautious = input.startBalance;
  for (let i = 0; i <= days; i++) {
    const date = addDays(today, i);
    if (i > 0) {
      expected -= dailyFlex;
      cautious -= dailyFlex * CAUTIOUS_SPEND;
    }
    const ev = byDate.get(date);
    expected += ev?.all ?? 0;
    cautious += ev?.certain ?? 0;
    points.push({ date, expected, cautious });
  }

  const lowest = (key: 'expected' | 'cautious') =>
    points.reduce((m, p) => (p[key] < m.balance ? { date: p.date, balance: p[key] } : m), {
      date: points[0]!.date,
      balance: points[0]![key],
    });
  const warn = (key: 'expected' | 'cautious'): CashWarning => {
    const neg = points.find((p) => p[key] < 0);
    const low = points.find((p) => p[key] < input.buffer);
    const lo = lowest(key);
    if (neg) return { level: 'negative', date: neg.date, shortfall: Math.max(0, input.buffer - lo.balance) };
    if (low && input.buffer > 0)
      return { level: 'low', date: low.date, shortfall: Math.max(0, input.buffer - lo.balance) };
    return { level: 'none', date: null, shortfall: 0 };
  };

  // How much everyday spending per day keeps the cautious line above the buffer? Solve directly per day.
  let safeDailySpend: number | null = null;
  {
    const cumulative: number[] = [];
    let run = input.startBalance;
    for (let i = 0; i <= days; i++) {
      run += byDate.get(addDays(today, i))?.certain ?? 0;
      cumulative.push(run);
    }
    let limit = Infinity;
    for (let i = 1; i <= days; i++) limit = Math.min(limit, (cumulative[i]! - input.buffer) / i);
    if (Number.isFinite(limit) && limit < dailyFlex * CAUTIOUS_SPEND) safeDailySpend = Math.max(0, limit);
  }

  const monthly = new Map<string, { income: number; outflow: number }>();
  for (const e of events) {
    const m = monthly.get(e.date.slice(0, 7)) ?? { income: 0, outflow: 0 };
    if (e.amount > 0) m.income += e.amount;
    else m.outflow += -e.amount;
    monthly.set(e.date.slice(0, 7), m);
  }

  return {
    today,
    days,
    startBalance: input.startBalance,
    buffer: input.buffer,
    points,
    events,
    dailyFlex,
    lowestExpected: lowest('expected'),
    lowestCautious: lowest('cautious'),
    warningExpected: warn('expected'),
    warningCautious: warn('cautious'),
    endExpected: expected,
    endCautious: cautious,
    monthly: [...monthly.entries()].map(([month, v]) => ({ month, ...v })),
    safeDailySpend,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Investment suggestions
// ---------------------------------------------------------------------------------------------------------------------

export interface Suggestion {
  id: string;
  kind: 'warning' | 'emergency' | 'invest' | 'dps' | 'maturity' | 'idle';
  title: string;
  body: string;
  /** Main amount the suggestion talks about. */
  amount?: number;
}
export interface SuggestInput {
  forecast: CashForecast;
  txs: Transaction[];
  investments: InvestmentView[];
  links: Record<string, InvestmentLink>;
  payoutDues: PayoutDue[];
  emergencyFundSaved: number;
  /** Months of expenses you want in the emergency fund. */
  emergencyMonths: number;
  /** Yearly rate used for projections when you have no FDR of your own to learn from. */
  assumedRate: number;
  fmt: (n: number) => string;
}

const floorTo = (n: number, step: number) => Math.floor(n / step) * step;

/** Average income and spending per month over the last three complete months. */
export function monthlyAverages(
  txs: Transaction[],
  today: string,
): { income: number; expense: number; months: number } {
  const first = `${addMonths(`${today.slice(0, 7)}-01`, -3)}`;
  const last = `${today.slice(0, 7)}-01`;
  let income = 0;
  let expense = 0;
  const seen = new Set<string>();
  for (const t of txs) {
    if (t.date < first || t.date >= last) continue;
    seen.add(t.date.slice(0, 7));
    if (t.type === 'Income') income += t.amount;
    else if (t.type === 'Expense') expense += t.amount;
  }
  const months = Math.max(1, seen.size);
  return { income: income / months, expense: expense / months, months: seen.size };
}

/** Rule-based ideas for the spare money the forecast shows. Educational only: it never moves money and is not financial advice. */
export function suggestInvestments(i: SuggestInput): Suggestion[] {
  const f = i.forecast;
  const out: Suggestion[] = [];
  const avg = monthlyAverages(i.txs, f.today);
  const m = i.fmt;

  // 0) A shortfall comes first: nothing else makes sense while cash is running out.
  if (f.warningCautious.level !== 'none') {
    out.push({
      id: 'warn',
      kind: 'warning',
      title: 'Keep cash for the dip ahead',
      body: `Your cash may fall ${f.warningCautious.level === 'negative' ? 'below zero' : `under ${m(f.buffer)}`} around ${f.warningCautious.date}. Hold off on new investments until that passes${f.safeDailySpend !== null ? `, and keep everyday spending near ${m(f.safeDailySpend)} a day` : ''}.`,
      amount: f.warningCautious.shortfall,
    });
    return out;
  }

  // Money that stays free in the worst case of the next 90 days.
  const spare = Math.max(0, f.lowestCautious.balance - f.buffer);
  const monthlyNeed = avg.expense;

  // 1) Emergency fund first.
  const target = monthlyNeed * i.emergencyMonths;
  const gap = Math.max(0, target - i.emergencyFundSaved);
  let left = spare;
  if (monthlyNeed > 0 && gap > 0 && spare >= 1000) {
    const topUp = floorTo(Math.min(gap, spare), 1000);
    if (topUp > 0) {
      out.push({
        id: 'emergency',
        kind: 'emergency',
        title: 'Build your emergency fund first',
        body: `Your goal is ${i.emergencyMonths} months of spending (${m(target)}); you have ${m(i.emergencyFundSaved)}. You can move ${m(topUp)} now and still stay above your buffer for the next 90 days.`,
        amount: topUp,
      });
      left -= topUp;
    }
  }

  // 2) A lump sum into an FDR, using the rate of your own FDRs when you have any.
  const fdrs = i.investments.filter((v) => v.status === 'Active' && v.method !== 'DPS');
  const rate = fdrs.length
    ? fdrs.reduce((s, v) => s + v.rate * v.amount, 0) /
      Math.max(
        1,
        fdrs.reduce((s, v) => s + v.amount, 0),
      )
    : i.assumedRate;
  const tax = fdrs.length
    ? fdrs.reduce((s, v) => s + v.taxRate * v.amount, 0) /
      Math.max(
        1,
        fdrs.reduce((s, v) => s + v.amount, 0),
      )
    : 0.1;
  const lump = floorTo(left, 5000);
  if (lump >= 5000) {
    const net = lump * rate * (1 - tax);
    out.push({
      id: 'invest',
      kind: 'invest',
      title: `You could invest ${m(lump)}`,
      body: `This money is not needed for bills, EMIs or goals in the next 90 days, even in the cautious case. A 12-month deposit at ${(rate * 100).toFixed(1)}%${fdrs.length ? ' (the average of your own FDRs)' : ' (an assumed rate - change it below)'} would earn about ${m(net)} after ${(tax * 100).toFixed(0)}% tax. Compare offers from banks before you decide.`,
      amount: lump,
    });
  }

  // 3) A monthly DPS from what you usually have left over.
  const surplus = avg.months ? avg.income - avg.expense : 0;
  const hasDps = i.investments.some((v) => v.status === 'Active' && v.method === 'DPS');
  const dps = floorTo(surplus * 0.5, 500);
  if (!hasDps && surplus > 0 && dps >= 500) {
    out.push({
      id: 'dps',
      kind: 'dps',
      title: `Start a monthly DPS of ${m(dps)}`,
      body: `Over the last ${avg.months} month${avg.months === 1 ? '' : 's'} you kept about ${m(surplus)} a month. Putting half of it into a DPS builds savings automatically without touching your spending.`,
      amount: dps,
    });
  }

  // 4) Investments maturing soon: renew, or keep the cash?
  const maturing = [
    ...i.payoutDues.map((p) => ({ name: p.label, date: p.maturity, amount: p.expectedCash })),
    ...f.events
      .filter((e) => e.kind === 'maturity' && e.date > f.today)
      .map((e) => ({ name: e.label.replace(/ matures$/, ''), date: e.date, amount: e.amount })),
  ];
  for (const x of maturing.slice(0, 3)) {
    // Would the cautious line stay above the buffer without this money?
    const lowestWithout = f.points
      .filter((p) => p.date >= x.date)
      .reduce((mn, p) => Math.min(mn, p.cautious), Infinity);
    const safe = lowestWithout - 0 >= f.buffer;
    out.push({
      id: `maturity:${x.name}:${x.date}`,
      kind: 'maturity',
      title: `${x.name} pays out ${m(x.amount)} on ${x.date}`,
      body: safe
        ? 'Your cash stays comfortable without this money, so you can renew or reinvest it. Renewing with the interest added grows the next deposit.'
        : 'You may need this money for the coming bills, so keep it in the bank until you are sure.',
      amount: x.amount,
    });
  }

  // 5) Idle cash: far more than a month of needs sitting in the bank.
  const next30 = f.points[Math.min(30, f.points.length - 1)]!;
  const idle = Math.max(0, Math.min(f.startBalance, next30.cautious) - f.buffer - monthlyNeed);
  if (idle >= 10_000 && !out.some((s) => s.id === 'invest')) {
    out.push({
      id: 'idle',
      kind: 'idle',
      title: `${m(floorTo(idle, 1000))} is sitting idle`,
      body: 'It is more than a month of spending plus your buffer. A savings account or a short deposit would earn something while you keep it reachable.',
      amount: floorTo(idle, 1000),
    });
  }
  return out;
}
