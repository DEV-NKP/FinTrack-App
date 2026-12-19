import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { CashEvent } from '@/domain/cashflow';
import { fmtDate, money, monthShort } from '@/lib/format';
import { forecastOf, suggestionsOf } from '@/state/forecastFromDerived';
import { useDerived } from '@/state/derived';
import { useFormatPrefs, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { ForecastChart } from '@/ui/charts';
import { NumberField } from '@/ui/fields';
import { IconBadge } from '@/ui/Icon';
import { Amount, Banner, Card, Chip, Divider, Row, Screen, SectionTitle, Skeleton, T } from '@/ui/primitives';

const KIND_ICON: Record<CashEvent['kind'], string> = {
  income: 'cash-plus',
  bill: 'calendar-sync-outline',
  emi: 'bank-outline',
  goal: 'flag-checkered',
  dps: 'piggy-bank-outline',
  maturity: 'bank-transfer-in',
  due: 'clipboard-alert-outline',
};
const SUGGESTION_ICON: Record<string, string> = {
  warning: 'alert-outline',
  emergency: 'shield-check-outline',
  invest: 'sprout-outline',
  dps: 'piggy-bank-outline',
  maturity: 'bank-transfer-in',
  idle: 'sleep',
};

/** 90-day cash-flow forecast: where your cash is heading, the day it may run low, and what to do with spare money. */
export default function Forecast() {
  const { c } = useTheme();
  const router = useRouter();
  const fmt = useFormatPrefs();
  const prefs = usePrefs();
  const { d, isLoading } = useDerived();
  const [days, setDays] = useState(90);
  const m = (n: number) => money(n, { ...fmt, hideAmounts: false, decimals: 0 });

  const f = useMemo(
    () => (d ? forecastOf(d, prefs.forecastBuffer, days) : null),
    [d, prefs.forecastBuffer, days],
  );
  const ideas = useMemo(
    () => (d && f ? suggestionsOf(d, f, prefs.assumedRate, m) : []),
    [d, f, prefs.assumedRate],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  if (isLoading || !d || !f)
    return (
      <Screen title="Cash forecast" back={() => router.back()}>
        <Skeleton h={220} />
      </Screen>
    );

  const w = f.warningCautious;
  const we = f.warningExpected;
  const warnIndex = w.date ? f.points.findIndex((p) => p.date === w.date) : null;
  const upcoming = f.events
    .filter((e) => e.date <= f.points[Math.min(45, f.points.length - 1)]!.date)
    .slice(0, 40);

  const tone = we.level !== 'none' ? 'bad' : w.level !== 'none' ? 'warn' : 'good';
  const headline =
    we.level !== 'none'
      ? `Cash may run ${we.level === 'negative' ? 'out' : 'low'} on ${fmtDate(we.date!)}`
      : w.level !== 'none'
        ? `Careful around ${fmtDate(w.date!)}`
        : `You look safe for the next ${days} days`;
  const detail =
    we.level !== 'none'
      ? `Even with everything arriving as planned, your balance goes ${we.level === 'negative' ? 'below zero' : `under ${m(f.buffer)}`}. Lowest point: ${m(f.lowestExpected.balance)} on ${fmtDate(f.lowestExpected.date)}.`
      : w.level !== 'none'
        ? `If you spend a bit more than usual and uncertain money (like an FDR payout) is late, the balance goes ${w.level === 'negative' ? 'below zero' : `under ${m(f.buffer)}`}. Lowest in that case: ${m(f.lowestCautious.balance)}.`
        : `Your lowest expected balance is ${m(f.lowestExpected.balance)} on ${fmtDate(f.lowestExpected.date)}, even in the cautious case ${m(f.lowestCautious.balance)}.`;

  return (
    <Screen title="Cash forecast" subtitle="Where your money is heading" back={() => router.back()}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[30, 60, 90].map((n) => (
          <Chip key={n} label={`${n} days`} selected={days === n} onPress={() => setDays(n)} />
        ))}
      </View>

      <Banner tone={tone} title={headline} body={detail} />
      {f.safeDailySpend !== null ? (
        <Banner
          tone="warn"
          title={`Keep everyday spending near ${m(f.safeDailySpend)} a day`}
          body={`You usually spend about ${m(f.dailyFlex)} a day outside bills. Staying under this keeps you above ${f.buffer > 0 ? m(f.buffer) : 'zero'}.`}
        />
      ) : null}

      <Card style={{ gap: 8 }}>
        <ForecastChart
          labels={f.points.map(
            (p) => `${Number(p.date.slice(8, 10))} ${monthShort(Number(p.date.slice(5, 7)) - 1)}`,
          )}
          expected={f.points.map((p) => p.expected)}
          cautious={f.points.map((p) => p.cautious)}
          buffer={f.buffer}
          warnIndex={warnIndex !== null && warnIndex >= 0 ? warnIndex : null}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
          <T v="caption" color={c.primary}>
            ━ Expected
          </T>
          <T v="caption" color={c.warn}>
            ┅ Cautious (spend 25% more, no FDR payouts)
          </T>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Cash today
          </T>
          <Amount value={f.startBalance} v="title" opts={{ compact: true }} />
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>{`In ${days} days (expected)`}</T>
          <Amount value={f.endExpected} v="title" opts={{ compact: true }} />
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Lowest (cautious)
          </T>
          <Amount value={f.lowestCautious.balance} v="title" opts={{ compact: true }} />
          <T v="caption" muted>
            {fmtDate(f.lowestCautious.date)}
          </T>
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Everyday spending
          </T>
          <Amount value={f.dailyFlex} v="title" opts={{ compact: true }} />
          <T v="caption" muted>
            per day, outside bills
          </T>
        </Card>
      </View>

      <Card style={{ gap: 6 }}>
        <NumberField
          opsBar
          label="Keep at least (your safety buffer)"
          value={prefs.forecastBuffer}
          onChange={(n) => prefs.set({ forecastBuffer: n })}
        />
        <T v="caption" muted>
          The forecast warns you when your cash may go under this amount.
        </T>
      </Card>

      <SectionTitle icon="lightbulb-on-outline">Ideas for your money</SectionTitle>
      {ideas.length ? (
        ideas.map((s) => (
          <Card key={s.id} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <IconBadge
                name={SUGGESTION_ICON[s.kind] ?? 'lightbulb-outline'}
                color={s.kind === 'warning' ? c.expense : c.income}
                size={40}
              />
              <T v="headline" style={{ flex: 1 }}>
                {s.title}
              </T>
            </View>
            <T muted>{s.body}</T>
          </Card>
        ))
      ) : (
        <Card>
          <T muted>
            No spare money to suggest right now. When your forecast shows cash you will not need, ideas appear
            here.
          </T>
        </Card>
      )}
      <Card style={{ gap: 4 }}>
        <NumberField
          label="Rate used when you have no FDR of your own"
          percent
          value={prefs.assumedRate}
          onChange={(n) => prefs.set({ assumedRate: n })}
        />
        <T v="caption" muted>
          Ideas are for planning only, not financial advice. Check current rates and terms with your bank.
        </T>
      </Card>

      <SectionTitle icon="calendar-clock-outline">Coming up</SectionTitle>
      <Card style={{ paddingVertical: 2 }}>
        {upcoming.length === 0 ? (
          <T muted style={{ padding: 12 }}>
            No known payments in the next 45 days.
          </T>
        ) : null}
        {upcoming.map((e, i) => (
          <View key={`${e.date}-${e.label}-${i}`}>
            {i ? <Divider /> : null}
            <Row
              title={e.label}
              subtitle={`${fmtDate(e.date)}${e.certain ? '' : ' · not certain'}`}
              left={
                <IconBadge name={KIND_ICON[e.kind]} color={e.amount >= 0 ? c.income : c.accent} size={36} />
              }
              right={<Amount value={e.amount} />}
            />
          </View>
        ))}
      </Card>

      <SectionTitle>Month by month</SectionTitle>
      <Card style={{ paddingVertical: 2 }}>
        {f.monthly.map((x, i) => (
          <View key={x.month}>
            {i ? <Divider /> : null}
            <Row
              title={x.month}
              subtitle={`In ${m(x.income)} · Out ${m(x.outflow)}`}
              right={<Amount value={x.income - x.outflow} />}
            />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
