import { useColorScheme } from 'react-native';
import { usePrefs } from '@/state/prefs';
import { Palette, palette } from './tokens';

export interface Theme { c: Palette; dark: boolean; pad: number }
export function useTheme(): Theme {
  const scheme = useColorScheme();
  const { themeMode, accent, compact } = usePrefs();
  const dark = themeMode === 'dark' || themeMode === 'amoled' || (themeMode === 'system' && scheme === 'dark');
  const base: Palette = { ...(dark ? palette.dark : palette.light) };
  if (themeMode === 'amoled') { base.bg = '#000000'; base.surface = '#0B0B12'; base.surfaceAlt = '#14141F'; }
  base.primary = accent;
  base.onPrimary = dark && ['#F5A524', '#12A150', '#0EA5A4'].includes(accent) ? '#000000' : '#FFFFFF';
  return { c: base, dark, pad: compact ? 0.8 : 1 };
}
const COLORS = ['#4F46E5', '#0EA5A4', '#E5484D', '#F5A524', '#12A150', '#D6409F', '#0091FF', '#8E4EC6', '#E54D2E', '#30A46C', '#6E56CF', '#00A2C7'];
export const catColor = (name: string, overrides: Record<string, string> = {}): string => {
  if (overrides[name]) return overrides[name]!;
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length]!;
};
