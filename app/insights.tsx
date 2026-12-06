import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { forecast, whatIfGoal } from '@/domain/insights';
import { fmtDate, money, pct } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { useFormatPrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { AreaChart, Ring } from '@/ui/charts';
import {
  Amount,
  Button,
  Card,
  Chip,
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
import { TxRow } from '@/features/common';

export default function Insights() {
  const { c } = useTheme();
  const router = useRouter();
  const f = useFormatPrefs();
  const { d, isLoading } = useDerived();
  const [days, setDays] = useState<30 | 60 | 90>(30);
  const [goalRow, setGoalRow] = useState<number | null>(null);
  const [extra, setExtra] = useState(2000);
  const fc = useMemo(
    () =>
      d
        ? forecast({
            today: d.today,
            days,
            liquid: d.safe.liquid,
            txs: d.txs,
            recurring: d.recurring,
            loans: d.loans,
            investments: d.investments,
          })
        : null,
    [d, days],
  );
  if (isLoading || !d || !fc)
    return (
      <Screen title="Insights" back={() => router.back()}>
        <Skeleton h={160} />
        <Skeleton />
      </Screen>
    );
  const s = d.safe;
  const goal = d.goals.find((g) => g.row === (goalRow ?? d.goals[0]?.row));
  const wi = goal ? whatIfGoal(goal, extra, d.today) : null;
  const h = d.health;
  return (
    <Screen title="Insights" back={() => router.back()}>
      <Card style={{ gap: 10 }}>
        <T v="caption" muted>
          SAFE TO SPEND
        </T>
        <Amount value={s.safe} v="display" color={s.safe < 0 ? c.expense : c.income} />
        <T muted>
          ≈ {money(s.perDay, f)} per day until your next income on {fmtDate(s.nextIncomeDate)} (
          {s.daysToIncome} days)
        </T>
        <Divider />
        <Row title="Spendable balance" right={<Amount value={s.liquid} />} />
        <Row title="Bills & EMIs before next income" right={<Amount value={-s.dueBeforeIncome} />} />
        <Row title="Sinking fund to hold (periodic costs)" right={<Amount value={-s.sinking} />} />
        <T v="caption" muted>
          Exclude savings accounts in Settings, then Defaults to keep reserves out of this number.
        </T>
      </Card>

      <SectionTitle>Cash-flow forecast</SectionTitle>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([30, 60, 90] as const).map((n) => (
          <Chip key={n} label={`${n} days`} selected={days === n} onPress={() => setDays(n)} />
        ))}
      </View>
      <Card style={{ gap: 8 }}>
        <AreaChart
          values={fc.points.map((p) => p.balance)}
          color={fc.min.balance < 0 ? c.expense : c.primary}
          zeroLine
        />
        <T muted>
          Lowest point:{' '}
          <T v="headline" color={fc.min.balance < 0 ? c.expense : c.text}>
            {money(fc.min.balance, f)}
          </T>{' '}
          on {fmtDate(fc.min.date)}
        </T>
        {fc.min.balance < 0 ? (
          <Pill label="Balance could go negative - plan ahead" tone="bad" />
        ) : (
          <Pill label="Looks healthy" tone="good" />
        )}
        {fc.events.slice(0, 8).map((e, i) => (
          <Row
            key={i}
            title={e.label}
            subtitle={fmtDate(e.date)}
            right={<Amount value={e.amount} tone="auto" opts={{ sign: true }} />}
          />
        ))}
        <T v="caption" muted>
          Uses your recurring items, EMIs, investment maturities and your 90-day average everyday spending.
        </T>
      </Card>

      <SectionTitle>Financial health</SectionTitle>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Ring
            progress={h.score / 100}
            size={110}
            color={h.score >= 75 ? c.income : h.score >= 50 ? c.warn : c.expense}
          >
            <T v="title">{h.score}</T>
            <T v="caption" muted>
              of 100
            </T>
          </Ring>
          <T style={{ flex: 1 }}>{h.tip}</T>
        </View>
        {h.parts.map((p) => (
          <View key={p.key} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T v="headline">{p.label}</T>
              <T muted>{pct(p.score)}</T>
            </View>
            <ProgressBar value={p.score} status={p.score > 0.7 ? 'ok' : p.score > 0.4 ? 'warn' : 'bad'} />
            <T v="caption" muted>
              {p.detail}
            </T>
          </View>
        ))}
      </Card>

      <SectionTitle>Unusual spending (last 30 days)</SectionTitle>
      <Card>
        {d.anomalies.length === 0 ? (
          <T muted>Nothing unusual in the last 30 days.</T>
        ) : (
          d.anomalies.map((a, i) => (
            <View key={a.tx.id || a.tx.row}>
              {i ? <Divider /> : null}
              <TxRow
                t={a.tx}
                rules={d.data.keywords}
                onPress={() => router.push(`/add?id=${a.tx.id}` as never)}
              />
              <T v="caption" color={c.warn}>
                {a.reason}
              </T>
            </View>
          ))
        )}
      </Card>
      {d.dupes.length ? (
        <>
          <SectionTitle>Possible duplicates</SectionTitle>
          <Card>
            {d.dupes.map((g, i) => (
              <View key={i}>
                <Row
                  title={g[0]!.note || g[0]!.type}
                  subtitle={`${g.length}× on ${fmtDate(g[0]!.date)}`}
                  right={<Amount value={g[0]!.amount} />}
                  onPress={() => router.push(`/add?id=${g[0]!.id}` as never)}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle>What-if: save a bit more</SectionTitle>
      {d.goals.length === 0 ? (
        <EmptyState
          title="Add a goal first"
          action={<Button title="Add goal" onPress={() => router.push('/entity/goals' as never)} />}
        />
      ) : (
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {d.goals.map((g) => (
              <Chip
                key={g.row}
                label={g.name}
                selected={g.row === goal?.row}
                onPress={() => setGoalRow(g.row)}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Button title="−500" variant="soft" onPress={() => setExtra(Math.max(0, extra - 500))} />
            <View style={{ alignItems: 'center' }}>
              <T v="caption" muted>
                extra per month
              </T>
              <Amount value={extra} v="title" />
            </View>
            <Button title="+500" variant="soft" onPress={() => setExtra(extra + 500)} />
          </View>
          {wi ? (
            <T>
              {wi.monthsNow ? `Now: ${wi.monthsNow} months` : 'No plan set'} With the extra saving:{' '}
              <T v="headline" color={c.income}>
                {wi.monthsWith ?? '-'} months
              </T>
              {wi.monthsNow && wi.monthsWith ? ` (${wi.monthsNow - wi.monthsWith} sooner)` : ''}
            </T>
          ) : null}
        </Card>
      )}
    </Screen>
  );
}
