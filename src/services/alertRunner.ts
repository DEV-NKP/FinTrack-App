import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { AlertCtx, buildSchedule, evaluateConditions } from '@/domain/alerts';
import { money, FormatPrefs } from '@/lib/format';
import type { Derived } from '@/state/buildDerived';
import { useAlerts } from '@/state/alerts';

const CHANNEL = 'fintrack-alerts';
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function ensurePermission(ask: boolean): Promise<boolean> {
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Money alerts',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#2F6BFF',
    });
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!ask || !cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export const toCtx = (d: Derived, f: FormatPrefs): AlertCtx => ({
  today: d.today,
  txs: d.txs,
  balances: d.balances,
  totalBalance: d.totalBalance,
  budget: d.budget,
  income: d.totals.income,
  expense: d.totals.expense,
  recurring: d.recurring,
  investments: d.investments,
  loans: d.loans,
  goals: d.goals,
  fmt: (n) => money(n, f),
});

/**
 * Evaluate rules against fresh data: notify for newly-true conditions (once), and (re)schedule date-based reminders.
 * Safe to call often; it only notifies when a condition becomes true or a new period starts.
 */
export async function runAlerts(d: Derived, f: FormatPrefs): Promise<number> {
  const st = useAlerts.getState();
  if (!st.enabled || !(await ensurePermission(false))) return 0;
  const ctx = toCtx(d, f);
  const fired = evaluateConditions(st.rules, ctx);
  const before = new Set(st.notified);
  let sent = 0;
  for (const x of fired) {
    if (before.has(x.key)) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: x.title, body: x.body, data: { ruleId: x.ruleId } },
      trigger: null,
    });
    sent++;
  }
  useAlerts.getState().setNotified(fired.map((x) => x.key));
  await cancelAlertSchedule();
  for (const s of buildSchedule(st.rules, ctx, new Date())) {
    await Notifications.scheduleNotificationAsync({
      content: { title: s.title, body: s.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: s.when, channelId: CHANNEL },
    });
  }
  return sent;
}
/** Cancels the reminders made from alert rules. Goal / bill due reminders (identifier `due:...`) are left alone. */
export async function cancelAlertSchedule(): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of all)
    if (!n.identifier.startsWith('due:')) await Notifications.cancelScheduledNotificationAsync(n.identifier);
}
export async function cancelAllAlerts(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
