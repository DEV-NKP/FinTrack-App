import { File, Paths } from 'expo-file-system';
import type { RawSnapshot } from './sheet/repository';

/**
 * A copy of the last full read of the Sheet, kept in a file on the phone (files have no size limit, unlike AsyncStorage).
 * The app opens from it instantly, then checks Google's change counter: if the Sheet has not changed, nothing is downloaded.
 */
export interface StoredSnapshot {
  v: 1;
  /** Google's change counter when the data was read. */
  version: string;
  at: number;
  raw: RawSnapshot;
}

const fileOf = (sheetId: string) => new File(Paths.document, `snapshot-${sheetId}.json`);

export async function readSnapshot(sheetId: string): Promise<StoredSnapshot | null> {
  try {
    const f = fileOf(sheetId);
    if (!f.exists) return null;
    const s = JSON.parse(await f.text()) as StoredSnapshot;
    return s.v === 1 && s.raw ? s : null;
  } catch {
    return null;
  }
}

export async function writeSnapshot(sheetId: string, snap: StoredSnapshot): Promise<void> {
  try {
    const f = fileOf(sheetId);
    if (!f.exists) f.create({ overwrite: true });
    f.write(JSON.stringify(snap));
  } catch {
    /* a missing copy only means the next start downloads again */
  }
}

export function deleteSnapshot(sheetId: string): void {
  try {
    const f = fileOf(sheetId);
    if (f.exists) f.delete();
  } catch {
    /* ignore */
  }
}
