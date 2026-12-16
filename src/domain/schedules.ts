import { addMonths, daysBetween, monthsBetween, parseIso, toIso } from '@/lib/dates';
import { Goal, NewTransaction, RecurringItem, SchedulePlan } from '@/types';
import { occurrences } from './recurring';
import { autoId } from './sources';

/**
 * Payment plans for savings goals and for recurring bills / subscriptions / salary.
 *
 * PURE: given the data and today's date it says which payments are due (waiting for the Paid button), which are recorded
 * automatically, and which are coming up. A payment is identified by `auto:<kind>:<sourceId>:<date>`, so paying, skipping or
 * deleting one can never make another appear, and nothing is ever created for a date before the plan started.
 */

export const goalKey = (name: string): string => `goal:${name.trim().toLowerCase()}`;
export const billKey = (name: string): string => `bill:${name.trim().toLowerCase()}`;

export const defaultGoalPlan = (sourceId: string, startFrom: string): SchedulePlan => ({
  sourceId,
  confirm: true,
  notify: true,
  account: '',
  toAccount: '',
  amount: 0,
  mode: 'monthly',
  startFrom,
  suppressed: [],
});

/** Monthly amount needed to reach `target` by `targetDate`, paying on `startFrom` and every month until then. */
export function byDateAmount(target: number, saved: number, startFrom: string, targetDate: string): number {
  if (!targetDate || targetDate < startFrom) return Math.max(0, target - saved);
  const payments = monthsBetween(startFrom, targetDate) + 1;
  return Math.ceil(Math.max(0, target - saved) / payments);
}

export interface DueItem {
  /** Id of the transaction this payment becomes. */
  id: string;
  kind: 'goal' | 'bill' | 'dps';
  sourceId: string;
  /** `goal:<name>` or `bill:<name>`: where the plan is stored. */
  planKey: string;
  name: string;
  date: string;
  amount: number;
  /** Button wording: Pay a bill, Receive salary, Save for a goal. */
  verb: 'Pay' | 'Receive' | 'Save';
  tx: NewTransaction;
  /** The real amount differs each time (salary, interest, a bill): ask for it, and the date, when confirming. */
  askAmount: boolean;
  /** Goals only: row to update so "saved so far" grows with each payment. */
  goal?: Goal;
}

export type ScheduleStep =
  { kind: 'tx'; tx: NewTransaction } | { kind: 'goalSaved'; goal: Goal; add: number };

export interface ScheduleResult {
  /** Payments the user must confirm (date reached, not yet paid). */
  dues: DueItem[];
  /** Payments that need no confirmation: the app records them itself. */
  autos: DueItem[];
  /** Payments that need confirmation and are not due yet. */
  upcoming: DueItem[];
  /** Every payment dated after today within the horizon, confirmation or not (for the cash-flow forecast). */
  future: DueItem[];
  /** Goals that reached their target and have not been celebrated yet. */
  completed: { goal: Goal; planKey: string }[];
  /** What the app does by itself right now. */
  autoSteps: ScheduleStep[];
}

export interface ScheduleInput {
  goals: Goal[];
  recurring: RecurringItem[];
  plans: Record<string, SchedulePlan>;
  /** Ids of transactions that already exist (paid). */
  txIds: Set<string>;
  today: string;
  accounts: string[];
  /** Used when a plan or item names an account that no longer exists. */
  fallbackAccount: string;
  /** How far ahead "upcoming" looks. */
  horizonDays?: number;
}

const addDays = (iso: string, n: number): string => toIso(new Date(parseIso(iso).getTime() + n * 86_400_000));
const MAX_PAYMENTS = 600;

export function planSchedules(input: ScheduleInput): ScheduleResult {
  const { today, plans, txIds, accounts } = input;
  const until = addDays(today, input.horizonDays ?? 60);
  const result: ScheduleResult = {
    dues: [],
    autos: [],
    upcoming: [],
    future: [],
    completed: [],
    autoSteps: [],
  };
  const pick = (name: string): string => (accounts.includes(name) ? name : input.fallbackAccount);

  const sort = (a: DueItem, b: DueItem) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name);
  const place = (item: DueItem, plan: SchedulePlan) => {
    if (item.date > today) {
      result.future.push(item);
      if (plan.confirm) result.upcoming.push(item);
      return;
    }
    (plan.confirm ? result.dues : result.autos).push(item);
  };

  // ---- Savings goals: a fixed amount each month until the target is reached.
  for (const goal of input.goals) {
    const key = goalKey(goal.name);
    const plan = plans[key];
    if (!plan || plan.amount <= 0) continue;
    if (goal.target > 0 && goal.saved >= goal.target && !plan.celebrated)
      result.completed.push({ goal, planKey: key });

    const blocked = new Set(plan.suppressed);
    const from = pick(plan.account);
    if (!from) continue;
    const to =
      plan.toAccount && plan.toAccount !== from && accounts.includes(plan.toAccount) ? plan.toAccount : '';
    let remaining = Math.max(0, goal.target - goal.saved);

    for (let k = 0; k < MAX_PAYMENTS; k++) {
      const date = addMonths(plan.startFrom, k);
      if (date > until) break;
      if (plan.mode === 'byDate' && goal.targetDate && date > goal.targetDate) break;
      const id = autoId('goal', plan.sourceId, date);
      if (txIds.has(id) || blocked.has(id)) continue; // already paid, or skipped / deleted by the user
      const amount = Math.min(plan.amount, remaining);
      if (amount <= 0) break; // target reached
      remaining -= amount;
      const tx: NewTransaction = {
        id,
        date,
        type: to ? 'Transfer' : 'Investment',
        account: from,
        toAccount: to,
        category: '',
        amount,
        payment: '',
        note: `Goal saving: ${goal.name}`,
      };
      place(
        {
          id,
          kind: 'goal',
          sourceId: plan.sourceId,
          planKey: key,
          name: goal.name,
          date,
          amount,
          verb: 'Save',
          tx,
          askAmount: plan.askAmount ?? false,
          goal,
        },
        plan,
      );
    }
  }

  // ---- Recurring bills, subscriptions and salary.
  for (const item of input.recurring) {
    const key = billKey(item.name);
    const plan = plans[key];
    if (!plan || item.amount <= 0 || !item.cycleDate) continue;
    const account = pick(item.account);
    if (!account) continue;
    const blocked = new Set(plan.suppressed);
    for (const date of occurrences(item, plan.startFrom, until, MAX_PAYMENTS)) {
      const id = autoId('rec', plan.sourceId, date);
      if (txIds.has(id) || blocked.has(id)) continue;
      const tx: NewTransaction = {
        id,
        date,
        type: item.type,
        account,
        toAccount: '',
        category: item.category,
        amount: item.amount,
        payment: '',
        note: `${item.name} (${plan.confirm ? 'paid' : 'auto'})`,
      };
      place(
        {
          id,
          kind: 'bill',
          sourceId: plan.sourceId,
          planKey: key,
          name: item.name,
          date,
          amount: item.amount,
          verb: item.type === 'Income' ? 'Receive' : 'Pay',
          tx,
          askAmount: plan.askAmount ?? item.type === 'Income',
        },
        plan,
      );
    }
  }

  result.future.sort(sort);
  result.dues.sort(sort);
  result.upcoming.sort(sort);
  result.autos.sort(sort);

  // What the app does by itself: record each automatic payment, then raise each goal's "saved so far" once.
  const goalTotals = new Map<string, { goal: Goal; add: number }>();
  for (const item of result.autos) {
    result.autoSteps.push({ kind: 'tx', tx: item.tx });
    if (item.goal) {
      const t = goalTotals.get(item.goal.name) ?? { goal: item.goal, add: 0 };
      t.add += item.amount;
      goalTotals.set(item.goal.name, t);
    }
  }
  for (const t of goalTotals.values()) result.autoSteps.push({ kind: 'goalSaved', goal: t.goal, add: t.add });
  return result;
}

/** Days until a due item (negative = overdue). */
export const daysUntil = (item: Pick<DueItem, 'date'>, today: string): number =>
  daysBetween(today, item.date);
