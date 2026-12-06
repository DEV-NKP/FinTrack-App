import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { accountIcon } from '@/domain/categoryMeta';
import { addMonths } from '@/lib/dates';
import { balanceSeries } from '@/domain/reports';
import { monthShort, pct } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { useTheme } from '@/theme/useTheme';
import { AreaChart, Donut } from '@/ui/charts';
import { IconBadge } from '@/ui/Icon';
import { Amount, Card, Divider, Row, Screen, SectionTitle, Skeleton, T } from '@/ui/primitives';

export default function NetWorth() {
  const { c } = useTheme();
  const router = useRouter();
  const { d, isLoading } = useDerived();
  if (isLoading || !d)
    return (
      <Screen title="Net worth" back={() => router.back()}>
        <Skeleton h={200} />
      </Screen>
    );
  const assets = d.totalBalance + d.investValue;
  const months = Array.from({ length: 12 }, (_, i) =>
    addMonths(`${d.today.slice(0, 7)}-01`, i - 11).slice(0, 7),
  );
  const bal = balanceSeries(d.data.accounts, d.txs, months);
  const slices = [
    ...d.data.accounts.map((a, i) => ({
      label: a.name,
      value: Math.max(0, d.balances[a.name] ?? 0),
      color: ['#2F6BFF', '#14B8A6', '#6366F1', '#22C55E', '#38BDF8', '#8E4EC6'][i % 6]!,
    })),
    { label: 'Investments', value: d.investValue, color: c.invest },
  ].filter((s) => s.value > 0);
  return (
    <Screen title="Net worth" subtitle="What you own minus what you owe" back={() => router.back()}>
      <Card style={{ gap: 6 }}>
        <T v="caption" muted>
          NET WORTH
        </T>
        <Amount value={d.netWorth} v="display" color={d.netWorth < 0 ? c.expense : c.text} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View>
            <T v="caption" muted>
              Assets
            </T>
            <Amount value={assets} tone="income" />
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T v="caption" muted>
              Debts
            </T>
            <Amount value={-d.loanOut} tone="expense" />
          </View>
        </View>
      </Card>
      <SectionTitle icon="chart-donut">What you own</SectionTitle>
      <Card style={{ alignItems: 'center', gap: 12 }}>
        <Donut
          slices={slices}
          center={
            <>
              <T v="caption" muted>
                Assets
              </T>
              <Amount value={assets} v="headline" opts={{ compact: true }} />
            </>
          }
        />
        <View style={{ alignSelf: 'stretch' }}>
          {slices.map((s, i) => (
            <View key={s.label}>
              {i ? <Divider /> : null}
              <Row
                title={s.label}
                subtitle={pct(assets ? s.value / assets : 0)}
                left={
                  <IconBadge
                    name={
                      s.label === 'Investments'
                        ? 'sprout-outline'
                        : accountIcon(
                            d.data.accounts.find((a) => a.name === s.label)?.type ?? 'Bank',
                            s.label,
                          )
                    }
                    color={s.color}
                    size={38}
                  />
                }
                right={<Amount value={s.value} />}
              />
            </View>
          ))}
        </View>
      </Card>
      <SectionTitle icon="bank-outline">What you owe</SectionTitle>
      <Card>
        {d.loans.length === 0 ? (
          <T muted>No loans recorded.</T>
        ) : (
          d.loans.map((l, i) => (
            <View key={l.row}>
              {i ? <Divider /> : null}
              <Row
                title={l.name}
                subtitle={`${l.paid}/${l.tenureMonths} EMIs paid`}
                left={<IconBadge name="bank-outline" color={c.expense} size={38} />}
                right={<Amount value={-l.outstanding} tone="expense" />}
              />
            </View>
          ))
        )}
      </Card>
      <SectionTitle icon="chart-line">Cash & bank, last 12 months</SectionTitle>
      <Card>
        <AreaChart
          values={bal}
          labels={months.map((m) => monthShort(Number(m.slice(5, 7)) - 1))}
          color={c.primary}
          zeroLine
        />
      </Card>
    </Screen>
  );
}
