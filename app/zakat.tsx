import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { zakatDoc } from '@/domain/statements';
import { estimateZakat, nextZakatDate, ZakatInput, zakatPaid, zakatYearStart } from '@/domain/zakat';
import { daysBetween } from '@/lib/dates';
import { fmtDate, money } from '@/lib/format';
import { sharePdf } from '@/services/reportExport';
import { statementHtml } from '@/services/statementHtml';
import { shareXlsx } from '@/services/xlsxExport';
import { useDerived } from '@/state/derived';
import { useFormatPrefs, usePrefs } from '@/state/prefs';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme/useTheme';
import { DateField, NumberField, SelectField } from '@/ui/fields';
import {
  Amount,
  Banner,
  Button,
  Card,
  Divider,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';
import { useToast } from '@/ui/toast';

const BASIS: ['silver' | 'gold', string][] = [
  ['silver', 'Silver (52.5 tola) - lower, common choice'],
  ['gold', 'Gold (7.5 tola)'],
];
const DEBT: ['emi' | 'none' | 'full', string][] = [
  ['emi', 'Loan instalments due in the next 12 months'],
  ['full', 'Whole loan balance'],
  ['none', 'Do not deduct loans'],
];

/** Optional feature: Zakat estimate from your balances, gold and silver, with PDF and Excel reports. */
export default function Zakat() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const fmt = useFormatPrefs();
  const prefs = usePrefs();
  const { d, isLoading } = useDerived();
  const profiles = useSession((s) => s.profiles);
  const activeId = useSession((s) => s.activeProfileId);
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null);
  const m = (n: number) => money(n, { ...fmt, hideAmounts: false, decimals: 0 });

  const model = useMemo(() => {
    if (!d) return null;
    const investments = d.investments
      .filter((v) => v.status === 'Active')
      .reduce((s, v) => s + v.currentValue, 0);
    const emiDebt = d.loans.reduce(
      (s, l) => s + l.emi * Math.max(0, Math.min(12, l.tenureMonths - l.paid)),
      0,
    );
    const debts = prefs.zakatDebtMode === 'full' ? d.loanOut : prefs.zakatDebtMode === 'emi' ? emiDebt : 0;
    const end = prefs.zakatDate || d.today;
    const yearFrom = zakatYearStart(end);
    const input: ZakatInput = {
      basis: prefs.zakatBasis,
      goldPricePerGram: prefs.goldPrice,
      silverPricePerGram: prefs.silverPrice,
      goldGrams: prefs.goldGrams,
      silverGrams: prefs.silverGrams,
      cashAndBank: Math.max(0, d.totalBalance),
      investments,
      receivables: prefs.zakatReceivables,
      businessStock: prefs.zakatStock,
      otherAssets: prefs.zakatOther,
      debts,
      paid: zakatPaid(d.txs, yearFrom, end),
    };
    const result = estimateZakat(input);
    const parts = [
      { label: 'Cash & bank', value: input.cashAndBank },
      { label: 'Savings and investments', value: input.investments },
      { label: 'Gold', value: result.goldValue },
      { label: 'Silver', value: result.silverValue },
      { label: 'Money owed to you', value: input.receivables },
      { label: 'Business stock', value: input.businessStock },
      { label: 'Other assets', value: input.otherAssets },
    ].filter((x) => x.value > 0);
    return { input, result, parts, yearFrom, end };
  }, [d, prefs]);

  if (isLoading || !d || !model)
    return (
      <Screen title="Zakat" back={() => router.back()}>
        <Skeleton h={200} />
      </Screen>
    );

  const z = model.result;
  const daysLeft = prefs.zakatDate ? daysBetween(d.today, prefs.zakatDate) : null;
  const owner = profiles.find((x) => x.id === activeId)?.name;
  const doc = () =>
    zakatDoc({
      input: model.input,
      result: z,
      zakatDate: prefs.zakatDate,
      yearFrom: model.yearFrom,
      parts: model.parts,
      owner,
    });
  const run = (kind: 'pdf' | 'xlsx') => async () => {
    setBusy(kind);
    try {
      if (kind === 'pdf') await sharePdf(statementHtml(doc(), fmt), 'FinTrack-zakat');
      else await shareXlsx(doc(), 'FinTrack-zakat');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not export', { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };
  const zakatCategory =
    d.data.categories.find((x) => x.type === 'Expense' && /zakat|যাকাত/i.test(x.name))?.name ?? '';

  return (
    <Screen title="Zakat calculator" subtitle="From your own balances" back={() => router.back()}>
      <Banner
        tone={z.missingPrice ? 'warn' : z.liable ? 'good' : 'info'}
        title={
          z.missingPrice
            ? "Enter today's silver or gold price"
            : z.liable
              ? `Zakat due: ${m(z.due)}`
              : 'Below the nisab, no zakat is due'
        }
        body={
          z.missingPrice
            ? 'The nisab is worked out from the price per gram. Ask your jeweller or check a price list, then type it below.'
            : z.liable
              ? `Your zakatable wealth is ${m(z.netWealth)}, above the nisab of ${m(z.nisab)}. You have given ${m(z.paid)} this year; ${m(z.remaining)} is left.`
              : `Your zakatable wealth is ${m(z.netWealth)}; the nisab is ${m(z.nisab)}.`
        }
      />

      <Card style={{ gap: 10 }}>
        <DateField
          label="Your zakat date (the day your zakat year ends)"
          value={prefs.zakatDate}
          onChange={(v) => prefs.set({ zakatDate: v })}
          optional
        />
        {daysLeft !== null ? (
          <T muted>
            {daysLeft >= 0
              ? `${daysLeft} days to go (${fmtDate(prefs.zakatDate)})`
              : `That date passed ${-daysLeft} days ago.`}
          </T>
        ) : (
          <T muted>
            Set the date you first held more than the nisab, then once a lunar year (about 354 days).
          </T>
        )}
        {daysLeft !== null && daysLeft < 0 ? (
          <Button
            title={`Set next date: ${fmtDate(nextZakatDate(prefs.zakatDate))}`}
            variant="soft"
            icon="calendar-arrow-right"
            onPress={() => prefs.set({ zakatDate: nextZakatDate(prefs.zakatDate) })}
          />
        ) : null}
      </Card>

      <SectionTitle icon="scale-balance">Nisab</SectionTitle>
      <Card style={{ gap: 10 }}>
        <SelectField
          label="Measure the nisab with"
          value={BASIS.find((b) => b[0] === prefs.zakatBasis)![1]}
          options={BASIS.map((b) => b[1])}
          onChange={(v) => prefs.set({ zakatBasis: BASIS.find((b) => b[1] === v)![0] })}
        />
        <NumberField
          opsBar
          label={`Silver price per gram (${fmt.currencySymbol})`}
          value={prefs.silverPrice}
          onChange={(n) => prefs.set({ silverPrice: n })}
        />
        <NumberField
          opsBar
          label={`Gold price per gram (${fmt.currencySymbol})`}
          value={prefs.goldPrice}
          onChange={(n) => prefs.set({ goldPrice: n })}
        />
        <T v="caption" muted>
          1 tola = 11.664 g. The nisab is {m(z.nisab)}.
        </T>
      </Card>

      <SectionTitle icon="treasure-chest-outline">What you hold</SectionTitle>
      <Card style={{ gap: 10 }}>
        <Row
          title="Cash & bank"
          subtitle="from your accounts"
          right={<Amount value={model.input.cashAndBank} />}
        />
        <Row
          title="Savings and investments"
          subtitle="FDR, DPS and similar"
          right={<Amount value={model.input.investments} />}
        />
        <NumberField
          label="Gold you own (grams)"
          value={prefs.goldGrams}
          onChange={(n) => prefs.set({ goldGrams: n })}
        />
        <NumberField
          label="Silver you own (grams)"
          value={prefs.silverGrams}
          onChange={(n) => prefs.set({ silverGrams: n })}
        />
        <NumberField
          opsBar
          label="Money others owe you (and you expect back)"
          value={prefs.zakatReceivables}
          onChange={(n) => prefs.set({ zakatReceivables: n })}
        />
        <NumberField
          opsBar
          label="Business stock / trade goods"
          value={prefs.zakatStock}
          onChange={(n) => prefs.set({ zakatStock: n })}
        />
        <NumberField
          opsBar
          label="Other zakatable assets"
          value={prefs.zakatOther}
          onChange={(n) => prefs.set({ zakatOther: n })}
        />
        <SelectField
          label="Subtract your loans"
          value={DEBT.find((x) => x[0] === prefs.zakatDebtMode)![1]}
          options={DEBT.map((x) => x[1])}
          onChange={(v) => prefs.set({ zakatDebtMode: DEBT.find((x) => x[1] === v)![0] })}
        />
      </Card>

      <SectionTitle icon="calculator-variant-outline">Result</SectionTitle>
      <Card style={{ paddingVertical: 2 }}>
        <Row title="Total wealth" right={<Amount value={z.grossWealth} />} />
        <Divider />
        <Row title="Less loans" right={<Amount value={-model.input.debts} />} />
        <Divider />
        <Row title="Zakatable wealth" right={<Amount value={z.netWealth} />} />
        <Divider />
        <Row title="Zakat due (2.5%)" right={<Amount value={z.due} v="headline" />} />
        <Divider />
        <Row
          title="Given so far"
          subtitle="entries with 'zakat' in the category or note"
          right={<Amount value={z.paid} />}
        />
        <Divider />
        <Row title="Still to give" right={<Amount value={z.remaining} v="headline" tone="income" />} />
      </Card>
      {z.remaining > 0 ? (
        <Button
          title="Record a zakat payment"
          icon="hand-heart-outline"
          onPress={() =>
            router.push({
              pathname: '/add',
              params: {
                type: 'Expense',
                amount: String(Math.round(z.remaining)),
                note: 'Zakat',
                category: zakatCategory,
              },
            } as never)
          }
        />
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            title="PDF report"
            icon="file-pdf-box"
            onPress={() => void run('pdf')()}
            loading={busy === 'pdf'}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            title="Excel"
            icon="microsoft-excel"
            variant="soft"
            onPress={() => void run('xlsx')()}
            loading={busy === 'xlsx'}
          />
        </View>
      </View>
      <Banner
        tone="info"
        title="A planning aid"
        body="Zakat is due when your wealth stays above the nisab for a full lunar year. Scholars differ on some items such as jewellery, debts and retirement funds, so ask a scholar you trust about your own case."
      />
      <T v="caption" color={c.textMuted}>
        You can switch this feature off in Settings, under Features.
      </T>
    </Screen>
  );
}
