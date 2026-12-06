import { useColorScheme } from 'react-native';
import { usePrefs } from '@/state/prefs';
import { Palette, palette } from './tokens';

export interface Theme {
  c: Palette;
  dark: boolean;
  pad: number;
  scale: number;
}
export function useTheme(): Theme {
  const scheme = useColorScheme();
  const { themeMode, accent, compact, textScale } = usePrefs();
  const dark =
    themeMode === 'dark' || themeMode === 'amoled' || (themeMode === 'system' && scheme !== 'light');
  const base: Palette = { ...(dark ? palette.dark : palette.light) };
  if (themeMode === 'amoled') {
    base.bg = '#000000';
    base.surface = '#080B12';
    base.surfaceAlt = '#10151F';
  }
  base.primary = accent;
  base.onPrimary = ['#14B8A6', '#22C55E', '#FF7A2F'].includes(accent) ? '#04101F' : '#FFFFFF';
  return { c: base, dark, pad: compact ? 0.8 : 1, scale: textScale };
}
const COLORS = [
  '#2F6BFF',
  '#7C5CFF',
  '#12B5A6',
  '#20B26B',
  '#F5A524',
  '#FF7A2F',
  '#F0508B',
  '#E5484D',
  '#00A2C7',
  '#8E4EC6',
  '#6E56CF',
  '#30A46C',
];
export const catColor = (name: string, overrides: Record<string, string> = {}): string => {
  if (overrides[name]) return overrides[name]!;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length]!;
};
