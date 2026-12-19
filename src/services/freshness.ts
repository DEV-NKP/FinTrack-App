import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * "Did WE change this Sheet since the saved copy was made?"
 *
 * Google's change counter (Drive `version`) can lag a few seconds - sometimes much longer - behind a write. If the app trusted
 * it right after saving, it would keep showing the old saved copy: the new row is in the Sheet but missing from the lists.
 * So every write made by the app marks the Sheet as "dirty"; while it is dirty the next load always downloads the Sheet again,
 * whatever the counter says. The mark is also kept on the phone, so closing the app straight after a save cannot bring the
 * stale copy back either.
 */
const KEY = (sheetId: string) => `fintrack.dirty.v1.${sheetId}`;
const memory = new Map<string, number>();

/** Call after (or just before) anything is written to the Sheet. */
export function markDirty(sheetId: string): number {
  const at = Date.now();
  memory.set(sheetId, at);
  void AsyncStorage.setItem(KEY(sheetId), String(at)).catch(() => undefined);
  return at;
}

/** When the app last wrote to this Sheet and has not downloaded it since (0 = clean). */
export async function dirtySince(sheetId: string): Promise<number> {
  const m = memory.get(sheetId);
  if (m) return m;
  try {
    const stored = Number((await AsyncStorage.getItem(KEY(sheetId))) ?? 0);
    if (stored > 0) memory.set(sheetId, stored);
    return stored > 0 ? stored : 0;
  } catch {
    return 0;
  }
}

/**
 * A full download that STARTED at `startedAt` is now saved. It is fresh unless another write happened after it started
 * (then the Sheet stays dirty and the next load downloads again).
 */
export function markClean(sheetId: string, startedAt: number): void {
  const m = memory.get(sheetId) ?? 0;
  if (m > startedAt) return;
  memory.delete(sheetId);
  void AsyncStorage.removeItem(KEY(sheetId)).catch(() => undefined);
}
