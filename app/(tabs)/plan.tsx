import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { PAGES, visibleIn } from '@/features/pages';
import { SyncBanner } from '@/features/common';
import { pct } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { usePrefs } from '@/state/prefs';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Icon, IconBadge } from '@/ui/Icon';
import { Amount, Card, Divider, Pill, Screen, SectionTitle, Skeleton, T } from '@/ui/primitives';

export default function Plan() {
  const { c } = useTheme();
  const router = useRouter();
  const { d, isLoading } = useDerived();
  const mode = usePrefs((s) => s.mode);
  const prefs = { taxEnabled: usePrefs((s) => s.taxEnabled), zakatEnabled: usePrefs((s) => s.zakatEnabled) };
  const go = (p: string) => router.push(p as never);
  if (isLoading || !d)
    return (
      <Screen title="Plan">
        <Skeleton h={180} />
        <Skeleton />
      </Screen>
    );
  const income = d.recurring.filter((r) => r.type === 'Income').reduce((s, r) => s + r.monthlyEq, 0);
  const bills = d.recurring
    .filter((r) => r.type === 'Expense' && !(d.loans.length && r.category === 'Loan EMI'))
    .reduce((s, r) => s + r.monthlyEq, 0);
  const emi = d.loans.filter((l) => l.status !== 'Paid off').reduce((s, l) => s + l.emi, 0);
  const saving =
    d.goals.reduce((s, g) => s + g.monthlyPlan, 0) +
    d.recurring.filter((r) => r.type === 'Investment').reduce((s, r) => s + r.monthlyEq, 0);
  const free = income - bills - emi - saving;
  const line = (label: string, v: number, icon: string, color: string, sign = 1) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 40 }}>
      <IconBadge name={icon} color={color} size={34} />
      <T style={{ flex: 1 }}>{label}</T>
      <Amount value={sign * v} v="headline" tone="auto" opts={{ sign: sign > 0 && v > 0 }} />
    </View>
  );
  const summary: Record<string, React.ReactNode> = {
    budgets: (
      <T v="caption" muted>
        {d.budget.filter((b) => b.budget > 0 && b.status === 'OK').length} of{' '}
        {d.budget.filter((b) => b.budget > 0).length} on track
      </T>
    ),
    recurring: (
      <T v="caption" muted>
        {d.recurring.length} items{d.alerts.billsDue ? `, ${d.alerts.billsDue} due soon` : ''}
      </T>
    ),
    periodic: (
      <T v="caption" muted>
        Hold <Amount value={d.sinking} v="caption" /> today
      </T>
    ),
    goals: (
      <T v="caption" muted>
        {d.goals.length} goal{d.goals.length === 1 ? '' : 's'}
      </T>
    ),
    investments: (
      <T v="caption" muted>
        {d.investments.filter((i) => i.status === 'Active').length} active
      </T>
    ),
    loans: (
      <T v="caption" muted>
        {d.loans.length} loan{d.loans.length === 1 ? '' : 's'}
      </T>
    ),
    calendar: (
      <T v="caption" muted>
        Pay days, bills, EMIs
      </T>
    ),
    income: (
      <T v="caption" muted>
        Salary & other income
      </T>
    ),
  };
  const tiles = visibleIn(mode, { tax: prefs.taxEnabled, zakat: prefs.zakatEnabled }).filter((p) =>
    ['budgets', 'recurring', 'periodic', 'goals', 'investments', 'loans', 'calendar', 'income'].includes(
      p.id,
    ),
  );
  void PAGES;
  void pct;
  return (
    <Screen title="Plan" subtitle="Where your money is going to go">
      <SyncBanner />
      <Card style={{ gap: space.sm }}>
        <SectionTitle icon="scale-balance">Your monthly money plan</SectionTitle>
        {income === 0 ? <T muted>Add your salary under Income to see a full plan.</T> : null}
        {line('Expected income', income, 'cash-plus', c.income)}
        {line('Bills & subscriptions', bills, 'calendar-sync-outline', c.accent, -1)}
        {line('Loan EMIs', emi, 'bank-outline', c.expense, -1)}
        {line('Planned savings & investing', saving, 'piggy-bank-outline', c.invest, -1)}
        <Divider />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T v="headline">Left to spend freely</T>
          <Amount value={free} v="title" color={free < 0 ? c.expense : c.income} />
        </View>
        {free < 0 ? <Pill label="Plan is over your income" tone="bad" /> : null}
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        {tiles.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={p.title}
            onPress={() => go(p.route)}
            style={({ pressed }) => ({ width: '48%', flexGrow: 1, opacity: pressed ? 0.8 : 1 })}
          >
            <Card style={{ gap: 8, minHeight: 112 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <IconBadge name={p.icon} color={p.color} size={42} round={false} />
                <Icon name="chevron-right" size={20} color={c.textMuted} />
              </View>
              <T v="headline" numberOfLines={2}>
                {p.title}
              </T>
              {summary[p.id]}
            </Card>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
