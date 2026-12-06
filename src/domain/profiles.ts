import type { Profile } from '@/state/session';

/** A queued change belongs to a Sheet. Changes saved by older app versions have no Sheet id and belong to the connected one. */
export const belongsTo = (op: { sheetId?: string }, sheetId: string): boolean =>
  (op.sheetId ?? sheetId) === sheetId;

/** Adds a Sheet as a profile, or updates it if that Sheet is already one. Never creates two profiles for the same Sheet. */
export function upsertProfile(
  list: Profile[],
  p: { id: string; spreadsheetId: string; url: string; templateVersion?: string; name?: string },
): { list: Profile[]; profile: Profile } {
  const found = list.find((x) => x.spreadsheetId === p.spreadsheetId);
  if (found) {
    const profile = {
      ...found,
      url: p.url,
      templateVersion: p.templateVersion ?? found.templateVersion,
      name: p.name?.trim() || found.name,
    };
    return { list: list.map((x) => (x.id === found.id ? profile : x)), profile };
  }
  const profile: Profile = {
    id: p.id,
    name: p.name?.trim() || (list.length ? `Profile ${list.length + 1}` : 'My money'),
    spreadsheetId: p.spreadsheetId,
    url: p.url,
    templateVersion: p.templateVersion,
  };
  return { list: [...list, profile], profile };
}

/** Which profile becomes active after removing one. */
export function afterRemove(
  list: Profile[],
  activeId: string | null,
  removeId: string,
): { list: Profile[]; active: Profile | undefined } {
  const rest = list.filter((p) => p.id !== removeId);
  return { list: rest, active: activeId === removeId ? rest[0] : rest.find((p) => p.id === activeId) };
}
