import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { todayIso } from '@/lib/dates';
import { applyPending } from '@/domain/pending';
import { buildDerived } from '@/state/buildDerived';
import { getRepo } from '@/state/data';
import { useAlerts } from '@/state/alerts';
import { usePrefs } from '@/state/prefs';
import { useSession } from '@/state/session';
import { runAlerts } from './alertRunner';
import { withAutomationLock } from './automationLock';
import { syncDueNotifications } from './dueNotifications';
import { insightNotificationsFor } from './backgroundInsights';
import { addIfAbsent, dueSteps, notifyPayouts, runInvestmentAutomation } from './investmentAutomation';
import { loadSheetData } from './loadSheet';
import { initQueue, pendingFor } from './sync/offlineQueue';

export const TASK = 'fintrack-background-alerts';

/**
 * The app's background job, so nothing waits for you to open the app. Runs about once an hour (the phone decides the exact
 * time) with the app closed:
 *   1. records automatic payments that fell due (DPS instalments, FDR payouts, goal savings and bills without confirmation);
 *   2. sends "payment due" notifications and the weekly / monthly recap;
 *   3. warns when the forecast shows the balance running low;
 *   4. checks your alert rules.
 * It uses the same planners and fixed entry ids as the app, and the same lock, so it can never double-record anything.
 */
async function work(): Promise<void> {
  await Promise.all([
    useSession.persist.rehydrate(),
    usePrefs.persist.rehydrate(),
    useAlerts.persist.rehydrate(),
  ]);
  const s = useSession.getState();
  const prefs = usePrefs.getState();
  const alerts = useAlerts.getState();
  if (!s.spreadsheetId) return;
  const alertsOn = alerts.enabled && alerts.rules.some((r) => r.enabled);
  if (!prefs.backgroundSync && !alertsOn) return;

  await initQueue(); // changes made offline are kept on the phone: send them first
  const repo = getRepo(s.spreadsheetId, s.templateVersion);
  const today = todayIso();
  const fmt = {
    currencySymbol: prefs.currencySymbol,
    lakhCrore: prefs.lakhCrore,
    hideAmounts: false,
    bnDigits: prefs.bnDigits,
    decimals: prefs.decimals,
  };
  const derive = async () => {
    const data = await loadSheetData(repo);
    data.transactions = applyPending(data.transactions, pendingFor(repo.spreadsheetId).pending);
    return buildDerived(data, {
      today,
      ym: today.slice(0, 7),
      safeExclude: prefs.safeExclude,
      defaultAccount: prefs.defaultAccount,
    });
  };

  let d = await derive();
  if (prefs.backgroundSync) {
    const steps = dueSteps(d, fmt);
    if (steps.length) {
      let messages: string[] = [];
      const ran = await withAutomationLock(repo.spreadsheetId, async () => {
        messages = (await runInvestmentAutomation(steps, repo, (tx) => addIfAbsent(repo, tx))).messages;
      });
      if (ran) {
        await notifyPayouts(messages);
        d = await derive(); // fresh numbers for the notifications below
      }
    }
    await syncDueNotifications(d, fmt, repo.spreadsheetId);
    await insightNotificationsFor(d, prefs, fmt, repo.spreadsheetId);
  }
  if (alertsOn) await runAlerts(d, fmt);
}

TaskManager.defineTask(TASK, async () => {
  try {
    await work();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Registers (or removes) the background job. It is needed when background updates OR alert rules are on. */
export async function setBackgroundAlerts(on: boolean): Promise<void> {
  const wanted = on || usePrefs.getState().backgroundSync;
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(TASK);
    if (wanted && !registered) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 60 });
    if (!wanted && registered) await BackgroundTask.unregisterTaskAsync(TASK);
  } catch {
    /* unsupported device or emulator: everything still works while the app is open */
  }
}
