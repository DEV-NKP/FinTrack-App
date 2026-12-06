import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { incomeOverview } from '@/domain/income';
import { monthTotals } from '@/domain/aggregate';
import { useCatStyle } from '@/features/catstyle';
import { MonthNav } from '@/features/common';
import { fmtDate, monthShort, relativeDays } from '@/lib/format';
import { shiftMonth, useDerived } from '@/state/derived';
import { useTheme } from '@/theme/useTheme';
import { BarChart } from '@/ui/charts';
import { IconBadge } from '@/ui/Icon';
import {
  Amount,
  Button,
  Card,
  Divider,
  EmptyState,
  Pill,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';

export default function Income() {
  const { c } = useTheme();
  const router = useRouter();
  const cs = useCatStyle();
  const { d, isLoading } = useDerived();
  const go = (p: string) => router.push(p as never);
  if (isLoading || !d)
    return (
      <Screen title="Income" back={() => router.back()}>
        <Skeleton h={140} />
      </Screen>
    );
  const o = incomeOverview(d.recurring, d.txs, d.ym, d.data.keywords);
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(d.ym, i - 5));
  const series = months.map((m) => monthTotals(d.txs, m).income);
  const pctRecv = o.expectedMonthly ? o.receivedThisMonth / o.expectedMonthly : 0;
  return (
    <Screen
      title="Income & salary"
      subtitle="Everything that comes in"
      back={() => router.back()}
      action={<Button title="Record" icon="plus" variant="soft" onPress={() => go('/add?type=Income')} />}
    >
      <MonthNav />
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View>
            <T v="caption" muted>
              RECEIVED THIS MONTH
            </T>
            <Amount value={o.receivedThisMonth} v="display" tone="income" />
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T v="caption" muted>
              EXPECTED / MONTH
            </T>
            <Amount value={o.expectedMonthly} v="title" />
          </View>
        </View>
        {o.expectedMonthly ? (
          <>
            <ProgressBar value={pctRecv} color={c.income} />
            <T v="caption" muted>
              {Math.round(pctRecv * 100)}% of your usual monthly income has arrived
            </T>
          </>
        ) : (
          <T muted>
            No regular income saved yet. Add your salary below and FinTrack will track what is expected.
          </T>
        )}
        {o.nextPay ? (
          <Row
            title={`Next: ${o.nextPay.name}`}
            subtitle={`${fmtDate(o.nextPay.date)} · ${relativeDays(Math.round((Date.parse(o.nextPay.date) - Date.parse(d.today)) / 86_400_000))}`}
            left={<IconBadge name="cash-plus" color={c.income} />}
            right={<Amount value={o.nextPay.amount} tone="income" />}
          />
        ) : null}
      </Card>

      <SectionTitle
        icon="calendar-sync-outline"
        action={<Button title="Add / edit" variant="ghost" onPress={() => go('/entity/recurring')} />}
      >
        Regular income
      </SectionTitle>
      {o.sources.length === 0 ? (
        <EmptyState
          icon="briefcase-plus-outline"
          title="Add your salary"
          body="Tap Add / edit, then create a recurring item of type Income (salary, pension, pocket money, rent received)."
          action={<Button title="Add income source" onPress={() => go('/entity/recurring')} />}
        />
      ) : (
        <Card>
          {o.sources.map((s, i) => (
            <View key={s.name + i}>
              {i ? <Divider /> : null}
              <Row
                title={s.name}
                subtitle={`${s.frequency} · next ${fmtDate(s.nextDue)}`}
                left={<IconBadge name="briefcase-outline" color={c.income} />}
                right={<Amount value={s.expected} tone="income" />}
                rightSub={s.status === 'Expected' ? 'not yet received' : `received ${Math.round(s.received)}`}
              />
              <View style={{ paddingBottom: 8, alignItems: 'flex-start' }}>
                <Pill
                  label={s.status}
                  tone={s.status === 'Received' ? 'good' : s.status === 'Partly received' ? 'warn' : 'info'}
                />
              </View>
            </View>
          ))}
        </Card>
      )}

      <SectionTitle icon="chart-bar">Last 6 months</SectionTitle>
      <Card>
        <BarChart
          labels={months.map((m) => monthShort(Number(m.slice(5, 7)) - 1))}
          series={[{ name: 'Income', color: c.income, values: series }]}
          height={150}
          highlight={5}
        />
      </Card>

      <SectionTitle icon="shape-outline">Where this month's income came from</SectionTitle>
      <Card>
        {o.byCategory.length === 0 ? (
          <T muted>No income recorded this month yet.</T>
        ) : (
          o.byCategory.map((x, i) => (
            <View key={x.category}>
              {i ? <Divider /> : null}
              <Row
                title={x.category}
                left={<IconBadge name={cs.icon(x.category)} color={cs.color(x.category)} size={38} />}
                right={<Amount value={x.amount} tone="income" />}
              />
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}
