import * as Notifications from 'expo-notifications';
import { planInvestmentAutomation, Step } from '@/domain/investmentLinks';
import { money, FormatPrefs } from '@/lib/format';
import type { Derived } from '@/state/buildDerived';
import { NewTransaction } from '@/types';
import { ensurePermission } from './alertRunner';
import { SheetRepository } from './sheet/repository';
import { linkKey } from '@/domain/investmentLinks';

/** What running the automation did, so the caller can refresh screens and tell the user. */
export interface AutomationResult {
  changed: boolean;
  messages: string[];
}

/** Income category that interest is filed under, if the Sheet has one. */
const interestCategory = (d: Derived): string =>
  d.data.categories.find((c) => c.type === 'Income' && c.name === 'Investment Returns')?.name ?? '';

/** The steps that are due right now (nothing is changed yet). */
export function dueSteps(d: Derived, fmt: FormatPrefs): Step[] {
  return planInvestmentAutomation({
    investments: d.data.investments,
    links: d.links,
    txs: d.txs,
    today: d.today,
    accounts: d.data.accounts.map((a) => a.name),
    interestCategory: interestCategory(d),
    fmt: (n) => money(n, { ...fmt, hideAmounts: false, decimals: 0 }),
  });
}

/**
 * Carries out the due steps: bank transactions first (through the offline queue), then renew/close the investment row.
 * Safe to run again after a failure - every transaction has a fixed id and rows are only changed once.
 */
export async function runInvestmentAutomation(
  steps: Step[],
  repo: SheetRepository,
  addTransaction: (tx: NewTransaction) => Promise<void>,
): Promise<AutomationResult> {
  const messages: string[] = [];
  for (const step of steps) {
    if (step.kind === 'tx') {
      await addTransaction(step.tx);
      if (step.message && !messages.includes(step.message)) messages.push(step.message);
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
  return { changed: steps.length > 0, messages };
}

/** Phone notification for money the app just moved. Quietly does nothing if notifications are not allowed. */
export async function notifyPayouts(messages: string[]): Promise<void> {
  if (!messages.length || !(await ensurePermission(false))) return;
  for (const body of messages)
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Investment payout', body },
      trigger: null,
    });
}
