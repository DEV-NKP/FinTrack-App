import type { Derived } from '@/state/buildDerived';
import type { Prefs } from '@/state/prefs';
import type { FormatPrefs } from '@/lib/format';
import { runInsightNotifications } from './insightNotifications';

/** Small wrapper so the background job and the app call the recap / forecast notifications the same way. */
export const insightNotificationsFor = (
  d: Derived,
  p: Prefs,
  fmt: FormatPrefs,
  sheetId: string,
): Promise<void> => runInsightNotifications(d, p, fmt, sheetId);
