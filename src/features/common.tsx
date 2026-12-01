import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { resolveCategory } from '@/domain/aggregate';
import { fmtDate, monthLabel, pct } from '@/lib/format';
import { shiftMonth, useDerived, useUi } from '@/state/derived';
import { usePrefs } from '@/state/prefs';
import { space } from '@/theme/tokens';
import { catColor, useTheme } from '@/theme/useTheme';
import { Amount, Card, Dot, Row, T } from '@/ui/primitives';
import { KeywordRule, Transaction } from '@/types';

export function MonthNav() {
  const { c } = useTheme(); const ym = useUi((s) => s.ym); const setYm = useUi((s) => s.setYm);
  const btn = (label: string, n: number, a11y: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} hitSlop={10} onPress={() => setYm(shiftMonth(ym, n))} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}><T v="headline">{label}</T></Pressable>
  );
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>{btn('‹', -1, 'Previous month')}<T v="headline">{monthLabel(ym)}</T>{btn('›', 1, 'Next month')}</View>;
}

export function Kpi({ label, value, tone, sub }: { label: string; value: number; tone?: 'income' | 'expense'; sub?: string }) {
  return (
    <Card style={{ flex: 1, minWidth: '47%', gap: 4 }}>
      <T v="caption" muted>{label}</T><Amount value={value} v="title" tone={tone} opts={{ compact: Math.abs(value) >= 1e6 }} />{sub ? <T v="caption" muted>{sub}</T> : null}
    </Card>
  );
}

export function TxRow({ t, rules, onPress, onLongPress }: { t: Transaction; rules: KeywordRule[]; onPress?: () => void; onLongPress?: () => void }) {
  const { c } = useTheme(); const colors = usePrefs((s) => s.categoryColors);
  const cat = resolveCategory(t, rules);
  const color = t.type === 'Transfer' ? c.info : t.type === 'Investment' ? c.invest : catColor(cat, colors);
  const sign = t.type === 'Income' ? 1 : t.type === 'Expense' ? -1 : 0;
  return (
    <Row onPress={onPress} onLongPress={onLongPress} left={<Dot color={color} label={cat} />}
      title={t.note || cat} subtitle={t.type === 'Transfer' ? `${t.account} → ${t.toAccount}` : `${cat} · ${t.account}${t.payment && t.payment !== t.account ? ` · ${t.payment}` : ''}`}
      right={<Amount value={sign * t.amount} opts={{ sign: sign > 0 }} tone={t.type === 'Income' ? 'income' : t.type === 'Investment' ? undefined : undefined} color={t.type === 'Investment' ? c.invest : t.type === 'Transfer' ? c.info : undefined} />}
      rightSub={t.date === '' ? '' : fmtDate(t.date).slice(0, -5)} />
  );
}

export function useGo() { const r = useRouter(); return (p: string) => r.push(p as never); }

export function AlertChip({ label, count, to }: { label: string; count: number; to: string }) {
  const { c } = useTheme(); const go = useGo();
  if (!count) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => go(to)} style={{ backgroundColor: c.warn + '26', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', gap: 6 }}>
      <T v="caption" color={c.warn}>{count}</T><T v="caption">{label}</T>
    </Pressable>
  );
}
export const SpaceY = ({ n = space.lg }: { n?: number }) => <View style={{ height: n }} />;
export { pct, useDerived };
