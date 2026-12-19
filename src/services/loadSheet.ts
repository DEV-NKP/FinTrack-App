import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFileVersion } from './google/driveFiles';
import { NetworkError } from './google/sheetsApi';
import { dirtySince, markClean } from './freshness';
import { SheetRepository } from './sheet/repository';
import { readSnapshot, writeSnapshot } from './snapshotStore';

export type SheetData = ReturnType<SheetRepository['decode']>;

/** If the saved copy is newer than this and Google says the Sheet did not change, nothing is downloaded. */
const SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const LEGACY_CACHE = 'fintrack.cache.v1';

/**
 * Loads the Sheet the cheap way: compare Google's change counter with the saved copy and download the full data only when
 * the Sheet changed (or the copy is old). Used by the app and by the background job, so both are fast on big Sheets.
 * Offline, the saved copy is returned.
 *
 * The cheap shortcut is NEVER used when this phone wrote to the Sheet since the saved copy was made (see `freshness.ts`), or
 * when the caller passes `force` (pull-to-refresh): Google's counter can lag behind a write, which used to leave new entries
 * missing from the lists even though they were already in the Sheet.
 */
export async function loadSheetData(
  repo: SheetRepository,
  opts: { force?: boolean } = {},
): Promise<SheetData> {
  const sheetId = repo.spreadsheetId;
  const snap = await readSnapshot(sheetId);
  const dirty = await dirtySince(sheetId);
  const mustDownload = !!opts.force || dirty > 0;

  let version = '';
  try {
    version = await getFileVersion(sheetId);
    if (
      !mustDownload &&
      snap &&
      version &&
      snap.version === version &&
      Date.now() - snap.at < SNAPSHOT_MAX_AGE_MS
    ) {
      const d = repo.decode(snap.raw); // unchanged since last time: no big download
      d.transactions = await repo.ensureEntryIds(d.transactions);
      return d;
    }
  } catch (e) {
    if (e instanceof NetworkError && snap) return repo.decode(snap.raw); // offline
    // Any other problem with the quick check: fall through to the normal full load.
  }

  try {
    const startedAt = Date.now();
    const raw = await repo.fetchRaw();
    const d = repo.decode(raw);
    d.transactions = await repo.ensureEntryIds(d.transactions);
    // The counter was read BEFORE the download, so a change made in between is noticed next time.
    await writeSnapshot(sheetId, { v: 1, version, at: Date.now(), raw });
    markClean(sheetId, startedAt); // stays dirty if something was written while we were downloading
    return d;
  } catch (e) {
    if (e instanceof NetworkError) {
      if (snap) return repo.decode(snap.raw);
      const legacy =
        (await AsyncStorage.getItem(`${LEGACY_CACHE}.${sheetId}`)) ??
        (await AsyncStorage.getItem(LEGACY_CACHE));
      const c = legacy ? (JSON.parse(legacy) as { id: string; d: SheetData }) : null;
      if (c && c.id === sheetId) return c.d;
    }
    throw e;
  }
}
