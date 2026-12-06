import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { todayIso } from '@/lib/dates';
import { getRepo } from '@/state/data';
import { buildDerived } from '@/state/buildDerived';
import { useAlerts } from '@/state/alerts';
import { usePrefs } from '@/state/prefs';
import { useSession } from '@/state/session';
import { runAlerts } from './alertRunner';

export const TASK = 'fintrack-background-alerts';

/** Headless run (app closed): load fresh data, evaluate balance/budget/spending rules, notify. Never throws. */
async function work(): Promise<boolean> {
  await Promise.all([
    useSession.persist.rehydrate(),
    usePrefs.persist.rehydrate(),
    useAlerts.persist.rehydrate(),
  ]);
  const s = useSession.getState();
  const a = useAlerts.getState();
  if (!s.spreadsheetId || !a.enabled || !a.rules.some((r) => r.enabled)) return true;
  const data = await getRepo(s.spreadsheetId, s.templateVersion).loadAll();
  const p = usePrefs.getState();
  const today = todayIso();
  await runAlerts(buildDerived(data, { today, ym: today.slice(0, 7), safeExclude: p.safeExclude }), {
    currencySymbol: p.currencySymbol,
    lakhCrore: p.lakhCrore,
    hideAmounts: false,
    bnDigits: p.bnDigits,
    decimals: p.decimals,
  });
  return true;
}
TaskManager.defineTask(TASK, async () => {
  try {
    await work();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function setBackgroundAlerts(on: boolean): Promise<void> {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(TASK);
    if (on && !registered) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 60 });
    if (!on && registered) await BackgroundTask.unregisterTaskAsync(TASK);
  } catch {
    /* unsupported device/emulator: foreground alerts still work */
  }
}
