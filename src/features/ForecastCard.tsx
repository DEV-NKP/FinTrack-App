import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { fmtDate, money } from '@/lib/format';
import type { Derived } from '@/state/buildDerived';
import { forecastOf } from '@/state/forecastFromDerived';
import { useFormatPrefs, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { Sparkline } from '@/ui/charts';
import { IconBadge } from '@/ui/Icon';
import { Card, T } from '@/ui/primitives';

/** Home card: one line about the next 90 days of cash. Tap for the full forecast. */
export function ForecastCard({ d }: { d: Derived }) {
  const { c } = useTheme();
  const router = useRouter();
  const fmt = useFormatPrefs();
  const buffer = usePrefs((s) => s.forecastBuffer);
  const f = useMemo(() => forecastOf(d, buffer, 90), [d, buffer]);
  const m = (n: number) => money(n, { ...fmt, hideAmounts: false, decimals: 0 });
  const bad = f.warningExpected.level !== 'none';
  const warn = f.warningCautious.level !== 'none';
  const color = bad ? c.expense : warn ? c.warn : c.income;
  const text = bad
    ? `Cash may run ${f.warningExpected.level === 'negative' ? 'out' : 'low'} on ${fmtDate(f.warningExpected.date!)}`
    : warn
      ? `Tight around ${fmtDate(f.warningCautious.date!)} if spending rises`
      : `On track: about ${m(f.endExpected)} in 90 days`;
  return (
    <Card
      onPress={() => router.push('/forecast' as never)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
    >
      <IconBadge name={bad ? 'alert-outline' : 'chart-timeline-variant'} color={color} size={44} />
      <View style={{ flex: 1 }}>
        <T v="caption" muted>
          Cash forecast
        </T>
        <T v="headline" color={color} numberOfLines={2}>
          {text}
        </T>
      </View>
      <Sparkline
        values={f.points.filter((_, i) => i % 3 === 0).map((p) => p.expected)}
        color={color}
        width={80}
        height={36}
      />
    </Card>
  );
}
