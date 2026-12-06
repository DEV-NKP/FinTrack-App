import { addMonths, daysBetween, monthKey, parseIso, toIso } from '@/lib/dates';
import { Transaction } from '@/types';
import { BudgetLine, GoalView } from './budget';
import { InvestmentView } from './investments';
import { LoanView } from './loans';
import { occurrences, RecurringView } from './recurring';

export type Trigger =
  | { kind: 'balance_below'; account: string; amount: number }
  | { kind: 'balance_above'; account: string; amount: number }
  | { kind: 'budget_percent'; category: string; percent: number }
  | { kind: 'spend_over'; category: string; amount: number; window: 'day' | 'week' | 'month' }
  | { kind: 'large_transaction'; amount: number }
  | { kind: 'savings_rate_below'; percent: number }
  | { kind: 'no_entry_days'; days: number }
  | { kind: 'goal_progress'; percent: number }
  | { kind: 'bill_due'; daysBefore: number }
  | { kind: 'loan_due'; daysBefore: number }
  | { kind: 'investment_maturity'; daysBefore: number }
  | { kind: 'daily_reminder'; hour: number; minute: number }
  | { kind: 'weekly_digest'; weekday: number; hour: number };
export interface AlertRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: Trigger;
}
export type TriggerKind = Trigger['kind'];

export const SCHEDULED_KINDS: TriggerKind[] = [
  'bill_due',
  'loan_due',
  'investment_maturity',
  'daily_reminder',
  'weekly_digest',
];
export const isScheduled = (k: TriggerKind): boolean => SCHEDULED_KINDS.includes(k);

export interface AlertCtx {
  today: string;
  txs: Transaction[];
  balances: Record<string, number>;
  totalBalance: number;
  budget: BudgetLine[];
  income: number;
  expense: number;
  recurring: RecurringView[];
  investments: InvestmentView[];
  loans: LoanView[];
  goals: GoalView[];
  fmt: (n: number) => string;
}
export interface Fired {
  ruleId: string;
  key: string;
  title: string;
  body: string;
}
export interface Scheduled {
  key: string;
  when: Date;
  title: string;
  body: string;
}

const addDays = (iso: string, n: number) => toIso(new Date(parseIso(iso).getTime() + n * 86_400_000));
const at = (iso: string, h: number, m = 0) => {
  const [y, mo, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, mo - 1, d, h, m, 0, 0);
};

/** Condition-based rules. A key is "true" while its condition holds; the caller notifies only for keys that were not true last time. */
export function evaluateConditions(rules: AlertRule[], c: AlertCtx): Fired[] {
  const out: Fired[] = [];
  const ym = monthKey(c.today);
  for (const r of rules) {
    if (!r.enabled) continue;
    const t = r.trigger;
    const push = (key: string, title: string, body: string) =>
      out.push({ ruleId: r.id, key: `${r.id}:${key}`, title, body });
    switch (t.kind) {
      case 'balance_below':
      case 'balance_above': {
        const bal = t.account ? c.balances[t.account] : c.totalBalance;
        if (bal === undefined) break;
        const label = t.account || 'Total balance';
        const below = t.kind === 'balance_below';
        if (below ? bal < t.amount : bal > t.amount)
          push(
            `${t.account}:${t.kind}`,
            `${label} is ${below ? 'low' : 'high'}`,
            `${label} is ${c.fmt(bal)} - ${below ? 'below' : 'above'} your ${c.fmt(t.amount)} alert.`,
          );
        break;
      }
      case 'budget_percent': {
        const lines = t.category ? c.budget.filter((b) => b.category === t.category) : [];
        const used = t.category
          ? (lines[0]?.used ?? 0)
          : (() => {
              const tb = c.budget.reduce((s, b) => s + b.budget, 0);
              return tb ? c.budget.reduce((s, b) => s + b.spent, 0) / tb : 0;
            })();
        if (used >= t.percent)
          push(
            `${t.category}:${ym}`,
            `${t.category || 'Monthly'} budget at ${Math.round(used * 100)}%`,
            `You have used ${Math.round(used * 100)}% of your ${t.category || 'overall'} budget this month.`,
          );
        break;
      }
      case 'spend_over': {
        const from = t.window === 'day' ? c.today : t.window === 'week' ? addDays(c.today, -6) : `${ym}-01`;
        const sum = c.txs
          .filter(
            (x) =>
              x.type === 'Expense' &&
              x.date >= from &&
              x.date <= c.today &&
              (!t.category || x.category === t.category),
          )
          .reduce((s, x) => s + x.amount, 0);
        if (sum >= t.amount)
          push(
            `${t.category}:${t.window}:${t.window === 'day' ? c.today : t.window === 'week' ? from : ym}`,
            'Spending alert',
            `You spent ${c.fmt(sum)}${t.category ? ` on ${t.category}` : ''} ${t.window === 'day' ? 'today' : t.window === 'week' ? 'in the last 7 days' : 'this month'} (limit ${c.fmt(t.amount)}).`,
          );
        break;
      }
      case 'large_transaction':
        for (const x of c.txs)
          if (x.type === 'Expense' && x.amount >= t.amount && x.date >= addDays(c.today, -3))
            push(
              x.id || String(x.row),
              'Large expense recorded',
              `${x.note || x.category || 'Expense'}: ${c.fmt(x.amount)}`,
            );
        break;
      case 'savings_rate_below':
        if (
          Number(c.today.slice(8, 10)) >= 10 &&
          c.income > 0 &&
          (c.income - c.expense) / c.income < t.percent
        )
          push(
            ym,
            'Savings rate is low',
            `You have saved ${Math.round(((c.income - c.expense) / c.income) * 100)}% of income this month (target ${Math.round(t.percent * 100)}%).`,
          );
        break;
      case 'no_entry_days': {
        const last = c.txs.reduce((m, x) => (x.date > m ? x.date : m), '');
        if (last && daysBetween(last, c.today) >= t.days)
          push(last, 'Time to log your spending', `No entries for ${daysBetween(last, c.today)} days.`);
        break;
      }
      case 'goal_progress':
        for (const g of c.goals)
          if (g.progress >= t.percent && g.target > 0)
            push(
              `${g.row}:${t.percent}`,
              `Goal reached ${Math.round(t.percent * 100)}%`,
              `${g.name}: ${Math.round(g.progress * 100)}% saved.`,
            );
        break;
      default:
        break;
    }
  }
  return out;
}

/** Date-based rules turned into concrete future notifications (rescheduled on every sync). */
export function buildSchedule(rules: AlertRule[], c: AlertCtx, now: Date, horizonDays = 21): Scheduled[] {
  const out: Scheduled[] = [];
  const to = addDays(c.today, horizonDays);
  const add = (key: string, when: Date, title: string, body: string) => {
    if (when.getTime() > now.getTime()) out.push({ key, when, title, body });
  };
  for (const r of rules) {
    if (!r.enabled) continue;
    const t = r.trigger;
    if (t.kind === 'daily_reminder')
      for (let i = 0; i <= 14; i++)
        add(
          `${r.id}:${addDays(c.today, i)}`,
          at(addDays(c.today, i), t.hour, t.minute),
          "Log today's spending",
          'A quick check-in keeps your money picture accurate.',
        );
    if (t.kind === 'weekly_digest')
      for (let i = 0; i <= 28; i++) {
        const d = addDays(c.today, i);
        if (parseIso(d).getUTCDay() === t.weekday)
          add(
            `${r.id}:${d}`,
            at(d, t.hour),
            'Your weekly money summary',
            `This month: spent ${c.fmt(c.expense)}, earned ${c.fmt(c.income)}.`,
          );
      }
    if (t.kind === 'bill_due')
      for (const b of c.recurring.filter((x) => x.type !== 'Income'))
        for (const d of occurrences(b, addDays(c.today, 0), addDays(to, t.daysBefore))) {
          const when = at(addDays(d, -t.daysBefore), 9);
          add(
            `${r.id}:${b.row}:${d}`,
            when,
            t.daysBefore
              ? `${b.name} due in ${t.daysBefore} day${t.daysBefore > 1 ? 's' : ''}`
              : `${b.name} is due today`,
            `${c.fmt(b.amount)} on ${d}.`,
          );
        }
    if (t.kind === 'loan_due')
      for (const l of c.loans)
        if (l.nextDue)
          for (let k = 0; k < 3; k++) {
            const d = addMonths(l.nextDue, k);
            if (l.paid + k + 1 > l.tenureMonths) break;
            add(
              `${r.id}:${l.row}:${d}`,
              at(addDays(d, -t.daysBefore), 9),
              `${l.name} EMI ${t.daysBefore ? `in ${t.daysBefore} days` : 'today'}`,
              `${c.fmt(l.emi)} due ${d}.`,
            );
          }
    if (t.kind === 'investment_maturity')
      for (const v of c.investments)
        if (v.alert !== 'Closed' && v.daysToMaturity !== null && v.daysToMaturity >= 0)
          add(
            `${r.id}:${v.row}:${v.maturity}`,
            at(addDays(v.maturity, -t.daysBefore), 9),
            `${v.name} matures ${t.daysBefore ? `in ${t.daysBefore} days` : 'today'}`,
            `Expected ${c.fmt(v.netMaturity)} after tax.`,
          );
  }
  return out.sort((a, b) => a.when.getTime() - b.when.getTime()).slice(0, 55); // OS limits pending notifications
}

export const STARTER_RULES: AlertRule[] = [
  {
    id: 'starter-bills',
    name: 'Bills due soon',
    enabled: true,
    trigger: { kind: 'bill_due', daysBefore: 2 },
  },
  { id: 'starter-emi', name: 'EMI reminder', enabled: true, trigger: { kind: 'loan_due', daysBefore: 3 } },
  {
    id: 'starter-maturity',
    name: 'Investment maturing',
    enabled: true,
    trigger: { kind: 'investment_maturity', daysBefore: 7 },
  },
  {
    id: 'starter-budget',
    name: 'Budget 80% used',
    enabled: true,
    trigger: { kind: 'budget_percent', category: '', percent: 0.8 },
  },
  {
    id: 'starter-low',
    name: 'Low total balance',
    enabled: false,
    trigger: { kind: 'balance_below', account: '', amount: 1000 },
  },
  {
    id: 'starter-daily',
    name: 'Daily reminder (8 pm)',
    enabled: false,
    trigger: { kind: 'daily_reminder', hour: 20, minute: 0 },
  },
  {
    id: 'starter-weekly',
    name: 'Weekly summary (Friday)',
    enabled: false,
    trigger: { kind: 'weekly_digest', weekday: 5, hour: 18 },
  },
];

export function describeTrigger(t: Trigger, fmt: (n: number) => string): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const hm = (h: number, m = 0) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
  switch (t.kind) {
    case 'balance_below':
      return `${t.account || 'Total balance'} goes below ${fmt(t.amount)}`;
    case 'balance_above':
      return `${t.account || 'Total balance'} goes above ${fmt(t.amount)}`;
    case 'budget_percent':
      return `${t.category || 'Overall'} budget reaches ${Math.round(t.percent * 100)}%`;
    case 'spend_over':
      return `Spending${t.category ? ` on ${t.category}` : ''} passes ${fmt(t.amount)} in a ${t.window}`;
    case 'large_transaction':
      return `A single expense is ${fmt(t.amount)} or more`;
    case 'savings_rate_below':
      return `Savings rate falls below ${Math.round(t.percent * 100)}%`;
    case 'no_entry_days':
      return `No entries for ${t.days} days`;
    case 'goal_progress':
      return `A goal reaches ${Math.round(t.percent * 100)}%`;
    case 'bill_due':
      return t.daysBefore ? `${t.daysBefore} day(s) before a bill is due` : 'On the day a bill is due';
    case 'loan_due':
      return t.daysBefore ? `${t.daysBefore} day(s) before an EMI is due` : 'On the day an EMI is due';
    case 'investment_maturity':
      return t.daysBefore
        ? `${t.daysBefore} day(s) before an investment matures`
        : 'On the day an investment matures';
    case 'daily_reminder':
      return `Every day at ${hm(t.hour, t.minute)}`;
    case 'weekly_digest':
      return `Every ${days[t.weekday]} at ${hm(t.hour)}`;
  }
}
