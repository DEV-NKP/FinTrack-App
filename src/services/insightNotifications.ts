import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { buildRecap, lastRecapTime, nextRecapTime, RecapKind } from '@/domain/recap';
import { FormatPrefs, money } from '@/lib/format';
import type { Derived } from '@/state/buildDerived';
import { forecastOf } from '@/state/forecastFromDerived';
import type { Prefs } from '@/state/prefs';
import { ensurePermission } from './alertRunner';

/**
 * Weekly / monthly recap notifications and the low-balance warning from the forecast.
 *
 * The recap shows real numbers when the app (or the background job) runs shortly after the chosen time. As a safety net a
 * plain "your recap is ready" reminder is also scheduled three hours later, and cancelled once the real one was sent.
 */
type RecapPrefs = Pick<
  Prefs,
  | 'recapWeekly'
  | 'recapWeekday'
  | 'recapHour'
  | 'recapMonthly'
  | 'recapMonthDay'
  | 'forecastBuffer'
  | 'forecastAlerts'
>;
const FALLBACK_DELAY_MS = 3 * 60 * 60 * 1000;
/** A recap older than this is no longer worth sending. */
const FRESH_MS: Record<'week' | 'month', number> = { week: 48 * 3_600_000, month: 5 * 24 * 3_600_000 };

const sentKey = (sheetId: string) => `fintrack.recapSent.v1.${sheetId}`;
const forecastKey = (sheetId: string) => `fintrack.forecastNotified.v1.${sheetId}`;
const read = async <T>(key: string, fallback: T): Promise<T> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(key)) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
};

const slot = (p: RecapPrefs) => ({ weekday: p.recapWeekday, hour: p.recapHour, monthDay: p.recapMonthDay });

export async function runInsightNotifications(
  d: Derived,
  p: RecapPrefs,
  fmt: FormatPrefs,
  sheetId: string,
  now = new Date(),
): Promise<void> {
  if (!(await ensurePermission(false))) return;
  const show = (n: number) => money(n, { ...fmt, hideAmounts: false, decimals: 0 });
  const sent = await read<Record<string, number>>(sentKey(sheetId), {});

  // ---- Recaps with real numbers
  for (const kind of ['week', 'month'] as const) {
    const on = kind === 'week' ? p.recapWeekly : p.recapMonthly;
    if (!on) continue;
    const due = lastRecapTime(kind, now, slot(p)).getTime();
    if (now.getTime() - due > FRESH_MS[kind] || (sent[kind] ?? 0) >= due) continue;
    const recap = buildRecap({
      kind: kind as RecapKind,
      today: d.today,
      txs: d.txs,
      rules: d.data.keywords,
      accounts: d.data.accounts,
      fmt: show,
    });
    await Notifications.scheduleNotificationAsync({
      content: { title: recap.title, body: recap.body, data: { route: `/recap?kind=${kind}` } },
      trigger: null,
    });
    sent[kind] = due;
  }
  await AsyncStorage.setItem(sentKey(sheetId), JSON.stringify(sent));

  // ---- Safety-net reminders for the NEXT recaps (replaced every time this runs)
  for (const kind of ['week', 'month'] as const) {
    await Notifications.cancelScheduledNotificationAsync(`recap:${kind}`).catch(() => undefined);
    const on = kind === 'week' ? p.recapWeekly : p.recapMonthly;
    if (!on) continue;
    const when = new Date(nextRecapTime(kind, now, slot(p)).getTime() + FALLBACK_DELAY_MS);
    await Notifications.scheduleNotificationAsync({
      identifier: `recap:${kind}`,
      content: {
        title: kind === 'week' ? 'Your weekly recap is ready' : 'Your monthly recap is ready',
        body: 'See where your money went. Tap to open.',
        data: { route: `/recap?kind=${kind}` },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: when,
        channelId: 'fintrack-alerts',
      },
    });
  }

  // ---- Low-balance warning from the forecast (once per warning date)
  if (p.forecastAlerts) {
    const f = forecastOf(d, p.forecastBuffer);
    const w = f.warningCautious;
    if (w.level !== 'none' && w.date) {
      const key = `${w.level}:${w.date}`;
      const told = await read<string[]>(forecastKey(sheetId), []);
      if (!told.includes(key)) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: w.level === 'negative' ? 'Your money may run out' : 'Your balance may run low',
            body: `Cash & bank may ${w.level === 'negative' ? 'go below zero' : `fall under ${show(f.buffer)}`} around ${w.date}. Open the forecast to see why.`,
            data: { route: '/forecast' },
          },
          trigger: null,
        });
        await AsyncStorage.setItem(forecastKey(sheetId), JSON.stringify([...told, key].slice(-30)));
      }
    }
  }
}
