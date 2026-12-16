import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { money, FormatPrefs } from '@/lib/format';
import type { Derived } from '@/state/buildDerived';
import { ensurePermission } from './alertRunner';

/**
 * Phone notifications for goal and bill payments:
 *  - once, the moment a payment becomes due (and once when a goal is reached);
 *  - a reminder on the morning of each plan's next payment date.
 * Only plans that ask for confirmation AND have "notify" on take part. Safe to call after every data load.
 */
const notifiedKey = (sheetId: string) => `fintrack.notified.v1.${sheetId}`;
const REMINDER_HOUR = 9;
const MAX_REMEMBERED = 500;

async function readNotified(sheetId: string): Promise<Set<string>> {
  try {
    return new Set(JSON.parse((await AsyncStorage.getItem(notifiedKey(sheetId))) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

export async function syncDueNotifications(d: Derived, fmt: FormatPrefs, sheetId: string): Promise<void> {
  if (!(await ensurePermission(false))) return;
  const show = (n: number) => money(n, { ...fmt, hideAmounts: false, decimals: 0 });
  const notified = await readNotified(sheetId);
  const fresh = new Set<string>();

  // 1) Payments that just became due.
  const newlyDue = d.schedule.dues.filter(
    (x) => (x.kind === 'dps' || d.plans[x.planKey]?.notify) && !notified.has(x.id),
  );
  if (newlyDue.length) {
    const total = newlyDue.reduce((s, x) => s + x.amount, 0);
    const one = newlyDue[0]!;
    await Notifications.scheduleNotificationAsync({
      content: {
        title:
          newlyDue.length === 1
            ? `${one.verb === 'Receive' ? 'Expected' : 'Payment due'}: ${one.name}`
            : `${newlyDue.length} payments due`,
        body:
          newlyDue.length === 1
            ? `${show(one.amount)}. Open FinTrack and tap ${one.verb === 'Save' ? 'Save' : one.verb === 'Receive' ? 'Received' : 'Paid'} when done.`
            : `${show(total)} in total. Open FinTrack to confirm them.`,
        data: { route: '/dues' },
      },
      trigger: null,
    });
    newlyDue.forEach((x) => fresh.add(x.id));
  }

  // 1b) Matured investments waiting for the amount the bank paid.
  for (const due of d.payoutDues) {
    const key = `payout:${due.sourceId}:${due.maturity}`;
    if (notified.has(key)) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${due.label} matured`,
        body: `Open FinTrack and type how much ${due.bank} paid you.`,
        data: { route: '/dues' },
      },
      trigger: null,
    });
    fresh.add(key);
  }

  // 2) Goals that were reached.
  for (const { goal, planKey } of d.schedule.completed) {
    const key = `done:${planKey}`;
    if (notified.has(key)) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Goal reached!',
        body: `Congratulations, you saved ${show(goal.target)} for ${goal.name}.`,
        data: { route: '/' },
      },
      trigger: null,
    });
    fresh.add(key);
  }

  if (fresh.size)
    await AsyncStorage.setItem(
      notifiedKey(sheetId),
      JSON.stringify([...notified, ...fresh].slice(-MAX_REMEMBERED)),
    );

  // 3) Morning reminder for each plan's next payment.
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled)
    if (n.identifier.startsWith('due:')) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  const nextPerPlan = new Map<string, (typeof d.schedule.upcoming)[number]>();
  for (const x of d.schedule.upcoming)
    if ((x.kind === 'dps' || d.plans[x.planKey]?.notify) && !nextPerPlan.has(x.planKey))
      nextPerPlan.set(x.planKey, x);
  for (const x of nextPerPlan.values()) {
    const when = new Date(`${x.date}T${String(REMINDER_HOUR).padStart(2, '0')}:00:00`);
    if (when.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `due:${x.planKey}`,
      content: {
        title: `${x.verb === 'Receive' ? 'Expected today' : 'Due today'}: ${x.name}`,
        body: `${show(x.amount)}. Tap to confirm in FinTrack.`,
        data: { route: '/dues' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: when,
        channelId: 'fintrack-alerts',
      },
    });
  }
}
