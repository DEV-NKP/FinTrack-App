import { isAutoId } from './sources';

/**
 * Two phones (or a retry) can, rarely, record the same automatic entry twice. Automatic entries have a fixed id, so any id
 * that appears on more than one row is a duplicate: the first row is kept, the others are listed for removal.
 * Only `auto:` ids are touched; entries you typed yourself are never merged.
 */
export function duplicateRows(
  rows: { id: string; row: number }[],
): { id: string; keep: number; remove: number[] }[] {
  const byId = new Map<string, number[]>();
  for (const r of rows) {
    if (!isAutoId(r.id) || r.row <= 0) continue; // rows with a negative number are not saved yet
    byId.set(r.id, [...(byId.get(r.id) ?? []), r.row]);
  }
  const out: { id: string; keep: number; remove: number[] }[] = [];
  for (const [id, list] of byId) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a - b);
    out.push({ id, keep: sorted[0]!, remove: sorted.slice(1) });
  }
  return out;
}
