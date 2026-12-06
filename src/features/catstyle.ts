import { useMemo } from 'react';
import { categoryIcon } from '@/domain/categoryMeta';
import { usePrefs } from '@/state/prefs';
import { catColor } from '@/theme/useTheme';

/** Per-category icon + colour (user overrides first, sensible defaults otherwise). */
export function useCatStyle() {
  const meta = usePrefs((s) => s.categoryMeta);
  return useMemo(() => {
    const colors = Object.fromEntries(
      Object.entries(meta)
        .filter(([, v]) => v.color)
        .map(([k, v]) => [k, v.color!]),
    );
    return {
      icon: (name: string) => categoryIcon(name, meta[name]?.icon),
      color: (name: string) => catColor(name, colors),
    };
  }, [meta]);
}
