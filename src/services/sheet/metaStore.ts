import AsyncStorage from '@react-native-async-storage/async-storage';
import { TAB } from '@/schema/sheetSchema';
import { markDirty } from '../freshness';
import { sheetsApi } from '../google/sheetsApi';

/**
 * Small app settings that belong to one Sheet but have no column in it: investment <-> bank links, goal and bill payment plans.
 *
 * They live in the hidden `_App` sheet (key/value rows from row 6) and are mirrored on the phone. If the Sheet has no `_App`
 * tab (very old Sheets) the phone copy is used on its own. Values are JSON text; keys start with a prefix such as `invlink:`.
 */
const FIRST_ROW = 6;
const LAST_ROW = 305;
const range = `${TAB.App}!A${FIRST_ROW}:B${LAST_ROW}`;
const localKey = (sheetId: string) => `fintrack.meta.v1.${sheetId}`;
const oldLocalKey = (sheetId: string) => `fintrack.links.v1.${sheetId}`;
/** Settings and the automation lock are not data the lists show: writing them must not force a full download. */
const isQuiet = (key: string): boolean => key.startsWith('settings:') || key.startsWith('lock:');
const PREFIXES = ['invlink:', 'goal:', 'bill:', 'settings:', 'lock:'];

export type MetaMap = Record<string, string>;

async function readLocal(sheetId: string): Promise<MetaMap> {
  try {
    const raw = await AsyncStorage.getItem(localKey(sheetId));
    if (raw) return JSON.parse(raw) as MetaMap;
    // Earlier version kept only investment links, keyed without a prefix.
    const old = JSON.parse((await AsyncStorage.getItem(oldLocalKey(sheetId))) ?? '{}') as Record<
      string,
      unknown
    >;
    return Object.fromEntries(Object.entries(old).map(([k, v]) => ['invlink:' + k, JSON.stringify(v)]));
  } catch {
    return {};
  }
}
const writeLocal = (sheetId: string, map: MetaMap) =>
  AsyncStorage.setItem(localKey(sheetId), JSON.stringify(map));

interface Remote {
  map: MetaMap;
  rowOf: Map<string, number>;
  firstFree: number;
}

/** Rows currently stored in `_App`, or null when the tab is missing / unreadable. */
async function readRemote(sheetId: string): Promise<Remote | null> {
  try {
    const [values] = await sheetsApi.batchGet(sheetId, [range]);
    const map: MetaMap = {};
    const rowOf = new Map<string, number>();
    let firstFree = -1;
    for (let i = 0; i < LAST_ROW - FIRST_ROW + 1; i++) {
      const [a, b] = values?.[i] ?? [];
      const row = FIRST_ROW + i;
      if (typeof a === 'string' && PREFIXES.some((p) => a.startsWith(p))) {
        map[a] = String(b ?? '');
        rowOf.set(a, row);
      } else if ((a === undefined || a === '' || a === null) && firstFree < 0) firstFree = row;
    }
    return { map, rowOf, firstFree: firstFree < 0 ? LAST_ROW + 1 : firstFree };
  } catch {
    return null;
  }
}

/** Never throws: a failure to read must not stop the app from loading. */
export async function loadMeta(sheetId: string): Promise<MetaMap> {
  const [local, remote] = await Promise.all([readLocal(sheetId), readRemote(sheetId)]);
  return remote ? { ...local, ...remote.map } : local;
}

/** Saves (or, when `json` is null, removes) one entry. The phone copy is always updated; the Sheet copy is best effort. */
export async function saveMeta(sheetId: string, key: string, json: string | null): Promise<void> {
  const quiet = isQuiet(key);
  if (!quiet) markDirty(sheetId); // the saved copy no longer matches (also when only the phone copy of the setting changed)
  const local = await readLocal(sheetId);
  if (json === null) delete local[key];
  else local[key] = json;
  await writeLocal(sheetId, local);

  const remote = await readRemote(sheetId);
  if (!remote) return;
  const row = remote.rowOf.get(key);
  if (json === null) {
    if (row) await sheetsApi.batchClear(sheetId, [`${TAB.App}!A${row}:B${row}`], { quiet });
    return;
  }
  const target = row ?? remote.firstFree;
  if (target > LAST_ROW) return; // no room in _App; the phone copy still works
  await sheetsApi.batchUpdate(
    sheetId,
    [{ range: `${TAB.App}!A${target}:B${target}`, values: [[key, json]] }],
    {
      quiet,
    },
  );
}

/** Reads one entry straight from the Sheet (never from the phone copy). Null when missing or unreadable. */
export async function readRemoteValue(sheetId: string, key: string): Promise<string | null> {
  const remote = await readRemote(sheetId);
  return remote?.map[key] ?? null;
}
/** Writes one entry to the Sheet only (used for the short-lived automation lock). */
export async function writeRemoteValue(sheetId: string, key: string, json: string | null): Promise<boolean> {
  const remote = await readRemote(sheetId);
  if (!remote) return false;
  const row = remote.rowOf.get(key);
  if (json === null) {
    if (row) await sheetsApi.batchClear(sheetId, [`${TAB.App}!A${row}:B${row}`], { quiet: isQuiet(key) });
    return true;
  }
  const target = row ?? remote.firstFree;
  if (target > LAST_ROW) return false;
  await sheetsApi.batchUpdate(
    sheetId,
    [{ range: `${TAB.App}!A${target}:B${target}`, values: [[key, json]] }],
    {
      quiet: isQuiet(key),
    },
  );
  return true;
}
