/**
 * "Source" of an automatic transaction: the FDR, DPS, goal or bill that created it.
 *
 * Every automatic transaction has the id `auto:<kind>:<sourceId>:<date>[:<part>]`, so from the id alone we can always find
 * its source, list everything it created, and make sure a deleted entry is never created a second time.
 */

export type AutoKind = 'dps' | 'open' | 'mat' | 'goal' | 'rec';

/** Small stable hash. Older versions used it as the source id of investments, so it must never change. */
export const hash = (s: string): string => {
  let h = 5381;
  for (const ch of s) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
};

/** A fresh random source id for a new link or plan. */
export const newSourceId = (): string =>
  `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const autoId = (kind: AutoKind, sourceId: string, date: string, part = ''): string =>
  `auto:${kind}:${sourceId}:${date}${part ? ':' + part : ''}`;

export interface ParsedAutoId {
  kind: AutoKind;
  sourceId: string;
  date: string;
  part: string;
}
export function parseAutoId(id: string): ParsedAutoId | null {
  const p = id.split(':');
  if (p[0] !== 'auto' || p.length < 4) return null;
  return { kind: p[1] as AutoKind, sourceId: p[2]!, date: p[3]!, part: p[4] ?? '' };
}
export const isAutoId = (id: string): boolean => id.startsWith('auto:');
