export interface SearchItem {
  kind: 'page' | 'account' | 'category' | 'transaction' | 'recurring' | 'goal' | 'loan' | 'investment';
  title: string;
  subtitle?: string;
  route: string;
  icon: string;
  color?: string;
  haystack: string;
  boost?: number;
}
const norm = (s: string) => s.toLowerCase();

/** Fast in-memory search: every word typed must match somewhere; titles and starts-of-words rank higher. */
export function searchItems(items: SearchItem[], query: string, limit = 40): SearchItem[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: [number, SearchItem][] = [];
  for (const it of items) {
    const title = norm(it.title);
    const hay = it.haystack;
    let score = it.boost ?? 0;
    let all = true;
    for (const w of words) {
      if (title === w) score += 12;
      else if (title.startsWith(w)) score += 8;
      else if (title.includes(w)) score += 5;
      else if (hay.includes(' ' + w)) score += 3;
      else if (hay.includes(w)) score += 1;
      else {
        all = false;
        break;
      }
    }
    if (all) scored.push([score, it]);
  }
  return scored
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map((x) => x[1]);
}
export const mk = (it: Omit<SearchItem, 'haystack'> & { extra?: string }): SearchItem => ({
  ...it,
  haystack: ` ${norm(`${it.title} ${it.subtitle ?? ''} ${it.extra ?? ''}`)}`,
});
