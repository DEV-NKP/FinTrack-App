import { File, Paths } from 'expo-file-system';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { buildReport, Grain } from '@/domain/reportBuilder';
import { categoryTrend, dayTotals, inPeriod, Period, PeriodKind, periodFor, toCsv } from '@/domain/reports';
import { useCatStyle } from '@/features/catstyle';
import { addMonths, daysBetween, parseIso, toIso } from '@/lib/dates';
import { fmtDate, money, pct } from '@/lib/format';
import { downloadPdf, printReport, saveToDevice, sharePdf } from '@/services/reportExport';
import { forecastOf } from '@/state/forecastFromDerived';
import { reportHtml } from '@/services/reportHtml';
import { reportDoc } from '@/domain/statements';
import { downloadXlsx, shareXlsx } from '@/services/xlsxExport';
import { useSession } from '@/state/session';
import { useDerived } from '@/state/derived';
import { useFormatPrefs, usePrefs } from '@/state/prefs';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { AreaChart, BarChart, Donut, Heatmap, Sparkline } from '@/ui/charts';
import { DateField, SwitchRow } from '@/ui/fields';
import { IconBadge } from '@/ui/Icon';
import {
  Amount,
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  IconButton,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';
import { useToast } from '@/ui/toast';

const KINDS: { k: PeriodKind; label: string }[] = [
  { k: 'day', label: 'Day' },
  { k: 'week', label: 'Week' },
  { k: 'month', label: 'Month' },
  { k: 'quarter', label: 'Quarter' },
  { k: 'year', label: 'Year' },
  { k: 'fiscal', label: 'Fiscal yr' },
  { k: 'last30', label: '30 days' },
  { k: 'last90', label: '90 days' },
  { k: 'all', label: 'All time' },
  { k: 'custom', label: 'Custom' },
];
/** Kinds you can step back and forward through with the arrows. */
const STEPPABLE: PeriodKind[] = ['day', 'week', 'month', 'quarter', 'year', 'fiscal'];
const GRAIN_NAME: Record<Grain, string> = { day: 'day', week: 'week', month: 'month', year: 'year' };

const addDays = (iso: string, n: number) => toIso(new Date(parseIso(iso).getTime() + n * 86_400_000));
/** Moves the reference date by one period of the chosen kind. */
const shift = (kind: PeriodKind, ref: string, n: number): string =>
  kind === 'day'
    ? addDays(ref, n)
    : kind === 'week'
      ? addDays(ref, 7 * n)
      : addMonths(ref, n * (kind === 'month' ? 1 : kind === 'quarter' ? 3 : 12));

export default function Reports() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { d, isLoading } = useDerived();
  const prefs = usePrefs();
  const fmt = useFormatPrefs();
  const cs = useCatStyle();
  const profiles = useSession((s) => s.profiles);
  const activeId = useSession((s) => s.activeProfileId);
  const [kind, setKind] = useState<PeriodKind>('month');
  const today = d?.today ?? toIso(new Date());
  const [ref, setRef] = useState(today);
  const [custom, setCustom] = useState<{ from: string; to: string }>({
    from: addDays(today, -29),
    to: today,
  });
  const [exportOpen, setExportOpen] = useState(false);
  const [withForecast, setWithForecast] = useState(true);
  const [busy, setBusy] = useState(false);

  const firstDate = useMemo(
    () => (d?.txs.length ? d.txs.reduce((m, t) => (t.date < m ? t.date : m), d.txs[0]!.date) : today),
    [d, today],
  );
  const period: Period = useMemo(() => {
    if (kind === 'all') return { from: firstDate, to: today, label: 'All time' };
    if (kind === 'custom') {
      const from = custom.from <= custom.to ? custom.from : custom.to;
      const to = custom.from <= custom.to ? custom.to : custom.from;
      return { from, to, label: `${fmtDate(from)} - ${fmtDate(to)}` };
    }
    return periodFor(kind, kind === 'last30' || kind === 'last90' ? today : ref, prefs.fiscalStartMonth);
  }, [kind, ref, today, custom, firstDate, prefs.fiscalStartMonth]);

  const report = useMemo(() => {
    if (!d) return null;
    const money0 = (n: number) => money(n, { ...fmt, hideAmounts: false, decimals: 0 });
    return buildReport({
      txs: d.txs,
      rules: d.data.keywords,
      accounts: d.data.accounts,
      period,
      all: kind === 'all',
      fmt: money0,
    });
  }, [d, period, kind, fmt]);

  if (isLoading || !d || !report)
    return (
      <Screen title="Reports">
        <Skeleton h={200} />
        <Skeleton />
      </Screen>
    );

  const r = report;
  const t = r.totals;
  const pt = r.prevTotals;
  const owner = profiles.find((p) => p.id === activeId)?.name;
  const labels = r.buckets.map((b) => b.label);
  const slices = r.expenseCats
    .slice(0, 6)
    .map((x) => ({ label: x.category, value: x.amount, color: cs.color(x.category) }));
  const rest = t.expense - slices.reduce((s, x) => s + x.value, 0);
  if (rest > 1) slices.push({ label: 'Others', value: rest, color: c.textMuted });
  const wkMax = Math.max(1, ...r.weekday);
  const monthly = r.grain === 'month' || r.grain === 'year';
  const trend = monthly ? categoryTrend(d.txs, period, d.data.keywords, 5) : null;
  const heatYm = (period.to < d.today ? period.to : d.today).slice(0, 7);

  /** "12% more" style change against the previous period (expenses going up are bad, income going up is good). */
  const Delta = ({ cur, prev, goodWhenUp }: { cur: number; prev?: number; goodWhenUp: boolean }) => {
    if (!prev) return null;
    const ch = (cur - prev) / prev;
    if (Math.abs(ch) < 0.005)
      return (
        <T v="caption" muted>
          same as before
        </T>
      );
    const good = ch > 0 === goodWhenUp;
    return (
      <T v="caption" color={good ? c.income : c.expense}>
        {ch > 0 ? '▲' : '▼'} {Math.abs(Math.round(ch * 100))}% vs previous
      </T>
    );
  };

  const html = () =>
    reportHtml({
      report: r,
      fmt,
      owner,
      colorOf: cs.color,
      // The forecast looks ahead from today, so it is added when the report covers a period up to today or later.
      forecast: withForecast ? forecastOf(d, prefs.forecastBuffer, 90) : null,
    });
  const fileName = `FinTrack-report-${period.from}_to_${period.to}`;
  const run = async (job: () => Promise<void | boolean>) => {
    setBusy(true);
    try {
      const done = await job();
      if (done === false) return; // folder picker closed: stay on the export sheet
      if (done === true) toast('Saved to the folder you chose');
      setExportOpen(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Export failed', { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const exportXlsx = () => run(() => shareXlsx(reportDoc(r, inPeriod(d.txs, period), owner), fileName));
  const downloadXlsxFile = () =>
    run(() => downloadXlsx(reportDoc(r, inPeriod(d.txs, period), owner), fileName));
  const downloadCsv = () =>
    run(async () => {
      const file = new File(Paths.cache, `${fileName}.csv`);
      file.create({ overwrite: true });
      file.write(toCsv(inPeriod(d.txs, period), d.data.keywords));
      return saveToDevice(file, `${fileName}.csv`, 'text/csv');
    });
  const exportCsv = () =>
    run(async () => {
      const file = new File(Paths.cache, `${fileName}.csv`);
      file.create({ overwrite: true });
      file.write(toCsv(inPeriod(d.txs, period), d.data.keywords));
      if (await Sharing.isAvailableAsync())
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export transactions' });
      else toast(`Saved to ${file.uri}`);
    });

  const stepBack = () => setRef(shift(kind, ref, -1));
  const stepForward = () => setRef(shift(kind, ref, 1));

  return (
    <Screen
      title="Reports"
      subtitle={period.label}
      action={
        <Button title="Export" icon="file-pdf-box" variant="soft" onPress={() => setExportOpen(true)} />
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {KINDS.map((k) => (
          <Chip key={k.k} label={k.label} selected={kind === k.k} onPress={() => setKind(k.k)} />
        ))}
      </View>

      {STEPPABLE.includes(kind) ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <IconButton icon="chevron-left" label="Previous period" onPress={stepBack} />
          <View style={{ alignItems: 'center' }}>
            <T v="headline">{period.label}</T>
            <T v="caption" muted>
              {fmtDate(period.from)} to {fmtDate(period.to)}
            </T>
          </View>
          <IconButton icon="chevron-right" label="Next period" onPress={stepForward} />
        </View>
      ) : null}
      {kind === 'custom' ? (
        <View style={{ gap: 8 }}>
          <DateField label="From" value={custom.from} onChange={(v) => setCustom({ ...custom, from: v })} />
          <DateField label="To" value={custom.to} onChange={(v) => setCustom({ ...custom, to: v })} />
        </View>
      ) : null}
      {kind === 'all' || kind === 'last30' || kind === 'last90' ? (
        <T v="caption" muted style={{ textAlign: 'center' }}>
          {fmtDate(period.from)} to {fmtDate(period.to)} · {daysBetween(period.from, period.to) + 1} days
        </T>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Income
          </T>
          <Amount value={t.income} v="title" tone="income" opts={{ compact: true }} />
          <Delta cur={t.income} prev={pt?.income} goodWhenUp />
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Expenses
          </T>
          <Amount value={t.expense} v="title" tone="expense" opts={{ compact: true }} />
          <Delta cur={t.expense} prev={pt?.expense} goodWhenUp={false} />
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Net saved
          </T>
          <Amount value={t.net} v="title" opts={{ compact: true }} />
          <T v="caption" muted>
            {t.income ? `${pct(t.savingsRate, 1)} of income` : ' '}
          </T>
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Invested
          </T>
          <Amount value={t.invested} v="title" opts={{ compact: true }} />
          <Delta cur={t.invested} prev={pt?.invested} goodWhenUp />
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Cash & bank at the end
          </T>
          <Amount value={r.closingBalance} v="title" opts={{ compact: true }} />
          <T v="caption" muted>
            {r.closingBalance >= r.openingBalance ? '▲' : '▼'} from{' '}
            {money(r.openingBalance, { ...fmt, hideAmounts: false }, { compact: true })}
          </T>
        </Card>
        <Card style={{ flex: 1, minWidth: '47%' }}>
          <T v="caption" muted>
            Average per day
          </T>
          <Amount value={r.stats.avgDailySpend} v="title" opts={{ compact: true }} />
          <T v="caption" muted>
            {r.stats.txCount} transactions
          </T>
        </Card>
      </View>

      {r.stats.txCount === 0 ? (
        <EmptyState title="No data in this period" body="Pick another period, or add transactions." />
      ) : (
        <>
          {r.insights.length ? (
            <>
              <SectionTitle icon="lightbulb-on-outline">Highlights</SectionTitle>
              <Card style={{ gap: 8 }}>
                {r.insights.map((line) => (
                  <T key={line}>• {line}</T>
                ))}
              </Card>
            </>
          ) : null}

          <SectionTitle>{`Income vs expenses by ${GRAIN_NAME[r.grain]}`}</SectionTitle>
          <Card>
            <BarChart
              labels={labels}
              series={[
                { name: 'Income', color: c.income, values: r.buckets.map((b) => b.income) },
                { name: 'Expenses', color: c.expense, values: r.buckets.map((b) => b.expense) },
              ]}
            />
          </Card>

          <SectionTitle>Cash & bank balance</SectionTitle>
          <Card>
            <AreaChart values={r.balance} labels={labels} color={c.primary} zeroLine />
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
                  <Amount value={t.expense} v="headline" opts={{ compact: true }} />
                </>
              }
            />
            <View style={{ alignSelf: 'stretch' }}>
              {r.expenseCats.map((x, i) => (
                <View key={x.category}>
                  {i ? <Divider /> : null}
                  <Row
                    title={x.category}
                    subtitle={`${pct(x.share)}${x.change !== null ? ` · ${x.change > 0 ? '▲' : '▼'} ${Math.abs(Math.round(x.change * 100))}% vs previous` : ''}`}
                    left={<IconBadge name={cs.icon(x.category)} color={cs.color(x.category)} size={36} />}
                    right={<Amount value={x.amount} />}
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

          {r.incomeCats.length ? (
            <>
              <SectionTitle>Where the income came from</SectionTitle>
              <Card>
                {r.incomeCats.map((x, i) => (
                  <View key={x.category}>
                    {i ? <Divider /> : null}
                    <Row
                      title={x.category}
                      subtitle={pct(x.share)}
                      right={<Amount value={x.amount} tone="income" />}
                    />
                  </View>
                ))}
              </Card>
            </>
          ) : null}

          <SectionTitle>Accounts</SectionTitle>
          <Card>
            {r.accounts.map((a, i) => (
              <View key={a.name}>
                {i ? <Divider /> : null}
                <Row
                  title={a.name}
                  subtitle={`${a.change >= 0 ? '+' : ''}${money(a.change, { ...fmt, hideAmounts: false }, { compact: true })} in this period`}
                  right={<Amount value={a.closing} />}
                />
              </View>
            ))}
          </Card>

          <SectionTitle>Biggest expenses</SectionTitle>
          <Card>
            {r.biggest.map((x, i) => (
              <View key={x.id}>
                {i ? <Divider /> : null}
                <Row
                  title={x.note || x.category || 'Expense'}
                  subtitle={`${fmtDate(x.date)}${x.category ? ` · ${x.category}` : ''}`}
                  right={<Amount value={x.amount} />}
                  onPress={() => router.push({ pathname: '/add', params: { id: x.id } } as never)}
                />
              </View>
            ))}
          </Card>

          {trend ? (
            <>
              <SectionTitle>Top categories over time</SectionTitle>
              <Card>
                {trend.rows.map((row, i) => (
                  <View key={row.category}>
                    {i ? <Divider /> : null}
                    <Row
                      title={row.category}
                      subtitle={`avg ${Math.round(row.total / Math.max(1, trend.months.length))}/mo`}
                      right={
                        <Sparkline
                          values={row.values}
                          color={cs.color(row.category)}
                          width={90}
                          height={30}
                        />
                      }
                      rightSub={`${Math.round(row.total)}`}
                    />
                  </View>
                ))}
              </Card>
            </>
          ) : null}

          <SectionTitle>{`Daily spending · ${heatYm}`}</SectionTitle>
          <Card>
            <Heatmap
              ym={heatYm}
              totals={dayTotals(d.txs, { from: `${heatYm}-01`, to: `${heatYm}-31`, label: '' })}
              color={c.expense}
            />
          </Card>

          <SectionTitle>Weekday pattern</SectionTitle>
          <Card style={{ gap: 8 }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((n, i) => (
              <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T v="caption" muted style={{ width: 30 }}>
                  {n}
                </T>
                <View style={{ flex: 1 }}>
                  <ProgressBar value={(r.weekday[i] ?? 0) / wkMax} color={c.primary} />
                </View>
                <Amount value={r.weekday[i] ?? 0} v="caption" opts={{ compact: true }} />
              </View>
            ))}
          </Card>

          <SectionTitle>Payment methods</SectionTitle>
          <Card>
            {r.payments.map((p, i) => (
              <View key={p.label}>
                {i ? <Divider /> : null}
                <Row
                  title={p.label}
                  subtitle={pct(t.expense ? p.value / t.expense : 0)}
                  right={<Amount value={p.value} />}
                />
              </View>
            ))}
          </Card>
        </>
      )}

      <Sheet visible={exportOpen} onClose={() => setExportOpen(false)} title="Export this report">
        <T muted>{period.label}</T>
        <Banner
          tone="info"
          title="Save or send"
          body="Download puts the file in a folder you choose (Downloads, Documents...). Share sends it to WhatsApp, email or Drive."
        />
        <SwitchRow
          label="Include 90-day cash forecast"
          hint="Expected and cautious balance, money coming in and going out"
          value={withForecast}
          onChange={setWithForecast}
        />
        <Button
          title="Download PDF"
          icon="download"
          loading={busy}
          onPress={() => void run(() => downloadPdf(html(), fileName))}
        />
        <Button
          title="Share PDF"
          icon="share-variant-outline"
          variant="soft"
          onPress={() => void run(() => sharePdf(html(), fileName))}
        />
        <Button
          title="Print"
          icon="printer-outline"
          variant="soft"
          onPress={() => void run(() => printReport(html()))}
        />
        <Button
          title="Download Excel workbook"
          icon="microsoft-excel"
          variant="soft"
          onPress={() => void downloadXlsxFile()}
        />
        <Button
          title="Share Excel workbook"
          icon="share-variant-outline"
          variant="ghost"
          onPress={() => void exportXlsx()}
        />
        <Button
          title="Download transactions (CSV)"
          icon="file-delimited-outline"
          variant="soft"
          onPress={() => void downloadCsv()}
        />
        <Button
          title="Share transactions (CSV)"
          icon="share-variant-outline"
          variant="ghost"
          onPress={() => void exportCsv()}
        />
        <Banner
          tone="info"
          title="What is in the PDF"
          body="FinTrack cover page, summary, comparison with the previous period, highlights, charts, categories, accounts, biggest expenses, spending habits and (optionally) a 90-day cash forecast."
        />
      </Sheet>
    </Screen>
  );
}
