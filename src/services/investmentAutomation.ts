import * as Notifications from 'expo-notifications';
import { linkKey, PayoutDue, planInvestmentAutomation, settlement, Step } from '@/domain/investmentLinks';
import { duplicateRows } from '@/domain/dedupe';
import { ScheduleStep } from '@/domain/schedules';
import { money, FormatPrefs } from '@/lib/format';
import type { Derived } from '@/state/buildDerived';
import { NewTransaction } from '@/types';
import { ensurePermission } from './alertRunner';
import { SheetRepository } from './sheet/repository';

/** Everything the app can do by itself: bank entries for investments, goal savings and bills that need no confirmation. */
/** `dedupe`: remove extra copies of an automatic entry (rows to clear). */
export type AutoStep = Step | ScheduleStep | { kind: 'dedupe'; id: string; remove: number[] };

/** What running the automation did, so the caller can refresh screens and tell the user. */
export interface AutomationResult {
  changed: boolean;
  messages: string[];
}

/** Income category that interest is filed under, if the Sheet has one. */
const interestCategory = (d: Derived): string =>
  d.data.categories.find((c) => c.type === 'Income' && c.name === 'Investment Returns')?.name ?? '';

/** Expense category for a payout that came in lower than the money put in. */
const feeCategory = (d: Derived): string =>
  d.data.categories.find((c) => c.type === 'Expense' && c.name === 'Bank Charges & Fees')?.name ?? '';

/**
 * The steps for a matured investment once the user typed what the bank paid (`received` = cash that reached the bank; for a
 * renewing investment it is just the interest). The transactions are dated `date`, usually the day the money arrived.
 */
export function payoutSteps(due: PayoutDue, received: number, date: string, d: Derived): Step[] {
  const result = settlement({
    investment: due.investment,
    link: due.link,
    sourceId: due.sourceId,
    bank: due.bank,
    label: due.label,
    maturity: due.maturity,
    date,
    principalBack: due.principalBack,
    interest: due.renews ? received : received - due.principalBack,
    renews: due.renews,
    interestCategory: interestCategory(d),
    feeCategory: feeCategory(d),
    auto: false,
  });
  const steps: Step[] = result.txs.map((tx) => ({ kind: 'tx', tx }));
  steps.push(
    result.next
      ? {
          kind: 'renew',
          oldKey: due.key,
          investment: result.next.investment,
          row: due.row,
          link: result.next.link,
        }
      : { kind: 'close', row: due.row, key: due.key },
  );
  return steps;
}

/** The steps that are due right now (nothing is changed yet). */
export function dueSteps(d: Derived, fmt: FormatPrefs): AutoStep[] {
  const investments = planInvestmentAutomation({
    investments: d.data.investments,
    links: d.links,
    txs: d.txs,
    today: d.today,
    accounts: d.data.accounts.map((a) => a.name),
    fallbackAccount: d.fallbackAccount,
    interestCategory: interestCategory(d),
    feeCategory: feeCategory(d),
    fmt: (n) => money(n, { ...fmt, hideAmounts: false, decimals: 0 }),
  });
  const duplicates = duplicateRows(d.txs).map((x): AutoStep => ({
    kind: 'dedupe',
    id: x.id,
    remove: x.remove,
  }));
  return [...investments, ...d.schedule.autoSteps, ...duplicates];
}

/** A short text that identifies a step, used to stop a step that keeps failing from being retried forever. */
export function stepSignature(x: AutoStep): string {
  if (x.kind === 'tx') return x.tx.id;
  if (x.kind === 'dedupe') return `dedupe:${x.id}`;
  if (x.kind === 'goalSaved') return `goalSaved:${x.goal.row}:${x.add}`;
  return `${x.kind}:${'row' in x ? x.row : x.key}`;
}

/**
 * Carries out the due steps: bank transactions first (through the offline queue), then the investment row or goal.
 * Safe to run again after a failure - every transaction has a fixed id and rows are only changed once.
 */
export async function runInvestmentAutomation(
  steps: AutoStep[],
  repo: SheetRepository,
  addTransaction: (tx: NewTransaction) => Promise<void>,
  /** When given, a run of new entries is saved together (one request instead of several per entry). */
  addMany?: (txs: NewTransaction[]) => Promise<void>,
): Promise<AutomationResult> {
  const messages: string[] = [];
  let waiting: NewTransaction[] = [];
  const saveWaiting = async () => {
    const txs = waiting;
    waiting = [];
    if (!txs.length) return;
    if (addMany) await addMany(txs);
    else for (const tx of txs) await addTransaction(tx);
  };
  for (const step of steps) {
    if (step.kind === 'tx') {
      waiting.push(step.tx);
      const message = 'message' in step ? step.message : undefined;
      if (message && !messages.includes(message)) messages.push(message);
      continue;
    }
    await saveWaiting(); // the entries come first, then the row / goal they belong to
    if (step.kind === 'dedupe') {
      for (const row of step.remove) await repo.transactions.remove(row, { force: true });
    } else if (step.kind === 'goalSaved') {
      const { row: _row, ...goal } = step.goal;
      await repo.goals.update(step.goal.row, { ...goal, saved: step.goal.saved + step.add });
    } else if (step.kind === 'renew') {
      await repo.investments.update(step.row, step.investment);
      await repo.saveInvestmentLink(step.oldKey, null);
      await repo.saveInvestmentLink(linkKey(step.investment), step.link);
    } else if (step.kind === 'close') {
      await repo.investments.remove(step.row);
      await repo.saveInvestmentLink(step.key, null);
    } else {
      await repo.saveInvestmentLink(step.key, step.link);
    }
  }
  await saveWaiting();
  return { changed: steps.length > 0, messages };
}

/** Phone notification for money the app just moved. Quietly does nothing if notifications are not allowed. */
export async function notifyPayouts(messages: string[]): Promise<void> {
  if (!messages.length || !(await ensurePermission(false))) return;
  for (const body of messages)
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Investment payout', body, data: { route: '/' } },
      trigger: null,
    });
}

/**
 * Adds a transaction unless one with the same id is already in the Sheet (checked by reading just the Entry ID column).
 * Used where the offline queue is not involved, for example the background job.
 */
export async function addIfAbsent(repo: SheetRepository, tx: NewTransaction): Promise<void> {
  const rows = await repo.transactions.keyRows(11);
  if (!rows.has(tx.id)) await repo.addTransaction(tx);
}
