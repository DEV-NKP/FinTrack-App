import { useEffect } from 'react';
import { syncDueNotifications } from '@/services/dueNotifications';
import { useRepo } from '@/state/data';
import { useDerived } from '@/state/derived';
import { useFormatPrefs } from '@/state/prefs';

/** Sends the "payment due" notifications and schedules morning reminders whenever the data changes. */
export function useDueNotifications(): void {
  const { d } = useDerived();
  const repo = useRepo();
  const fmt = useFormatPrefs();
  useEffect(() => {
    if (!d || !repo) return;
    void syncDueNotifications(d, fmt, repo.spreadsheetId).catch(() => undefined);
  }, [d?.data, d?.schedule]); // eslint-disable-line react-hooks/exhaustive-deps
}
