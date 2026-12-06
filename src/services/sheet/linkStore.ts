import AsyncStorage from '@react-native-async-storage/async-storage';
import { TAB } from '@/schema/sheetSchema';
import { InvestmentLink } from '@/types';
import { sheetsApi } from '../google/sheetsApi';

/**
 * Where investment <-> bank links are kept.
 *
 * The Investments tab has no spare column, so links live in the hidden `_App` sheet (key/value rows from row 6) and are
 * mirrored on the phone. If the Sheet has no `_App` tab (very old Sheets) the phone copy is used on its own.
 */
const FIRST_ROW = 6;
const LAST_ROW = 205;
const PREFIX = 'invlink:';
const range = `${TAB.App}!A${FIRST_ROW}:B${LAST_ROW}`;
const localKey = (sheetId: string) => `fintrack.links.v1.${sheetId}`;

export type LinkMap = Record<string, InvestmentLink>;

async function readLocal(sheetId: string): Promise<LinkMap> {
  try {
    return JSON.parse((await AsyncStorage.getItem(localKey(sheetId))) ?? '{}') as LinkMap;
  } catch {
    return {};
  }
}
const writeLocal = (sheetId: string, map: LinkMap) =>
  AsyncStorage.setItem(localKey(sheetId), JSON.stringify(map));

/** Rows currently stored in `_App`, or null when the tab is missing / unreadable. */
async function readRemote(
  sheetId: string,
): Promise<{ map: LinkMap; rowOf: Map<string, number>; firstFree: number } | null> {
  try {
    const [values] = await sheetsApi.batchGet(sheetId, [range]);
    const map: LinkMap = {};
    const rowOf = new Map<string, number>();
    let firstFree = -1;
    for (let i = 0; i < LAST_ROW - FIRST_ROW + 1; i++) {
      const [a, b] = values?.[i] ?? [];
      const row = FIRST_ROW + i;
      if (typeof a === 'string' && a.startsWith(PREFIX)) {
        try {
          map[a.slice(PREFIX.length)] = JSON.parse(String(b)) as InvestmentLink;
          rowOf.set(a.slice(PREFIX.length), row);
        } catch {
          /* skip a damaged row */
        }
      } else if ((a === undefined || a === '' || a === null) && firstFree < 0) firstFree = row;
    }
    return { map, rowOf, firstFree: firstFree < 0 ? LAST_ROW + 1 : firstFree };
  } catch {
    return null;
  }
}

/** Never throws: a failure to read links must not stop the app from loading. */
export async function loadLinks(sheetId: string): Promise<LinkMap> {
  const [local, remote] = await Promise.all([readLocal(sheetId), readRemote(sheetId)]);
  return remote ? { ...local, ...remote.map } : local;
}

/** Saves (or, when `link` is null, removes) one link. The phone copy is always updated; the Sheet copy is best effort. */
export async function saveLink(sheetId: string, key: string, link: InvestmentLink | null): Promise<void> {
  const local = await readLocal(sheetId);
  if (link) local[key] = link;
  else delete local[key];
  await writeLocal(sheetId, local);

  const remote = await readRemote(sheetId);
  if (!remote) return;
  const row = remote.rowOf.get(key);
  if (!link) {
    if (row) await sheetsApi.batchClear(sheetId, [`${TAB.App}!A${row}:B${row}`]);
    return;
  }
  const target = row ?? remote.firstFree;
  if (target > LAST_ROW) return; // no room in _App; the phone copy still works
  await sheetsApi.batchUpdate(sheetId, [
    { range: `${TAB.App}!A${target}:B${target}`, values: [[PREFIX + key, JSON.stringify(link)]] },
  ]);
}
