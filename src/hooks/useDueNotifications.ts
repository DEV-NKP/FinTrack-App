import { useEffect } from 'react';
import { syncDueNotifications } from '@/services/dueNotifications';
import { runInsightNotifications } from '@/services/insightNotifications';
import { useRepo } from '@/state/data';
import { useDerived } from '@/state/derived';
import { useFormatPrefs, usePrefs } from '@/state/prefs';

/** Sends the "payment due" notifications and schedules morning reminders whenever the data changes. */
export function useDueNotifications(): void {
  const { d } = useDerived();
  const repo = useRepo();
  const fmt = useFormatPrefs();
  const prefs = usePrefs();
  useEffect(() => {
    if (!d || !repo) return;
    void (async () => {
      await syncDueNotifications(d, fmt, repo.spreadsheetId);
      await runInsightNotifications(d, prefs, fmt, repo.spreadsheetId); // recaps and the low-balance warning
    })().catch(() => undefined);
  }, [
    d?.data,
    d?.schedule,
    prefs.recapWeekly,
    prefs.recapMonthly,
    prefs.recapWeekday,
    prefs.recapHour,
    prefs.recapMonthDay,
    prefs.forecastAlerts,
    prefs.forecastBuffer,
  ]); // eslint-disable-line react-hooks/exhaustive-deps
}
