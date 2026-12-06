import { File, Paths } from 'expo-file-system';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  balanceSeries,
  categoryTrend,
  dayTotals,
  monthlyTrend,
  monthsIn,
  paymentMix,
  Period,
  PeriodKind,
  periodFor,
  periodTotals,
  toCsv,
  topNotes,
  weekdayTotals,
  inPeriod,
} from '@/domain/reports';
import { resolveCategory } from '@/domain/aggregate';
import { addMonths } from '@/lib/dates';
import { fmtDate, monthShort, pct } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { usePrefs } from '@/state/prefs';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { AreaChart, BarChart, Donut, Heatmap, Sparkline } from '@/ui/charts';
import { useCatStyle } from '@/features/catstyle';
import { IconBadge } from '@/ui/Icon';
import {
  Amount,
  Button,
  IconButton,
  Card,
  Chip,
  Divider,
  EmptyState,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';
import { useToast } from '@/ui/toast';

const KINDS: { k: PeriodKind; label: string }[] = [
  { k: 'month', label: 'Month' },
  { k: 'quarter', label: 'Quarter' },
  { k: 'year', label: 'Year' },
  { k: 'fiscal', label: 'Fiscal yr' },
  { k: 'last90', label: '90 days' },
];
const STEP: Record<PeriodKind, number> = { month: 1, quarter: 3, year: 12, fiscal: 12, last90: 3, custom: 1 };

export default function Reports() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { d, isLoading } = useDerived();
  const prefs = usePrefs();
  const cs = useCatStyle();
  const [kind, setKind] = useState<PeriodKind>('month');
  const [ref, setRef] = useState(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-15`,
  );
  const today = d?.today ?? ref;
  const period: Period = useMemo(
    () => periodFor(kind, kind === 'last90' ? today : ref, prefs.fiscalStartMonth),
    [kind, ref, today, prefs.fiscalStartMonth],
  );
  const r = useMemo(() => {
    if (!d) return null;
    const txs = d.txs,
      rules = d.data.keywords,
      tot = periodTotals(txs, period);
    const trend = monthlyTrend(txs, period),
      months = monthsIn(period);
    const cats = new Map<string, number>();
    for (const t of inPeriod(txs, period))
      if (t.type === 'Expense') {
        const k = resolveCategory(t, rules);
        cats.set(k, (cats.get(k) ?? 0) + t.amount);
      }
    const catList = [...cats.entries()]
      .map(([category, spent]) => ({ category, spent }))
      .sort((a, b) => b.spent - a.spent);
    const heatYm = (period.to < d.today ? period.to : d.today).slice(0, 7);
    return {
      tot,
      trend,
      months,
      catList,
      ctrend: categoryTrend(txs, period, rules, 5),
      pay: paymentMix(txs, period),
      notes: topNotes(txs, period),
      wk: weekdayTotals(txs, period),
      heat: { ym: heatYm, totals: dayTotals(txs, { from: `${heatYm}-01`, to: `${heatYm}-31`, label: '' }) },
      bal: balanceSeries(d.data.accounts, txs, months),
      count: inPeriod(txs, period).length,
    };
  }, [d, period]);
  if (isLoading || !d || !r)
    return (
      <Screen title="Reports">
        <Skeleton h={200} />
        <Skeleton />
      </Screen>
    );
  const labels = r.months.map((m) => monthShort(Number(m.slice(5, 7)) - 1));
  const exportCsv = async () => {
    try {
      const file = new File(Paths.cache, `fintrack-${period.label.replace(/\W+/g, '_')}.csv`);
      file.create({ overwrite: true });
      file.write(toCsv(inPeriod(d.txs, period), d.data.keywords));
      if (await Sharing.isAvailableAsync())
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export transactions' });
      else toast(`Saved to ${file.uri}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Export failed', { tone: 'error' });
    }
  };
  const move = (n: number) => setRef(addMonths(ref, n * STEP[kind]));
  const total = r.catList.reduce((s, x) => s + x.spent, 0);
  const slices = r.catList
    .slice(0, 6)
    .map((x) => ({ label: x.category, value: x.spent, color: cs.color(x.category) }));
  const rest = total - slices.reduce((s, x) => s + x.value, 0);
  if (rest > 0) slices.push({ label: 'Others', value: rest, color: c.textMuted });
  const wkMax = Math.max(1, ...r.wk);

  return (
    <Screen
      title="Reports"
      subtitle={period.label}
      action={<Button title="Export" icon="export-variant" variant="soft" onPress={() => void exportCsv()} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {KINDS.map((k) => (
          <Chip key={k.k} label={k.label} selected={kind === k.k} onPress={() => setKind(k.k)} />
        ))}
      </View>
      {kind !== 'last90' ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <IconButton icon="chevron-left" label="Previous period" onPress={() => move(-1)} />
          <View style={{ alignItems: 'center' }}>
            <T v="headline">{period.label}</T>
            <T v="caption" muted>
              {fmtDate(period.from)} to {fmtDate(period.to)}
            </T>
          </View>
          <IconButton icon="chevron-right" label="Next period" onPress={() => move(1)} />
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        {[
          ['Income', r.tot.income, 'income'],
          ['Expenses', r.tot.expense, 'expense'],
          ['Net', r.tot.net, undefined],
          ['Invested', r.tot.invested, undefined],
        ].map(([l, v, tone]) => (
          <Card key={l as string} style={{ flex: 1, minWidth: '47%' }}>
            <T v="caption" muted>
              {l as string}
            </T>
            <Amount
              value={v as number}
              v="title"
              tone={tone as 'income' | 'expense' | undefined}
              opts={{ compact: true }}
            />
          </Card>
        ))}
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Savings rate
          </T>
          <T v="title">{r.tot.income ? pct(r.tot.savingsRate, 1) : '-'}</T>
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Transactions
          </T>
          <T v="title">{r.count}</T>
        </Card>
      </View>
      {r.count === 0 ? (
        <EmptyState title="No data in this period" />
      ) : (
        <>
          <SectionTitle>Income vs expenses</SectionTitle>
          <Card>
            <BarChart
              labels={labels}
              series={[
                { name: 'Income', color: c.income, values: r.trend.map((t) => t.income) },
                { name: 'Expenses', color: c.expense, values: r.trend.map((t) => t.expense) },
              ]}
            />
          </Card>
          <SectionTitle>Net savings by month</SectionTitle>
          <Card>
            <BarChart
              labels={labels}
              series={[{ name: 'Net', color: c.primary, values: r.trend.map((t) => Math.max(0, t.net)) }]}
              height={140}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
              {r.trend.slice(-6).map((t) => (
                <T key={t.ym} v="caption" muted>
                  {t.income ? pct(t.savingsRate) : '-'}
                </T>
              ))}
            </View>
            <T v="caption" muted>
              Savings rate, last months
            </T>
          </Card>
          <SectionTitle>Where the money went</SectionTitle>
          <Card style={{ alignItems: 'center', gap: space.lg }}>
            <Donut
              slices={slices}
              center={
                <>
                  <T v="caption" muted>
                    Spent
                  </T>
                  <Amount value={total} v="headline" opts={{ compact: true }} />
                </>
              }
            />
            <View style={{ alignSelf: 'stretch' }}>
              {r.catList.map((x, i) => (
                <View key={x.category}>
                  {i ? <Divider /> : null}
                  <Row
                    title={x.category}
                    subtitle={pct(total ? x.spent / total : 0)}
                    left={<IconBadge name={cs.icon(x.category)} color={cs.color(x.category)} size={36} />}
                    right={<Amount value={x.spent} />}
                    onPress={() =>
                      router.push(
                        `/(tabs)/transactions?cat=${encodeURIComponent(x.category)}&from=${period.from}&to=${period.to}` as never,
                      )
                    }
                  />
                </View>
              ))}
            </View>
          </Card>
          <SectionTitle>Top categories over time</SectionTitle>
          <Card>
            {r.ctrend.rows.map((row, i) => (
              <View key={row.category}>
                {i ? <Divider /> : null}
                <Row
                  title={row.category}
                  subtitle={`avg ${Math.round(row.total / Math.max(1, r.months.length))}/mo`}
                  right={
                    <Sparkline values={row.values} color={cs.color(row.category)} width={90} height={30} />
                  }
                  rightSub={`${Math.round(row.total)}`}
                />
              </View>
            ))}
          </Card>
          <SectionTitle>{`Daily spending · ${r.heat.ym}`}</SectionTitle>
          <Card>
            <Heatmap ym={r.heat.ym} totals={r.heat.totals} color={c.expense} />
          </Card>
          <SectionTitle>Weekday pattern</SectionTitle>
          <Card style={{ gap: 8 }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((n, i) => (
              <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T v="caption" muted style={{ width: 30 }}>
                  {n}
                </T>
                <View style={{ flex: 1 }}>
                  <ProgressBar value={(r.wk[i] ?? 0) / wkMax} color={c.primary} />
                </View>
                <Amount value={r.wk[i] ?? 0} v="caption" opts={{ compact: true }} />
              </View>
            ))}
          </Card>
          <SectionTitle>Payment methods</SectionTitle>
          <Card>
            {r.pay.map((p, i) => (
              <View key={p.label}>
                {i ? <Divider /> : null}
                <Row
                  title={p.label}
                  subtitle={pct(total ? p.value / total : 0)}
                  right={<Amount value={p.value} />}
                />
              </View>
            ))}
          </Card>
          <SectionTitle>Biggest repeat spends</SectionTitle>
          <Card>
            {r.notes.map((n, i) => (
              <View key={n.note}>
                {i ? <Divider /> : null}
                <Row title={n.note} subtitle={`${n.count}×`} right={<Amount value={n.total} />} />
              </View>
            ))}
          </Card>
          <SectionTitle>Cash & bank balance (month-end)</SectionTitle>
          <Card>
            <AreaChart values={r.bal} labels={labels} color={c.primary} zeroLine />
          </Card>
        </>
      )}
    </Screen>
  );
}
