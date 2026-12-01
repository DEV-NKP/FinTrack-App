import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { balanceSeries } from '@/domain/reports';
import { AlertChip, Kpi, MonthNav, TxRow } from '@/features/common';
import { addMonths } from '@/lib/dates';
import { pct } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { Amount, Button, Card, Divider, EmptyState, ProgressBar, Pill, Screen, SectionTitle, Skeleton, T } from '@/ui/primitives';
import { Ring, Sparkline } from '@/ui/charts';
import { space } from '@/theme/tokens';

export default function Home() {
  const { c } = useTheme(); const router = useRouter(); const go = (p: string) => router.push(p as never);
  const { d, isLoading, error, refetch, isRefetching } = useDerived();
  const { hideAmounts, set } = usePrefs();
  if (isLoading || !d) return <Screen title="FinTrack">{error ? <EmptyState title="Could not load your Sheet" body={String(error)} action={<Button title="Retry" onPress={() => void refetch()} />} /> : <><Skeleton h={140} /><Skeleton /><Skeleton /></>}</Screen>;
  const months = Array.from({ length: 6 }, (_, i) => addMonths(`${d.today.slice(0, 7)}-01`, i - 5).slice(0, 7));
  const series = balanceSeries(d.data.accounts, d.txs, months);
  const risky = d.budget.filter((b) => b.status === 'EXCEEDED' || b.status === 'Warning').slice(0, 3);
  const safeTone = d.safe.safe < 0 ? c.expense : c.income;
  return (
    <Screen title="Hello 👋" subtitle="Your money, in your Sheet" onRefresh={() => void refetch()} refreshing={isRefetching}
      action={<Pressable accessibilityRole="button" accessibilityLabel={hideAmounts ? 'Show amounts' : 'Hide amounts'} onPress={() => set({ hideAmounts: !hideAmounts })} style={{ padding: 10 }}><T v="title">{hideAmounts ? '🙈' : '👁'}</T></Pressable>}>
      <Card tint={c.primary} style={{ gap: 6, borderWidth: 0 }}>
        <T v="caption" color={c.onPrimary} style={{ opacity: 0.8 }}>NET WORTH</T>
        <Amount value={d.netWorth} v="display" color={c.onPrimary} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View><T v="caption" color={c.onPrimary} style={{ opacity: 0.8 }}>Cash & bank</T><Amount value={d.totalBalance} color={c.onPrimary} />
            <T v="caption" color={c.onPrimary} style={{ opacity: 0.8, marginTop: 4 }}>Invested · Loans</T>
            <View style={{ flexDirection: 'row', gap: 8 }}><Amount value={d.investValue} v="body" color={c.onPrimary} opts={{ compact: true }} /><Amount value={-d.loanOut} v="body" color={c.onPrimary} opts={{ compact: true }} /></View></View>
          <Sparkline values={series} color={c.onPrimary} width={130} height={48} />
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <AlertChip label="budgets exceeded" count={d.alerts.budgetsExceeded} to="/budgets" />
        <AlertChip label="bills / EMIs due" count={d.alerts.billsDue} to="/entity/recurring" />
        <AlertChip label="investments maturing" count={d.alerts.investDue} to="/entity/investments" />
        <AlertChip label="entries need a look" count={d.alerts.txIssues} to="/doctor" />
      </View>

      <MonthNav />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        <Kpi label="Income" value={d.totals.income} tone="income" />
        <Kpi label="Expenses" value={d.totals.expense} tone="expense" />
        <Kpi label="Net savings" value={d.totals.net} sub={`Invested ${d.totals.invested ? Math.round(d.totals.invested) : 0}`} />
        <Card style={{ flex: 1, minWidth: '47%', gap: 4 }}>
          <T v="caption" muted>Savings rate</T>
          <T v="title" color={d.totals.savingsRate >= d.cfg.saveRate ? c.income : c.warn}>{d.totals.income ? pct(d.totals.savingsRate) : '-'}</T>
          <T v="caption" muted>target {pct(d.cfg.saveRate)}</T>
        </Card>
      </View>

      <Card onPress={() => go('/insights')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
        <Ring progress={d.safe.safe <= 0 ? 0 : Math.min(1, d.safe.perDay / Math.max(1, d.totals.expense / 30))} color={safeTone} size={96}>
          <T v="caption" muted>per day</T><Amount value={d.safe.perDay} opts={{ compact: true }} />
        </Ring>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="caption" muted>SAFE TO SPEND</T><Amount value={d.safe.safe} v="title" color={safeTone} />
          <T v="caption" muted>until next income in {d.safe.daysToIncome}d · {d.safe.dueBeforeIncome ? 'after upcoming bills' : 'no bills due'}</T>
        </View>
      </Card>

      <Card onPress={() => go('/insights')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}><T v="caption" muted>FINANCIAL HEALTH</T><T v="title">{d.health.score}/100</T><T v="caption" muted numberOfLines={2}>{d.health.tip}</T></View>
        <Pill label={d.health.score >= 75 ? 'Strong' : d.health.score >= 50 ? 'Fair' : 'Needs work'} tone={d.health.score >= 75 ? 'good' : d.health.score >= 50 ? 'warn' : 'bad'} />
      </Card>

      <SectionTitle action={<Button title="All" variant="ghost" onPress={() => go('/(tabs)/plan')} />}>Accounts</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md }}>
        {d.data.accounts.map((a) => (
          <Card key={a.row} onPress={() => go('/entity/accounts')} style={{ width: 150, gap: 4 }}><T v="caption" muted>{a.type}</T><T v="headline" numberOfLines={1}>{a.name}</T><Amount value={d.balances[a.name] ?? 0} v="title" tone="auto" opts={{ compact: true }} /></Card>
        ))}
      </ScrollView>

      {risky.length ? (<>
        <SectionTitle action={<Button title="Budgets" variant="ghost" onPress={() => go('/budgets')} />}>Budgets at risk</SectionTitle>
        <Card style={{ gap: space.md }}>{risky.map((b) => (
          <View key={b.category} style={{ gap: 6 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="headline">{b.category}</T><T muted>{pct(b.used ?? 0)}</T></View><ProgressBar value={b.used ?? 0} status={b.status === 'EXCEEDED' ? 'bad' : 'warn'} /></View>
        ))}</Card></>) : null}

      <SectionTitle action={<Button title="See all" variant="ghost" onPress={() => go('/(tabs)/transactions')} />}>Recent</SectionTitle>
      <Card>{d.txs.length ? d.txs.slice(0, 6).map((t, i) => <View key={t.id || t.row}>{i ? <Divider /> : null}<TxRow t={t} rules={d.data.keywords} onPress={() => go(`/add?id=${t.id}`)} /></View>) : <EmptyState title="No transactions yet" body="Tap + to add your first one." />}</Card>
    </Screen>
  );
}
