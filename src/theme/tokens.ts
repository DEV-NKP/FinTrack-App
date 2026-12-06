/**
 * Brand palette - the 60/30/10 rule:
 *   60% midnight black (backgrounds, surfaces)  -  30% electric blue (primary actions, active states)  -  10% sunset orange (accent highlights).
 */
export const palette = {
  dark: {
    bg: '#070B14',
    surface: '#0E1524',
    surfaceAlt: '#162033',
    border: '#1F2A44',
    text: '#EAF0FF',
    textMuted: '#8FA0C4',
    primary: '#2F6BFF',
    onPrimary: '#FFFFFF',
    accent: '#FF7A2F',
    income: '#34D399',
    expense: '#FB7185',
    invest: '#A78BFA',
    warn: '#FBBF24',
    info: '#38BDF8',
  },
  light: {
    bg: '#F3F6FC',
    surface: '#FFFFFF',
    surfaceAlt: '#E9EEF8',
    border: '#DCE3F1',
    text: '#0B1220',
    textMuted: '#566485',
    primary: '#1F5BFF',
    onPrimary: '#FFFFFF',
    accent: '#F26A1B',
    income: '#0E9F6E',
    expense: '#E11D48',
    invest: '#7C3AED',
    warn: '#D97706',
    info: '#0284C7',
  },
} as const;
export type Palette = Record<keyof typeof palette.light, string>;

export const accents = [
  { name: 'Electric blue', value: '#2F6BFF' },
  { name: 'Indigo', value: '#6366F1' },
  { name: 'Teal', value: '#14B8A6' },
  { name: 'Emerald', value: '#22C55E' },
  { name: 'Rose', value: '#F43F5E' },
  { name: 'Sunset', value: '#FF7A2F' },
] as const;
export const DEFAULT_ACCENT = '#2F6BFF';
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const type = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700' as const, letterSpacing: -0.5 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  caption: { fontSize: 12.5, lineHeight: 17, fontWeight: '500' as const },
} as const;
export const motion = { fast: 120, base: 220, slow: 360 } as const;
