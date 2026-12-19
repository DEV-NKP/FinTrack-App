import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import {
  dueSteps,
  notifyPayouts,
  runInvestmentAutomation,
  stepSignature,
} from '@/services/investmentAutomation';
import { useFormatPrefs } from '@/state/prefs';
import { useRepo, useTxActions } from '@/state/data';
import { useDerived } from '@/state/derived';
import { withAutomationLock } from '@/services/automationLock';
import { useOnline } from './useOnline';
import { useToast } from '@/ui/toast';

/**
 * Keeps bank balances right for linked FDR / DPS: records DPS instalments, pays matured investments into the bank,
 * renews or closes them. Runs when fresh data arrives while online; does nothing offline.
 */
export function useInvestmentAutomation(): void {
  const { d, isFetching } = useDerived();
  const repo = useRepo();
  const online = useOnline();
  const fmt = useFormatPrefs();
  const toast = useToast();
  const qc = useQueryClient();
  const { add, addMany } = useTxActions();
  const running = useRef(false);
  /** How many times each exact plan was tried this session, so a step that keeps failing cannot loop forever. */
  const tries = useRef(new Map<string, number>());

  useEffect(() => {
    if (!d || !repo || !online || isFetching || running.current) return;
    const steps = dueSteps(d, fmt);
    if (!steps.length) return;
    const signature = steps.map(stepSignature).join('|');
    const attempts = tries.current.get(signature) ?? 0;
    if (attempts >= 3) return;
    tries.current.set(signature, attempts + 1);
    running.current = true;
    void (async () => {
      try {
        // Only one phone at a time runs automatic payments for this Sheet.
        let result: Awaited<ReturnType<typeof runInvestmentAutomation>> = { changed: false, messages: [] };
        await withAutomationLock(repo.spreadsheetId, async () => {
          result = await runInvestmentAutomation(steps, repo, add, addMany);
        });
        await qc.invalidateQueries({ queryKey: ['data', repo.spreadsheetId] });
        await notifyPayouts(result.messages);
        if (result.messages[0]) toast(result.messages[0]);
      } catch {
        // Offline or Sheet busy: the same steps are simply planned again on the next load.
      } finally {
        running.current = false;
      }
    })();
  }, [d?.data]); // eslint-disable-line react-hooks/exhaustive-deps
}
