import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { buildRecap, recapPeriod, RecapKind } from '@/domain/recap';
import { Period } from '@/domain/reports';
import { addMonths, parseIso, toIso } from '@/lib/dates';
import { fmtDate, money, pct } from '@/lib/format';
import { sharePdf } from '@/services/reportExport';
import { reportHtml } from '@/services/reportHtml';
import { useCatStyle } from '@/features/catstyle';
import { useDerived } from '@/state/derived';
import { useFormatPrefs } from '@/state/prefs';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme/useTheme';
import { BarChart } from '@/ui/charts';
import { IconBadge } from '@/ui/Icon';
import {
  Amount,
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';
import { useToast } from '@/ui/toast';

const addDays = (iso: string, n: number) => toIso(new Date(parseIso(iso).getTime() + n * 86_400_000));
const KINDS: { k: RecapKind; label: string }[] = [
  { k: 'week', label: 'Week' },
  { k: 'month', label: 'Month' },
  { k: 'year', label: 'Year in review' },
];

/** The recap of a week or month, and the Year in Review. Opens from the weekly / monthly notification. */
export default function RecapScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const fmt = useFormatPrefs();
  const cs = useCatStyle();
  const params = useLocalSearchParams<{ kind?: string }>();
  const { d, isLoading } = useDerived();
  const profiles = useSession((s) => s.profiles);
  const activeId = useSession((s) => s.activeProfileId);
  const [kind, setKind] = useState<RecapKind>((params.kind as RecapKind) || 'week');
  /** 0 = the latest complete one, 1 = the one before, ... */
  const [back, setBack] = useState(0);
  const [busy, setBusy] = useState(false);
  const m = (n: number) => money(n, { ...fmt, hideAmounts: false, decimals: 0 });

  const period = useMemo<Period | undefined>(() => {
    if (!d) return undefined;
    const base = recapPeriod(kind, d.today);
    if (!back) return base;
    if (kind === 'week')
      return {
        ...base,
        from: addDays(base.from, -7 * back),
        to: addDays(base.to, -7 * back),
        label: `${back + 1} weeks ago`,
      };
    if (kind === 'month') {
      const from = addMonths(base.from, -back);
      const names = [
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December',
      ];
      return {
        from,
        to: addDays(addMonths(from, 1), -1),
        label: `${names[Number(from.slice(5, 7)) - 1]} ${from.slice(0, 4)}`,
      };
    }
    const y = Number(base.from.slice(0, 4)) - back;
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y) };
  }, [d, kind, back]);

  const recap = useMemo(
    () =>
      d && period
        ? buildRecap({
            kind,
            today: d.today,
            txs: d.txs,
            rules: d.data.keywords,
            accounts: d.data.accounts,
            fmt: m,
            period,
          })
        : null,
    [d, kind, period], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (isLoading || !d || !recap)
    return (
      <Screen title="Recap" back={() => router.back()}>
        <Skeleton h={200} />
      </Screen>
    );

  const r = recap.report;
  const t = r.totals;
  const p = r.prevTotals;
  const y = recap.year;
  const sharePage = async () => {
    setBusy(true);
    try {
      const owner = profiles.find((x) => x.id === activeId)?.name;
      await sharePdf(
        reportHtml({ report: r, fmt, owner, colorOf: cs.color }),
        `FinTrack-${recap.title.replace(/\s+/g, '-')}`,
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not share', { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const change = (cur: number, prev?: number, goodUp = true) => {
    if (!prev) return null;
    const ch = (cur - prev) / prev;
    if (Math.abs(ch) < 0.005) return null;
    return (
      <T v="caption" color={ch > 0 === goodUp ? c.income : c.expense}>
        {ch > 0 ? '▲' : '▼'} {Math.abs(Math.round(ch * 100))}%
      </T>
    );
  };

  return (
    <Screen
      title={recap.title}
      subtitle={`${fmtDate(recap.period.from)} to ${fmtDate(recap.period.to)}`}
      back={() => router.back()}
    >
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {KINDS.map((k) => (
          <Chip
            key={k.k}
            label={k.label}
            selected={kind === k.k}
            onPress={() => {
              setKind(k.k);
              setBack(0);
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <IconButton icon="chevron-left" label="Earlier" onPress={() => setBack(back + 1)} />
        <T v="headline">{recap.period.label}</T>
        <IconButton icon="chevron-right" label="Later" onPress={() => setBack(Math.max(0, back - 1))} />
      </View>

      <Banner
        tone={t.net >= 0 ? 'good' : 'warn'}
        title={kind === 'year' ? 'Your year in numbers' : 'In short'}
        body={recap.body}
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Earned
          </T>
          <Amount value={t.income} v="title" tone="income" opts={{ compact: true }} />
          {change(t.income, p?.income)}
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Spent
          </T>
          <Amount value={t.expense} v="title" tone="expense" opts={{ compact: true }} />
          {change(t.expense, p?.expense, false)}
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Saved
          </T>
          <Amount value={t.net} v="title" opts={{ compact: true }} />
          <T v="caption" muted>
            {t.income ? `${pct(t.savingsRate)} of income` : ' '}
          </T>
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Invested
          </T>
          <Amount value={t.invested} v="title" opts={{ compact: true }} />
        </Card>
      </View>

      {r.stats.txCount ? (
        <>
          <SectionTitle>{kind === 'year' ? 'Month by month' : 'Day by day'}</SectionTitle>
          <Card>
            <BarChart
              labels={r.buckets.map((b) => b.label)}
              series={[
                { name: 'Income', color: c.income, values: r.buckets.map((b) => b.income) },
                { name: 'Expenses', color: c.expense, values: r.buckets.map((b) => b.expense) },
              ]}
            />
          </Card>

          {y ? (
            <>
              <SectionTitle icon="trophy-outline">Highlights of the year</SectionTitle>
              <Card style={{ paddingVertical: 2 }}>
                {y.bestMonth ? (
                  <Row
                    title="Best month"
                    subtitle={y.bestMonth.month}
                    right={<Amount value={y.bestMonth.net} tone="income" />}
                    left={<IconBadge name="medal-outline" color={c.income} size={36} />}
                  />
                ) : null}
                {y.topSpendMonth ? (
                  <>
                    <Divider />
                    <Row
                      title="Biggest spending month"
                      subtitle={y.topSpendMonth.month}
                      right={<Amount value={y.topSpendMonth.expense} tone="expense" />}
                      left={<IconBadge name="fire" color={c.expense} size={36} />}
                    />
                  </>
                ) : null}
                {y.biggestExpense ? (
                  <>
                    <Divider />
                    <Row
                      title="Biggest single expense"
                      subtitle={`${y.biggestExpense.note || y.biggestExpense.category} · ${fmtDate(y.biggestExpense.date)}`}
                      right={<Amount value={y.biggestExpense.amount} />}
                      left={<IconBadge name="cash-remove" color={c.accent} size={36} />}
                    />
                  </>
                ) : null}
                <Divider />
                <Row
                  title="Longest no-spend streak"
                  subtitle={`${y.longestNoSpendStreak} day${y.longestNoSpendStreak === 1 ? '' : 's'} in a row`}
                  left={<IconBadge name="leaf" color={c.income} size={36} />}
                />
                {y.topPayment ? (
                  <>
                    <Divider />
                    <Row
                      title="Most used way to pay"
                      subtitle={y.topPayment.label}
                      right={<Amount value={y.topPayment.value} />}
                      left={<IconBadge name="wallet-outline" color={c.primary} size={36} />}
                    />
                  </>
                ) : null}
                <Divider />
                <Row
                  title="Cash & bank changed by"
                  subtitle="over the year"
                  right={<Amount value={y.balanceChange} />}
                  left={<IconBadge name="chart-line" color={c.primary} size={36} />}
                />
              </Card>
            </>
          ) : null}

          <SectionTitle>Where it went</SectionTitle>
          <Card style={{ paddingVertical: 2 }}>
            {r.expenseCats.slice(0, 6).map((x, i) => (
              <View key={x.category}>
                {i ? <Divider /> : null}
                <Row
                  title={x.category}
                  subtitle={pct(x.share)}
                  left={<IconBadge name={cs.icon(x.category)} color={cs.color(x.category)} size={36} />}
                  right={<Amount value={x.amount} />}
                />
              </View>
            ))}
          </Card>

          {r.insights.length ? (
            <>
              <SectionTitle icon="lightbulb-on-outline">Things we noticed</SectionTitle>
              <Card style={{ gap: 8 }}>
                {r.insights.map((line) => (
                  <T key={line}>• {line}</T>
                ))}
              </Card>
            </>
          ) : null}
          <Button title="Share as PDF" icon="file-pdf-box" onPress={() => void sharePage()} loading={busy} />
        </>
      ) : null}
    </Screen>
  );
}
