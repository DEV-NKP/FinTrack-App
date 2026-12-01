/** Design tokens. Material 3 foundations with a Revolut/Monzo-style fintech finish. See docs/DESIGN.md. */
export const palette = {
  light: {
    bg: '#F6F7FB', surface: '#FFFFFF', surfaceAlt: '#EEF1F8', border: '#E2E6F0',
    text: '#0E1330', textMuted: '#5B6385', primary: '#4F46E5', onPrimary: '#FFFFFF',
    income: '#12A150', expense: '#E5484D', invest: '#8E4EC6', warn: '#F5A524', info: '#0091FF',
  },
  dark: {
    bg: '#0B0E1A', surface: '#141829', surfaceAlt: '#1C2136', border: '#272D47',
    text: '#F2F4FF', textMuted: '#9AA3C7', primary: '#8B83FF', onPrimary: '#0B0E1A',
    income: '#3DD68C', expense: '#FF7B7F', invest: '#C49BFF', warn: '#FFC53D', info: '#52A9FF',
  },
} as const;
export type Palette = Record<keyof typeof palette.light, string>;

export const accents = ['#4F46E5', '#0EA5A4', '#E5484D', '#F5A524', '#12A150', '#D6409F', '#0091FF'] as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const type = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700' as const, letterSpacing: -0.5 },
  title:   { fontSize: 22, lineHeight: 28, fontWeight: '700' as const },
  headline:{ fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  body:    { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
} as const;
export const motion = { fast: 120, base: 220, slow: 360 } as const;
