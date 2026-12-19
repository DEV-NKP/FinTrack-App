import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import type { PayoutDue } from '@/domain/investmentLinks';
import type { DueItem } from '@/domain/schedules';
import { payoutSteps, runInvestmentAutomation } from '@/services/investmentAutomation';
import { friendlyError } from '@/services/google/errors';
import { useRepo, useTxActions } from '@/state/data';
import { useDerived } from '@/state/derived';
import { useToast } from '@/ui/toast';

/** Buttons on due payments: Paid (record it), Skip (never ask again for that date) and "Great!" on a reached goal. */
export function useDueActions() {
  const { d } = useDerived();
  const repo = useRepo();
  const qc = useQueryClient();
  const toast = useToast();
  const { add, addMany, rememberDeletedMany } = useTxActions();
  const [busy, setBusy] = useState(false);

  const refresh = () =>
    repo ? qc.invalidateQueries({ queryKey: ['data', repo.spreadsheetId] }) : Promise.resolve();

  /** Records each payment as a transaction dated on its due date, and raises a goal's "saved so far". */
  const pay = useCallback(
    async (items: DueItem[], actual?: { amount: number; date: string }) => {
      if (!repo || !items.length || busy) return;
      setBusy(true);
      try {
        // A typed amount / date (salary, interest, a changing bill) replaces the expected ones. The id stays the same.
        const paid = (item: DueItem): DueItem =>
          actual
            ? { ...item, amount: actual.amount, tx: { ...item.tx, amount: actual.amount, date: actual.date } }
            : item;
        items = items.map(paid);
        await addMany(items.map((item) => item.tx));
        const perGoal = new Map<number, { item: DueItem; total: number }>();
        for (const item of items) {
          if (!item.goal) continue;
          const row = perGoal.get(item.goal.row) ?? { item, total: 0 };
          row.total += item.amount;
          perGoal.set(item.goal.row, row);
        }
        for (const { item, total } of perGoal.values()) {
          const { row, ...goal } = item.goal!;
          await repo.goals.update(row, { ...goal, saved: goal.saved + total });
        }
        await refresh();
        toast(items.length === 1 ? 'Recorded' : `${items.length} payments recorded`);
      } catch (e) {
        toast(friendlyError(e).message, { tone: 'error' });
      } finally {
        setBusy(false);
      }
    },
    [repo, addMany, busy, toast], // eslint-disable-line react-hooks/exhaustive-deps
  );

  /** "Received": the user typed what the bank paid for a matured investment. */
  const receivePayout = useCallback(
    async (due: PayoutDue, amount: number, date: string) => {
      if (!repo || !d || busy) return;
      setBusy(true);
      try {
        await runInvestmentAutomation(payoutSteps(due, amount, date, d), repo, add);
        await refresh();
        toast('Added to your bank');
      } catch (e) {
        toast(friendlyError(e).message, { tone: 'error' });
      } finally {
        setBusy(false);
      }
    },
    [repo, d, add, busy, toast], // eslint-disable-line react-hooks/exhaustive-deps
  );

  /** "Not this time": the date is remembered so it does not show as due again. */
  const skip = useCallback(
    async (items: DueItem[]) => {
      await rememberDeletedMany(
        items.map((item) => item.id),
        true,
      );
      toast(items.length === 1 ? 'Skipped' : `${items.length} payments skipped`);
    },
    [rememberDeletedMany, toast],
  );

  /** Hide the "goal reached" message for good. */
  const celebrated = useCallback(
    async (planKey: string) => {
      const plan = d?.plans[planKey];
      if (!repo || !plan) return;
      await repo.savePlan(planKey, { ...plan, celebrated: true });
      await refresh();
    },
    [repo, d?.plans], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return { pay, skip, celebrated, receivePayout, busy };
}
