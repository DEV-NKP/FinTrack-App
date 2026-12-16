import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  assessmentYear,
  eligibleInvestmentGuess,
  estimateTax,
  incomeLines,
  incomeYearOf,
  sumByHead,
  TAX_RULES,
  TaxHead,
  TaxpayerCategory,
} from '@/domain/incomeTax';
import { taxDoc, transactionsTable } from '@/domain/statements';
import { money, pct } from '@/lib/format';
import { sharePdf } from '@/services/reportExport';
import { statementHtml } from '@/services/statementHtml';
import { shareXlsx } from '@/services/xlsxExport';
import { useDerived } from '@/state/derived';
import { useFormatPrefs, usePrefs } from '@/state/prefs';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme/useTheme';
import { NumberField, SelectField, SwitchRow } from '@/ui/fields';
import {
  Amount,
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';
import { useToast } from '@/ui/toast';

const CATEGORIES: [TaxpayerCategory, string][] = [
  ['general', 'General taxpayer'],
  ['womanSenior', 'Woman / aged 65+'],
  ['disabled', 'Person with disability'],
  ['freedomFighter', 'Freedom fighter / war-wounded'],
];
const HEADS: [TaxHead, string][] = [
  ['salary', 'Salary'],
  ['interest', 'Interest / profit'],
  ['rent', 'House rent'],
  ['business', 'Business / freelance'],
  ['other', 'Other income'],
  ['exempt', 'Exempt (not taxed)'],
  ['ignore', 'Leave out'],
];

/** Optional feature: Bangladesh income-tax estimate for a July-June income year, with PDF and Excel reports. */
export default function Tax() {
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

  // Default to the income year that just finished (assessed this year), or the current one before July.
  const current = d ? incomeYearOf(d.today).start : new Date().getFullYear();
  const [fy, setFy] = useState<number | null>(null);
  const year = fy ?? current - 1;
  const rules = TAX_RULES[assessmentYear(year)] ?? TAX_RULES[Object.keys(TAX_RULES).sort().at(-1)!]!;
  const from = `${year}-07-01`;
  const to = `${year + 1}-06-30`;

  const model = useMemo(() => {
    if (!d) return null;
    const lines = incomeLines(d.txs, from, to, prefs.taxHeads);
    const guess = eligibleInvestmentGuess(d.txs, from, to);
    const eligible = prefs.taxInvestmentOverride >= 0 ? prefs.taxInvestmentOverride : guess;
    const input = {
      rules,
      category: prefs.taxCategory,
      firstTimeTaxpayer: prefs.taxFirstTime,
      byHead: sumByHead(lines),
      eligibleInvestment: eligible,
      otherDeductions: prefs.taxDeductions,
      taxPaid: prefs.taxPaid,
    };
    return { lines, guess, input, result: estimateTax(input) };
  }, [
    d,
    from,
    to,
    rules,
    prefs.taxHeads,
    prefs.taxCategory,
    prefs.taxFirstTime,
    prefs.taxInvestmentOverride,
    prefs.taxDeductions,
    prefs.taxPaid,
  ]);

  if (isLoading || !d || !model)
    return (
      <Screen title="Income tax" back={() => router.back()}>
        <Skeleton h={200} />
      </Screen>
    );

  const r = model.result;
  const owner = profiles.find((x) => x.id === activeId)?.name;
  const doc = () => {
    const base = taxDoc({
      incomeYearFrom: from,
      incomeYearTo: to,
      rules,
      input: model.input,
      lines: model.lines,
      result: r,
      investmentNote:
        prefs.taxInvestmentOverride >= 0
          ? 'Entered by you'
          : 'Worked out from DPS / savings entries in your transactions',
      owner,
    });
    const income = d.txs.filter((t) => t.date >= from && t.date <= to && t.type === 'Income');
    return {
      ...base,
      sheets: [...(base.sheets ?? []), { name: 'Income transactions', table: transactionsTable(income) }],
    };
  };
  const run = (kind: 'pdf' | 'xlsx') => async () => {
    setBusy(kind);
    try {
      const name = `FinTrack-tax-${rules.ay}`;
      if (kind === 'pdf') await sharePdf(statementHtml(doc(), fmt), name);
      else await shareXlsx(doc(), name);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not export', { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };
  const years = [current - 2, current - 1, current];

  return (
    <Screen
      title="Income tax estimate"
      subtitle={`Income year ${year}-${String(year + 1).slice(2)} · Assessment year ${rules.ay}`}
      back={() => router.back()}
    >
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {years.map((y) => (
          <Chip key={y} label={`Jul ${y} - Jun ${y + 1}`} selected={year === y} onPress={() => setFy(y)} />
        ))}
      </View>

      <Banner
        tone={r.payable > 0 ? 'warn' : 'good'}
        title={
          r.payable > 0
            ? `About ${m(r.payable)} still to pay`
            : r.payable < 0
              ? `About ${m(-r.payable)} may come back to you`
              : r.totalTax === 0
                ? 'No tax due on this income'
                : 'Your tax is covered'
        }
        body={`Total tax ${m(r.totalTax)} (${pct(r.effectiveRate, 1)} of taxable income ${m(r.taxableIncome)}), minus ${m(r.taxPaid)} already paid.`}
      />

      <SectionTitle icon="cash-multiple">Your income in this year</SectionTitle>
      <Card style={{ paddingVertical: 2 }}>
        {model.lines.length === 0 ? (
          <T muted style={{ padding: 12 }}>
            No income recorded between July {year} and June {year + 1}.
          </T>
        ) : null}
        {model.lines.map((l, i) => (
          <View key={l.category} style={{ paddingVertical: 6 }}>
            {i ? <Divider /> : null}
            <Row title={l.category} right={<Amount value={l.amount} tone="income" />} />
            <SelectField
              label="Counts as"
              value={HEADS.find((h) => h[0] === l.head)![1]}
              options={HEADS.map((h) => h[1])}
              onChange={(v) =>
                prefs.set({
                  taxHeads: { ...prefs.taxHeads, [l.category]: HEADS.find((h) => h[1] === v)![0] },
                })
              }
            />
          </View>
        ))}
      </Card>

      <SectionTitle icon="account-outline">About you</SectionTitle>
      <Card style={{ gap: 10 }}>
        <SelectField
          label="Taxpayer type"
          value={CATEGORIES.find((x) => x[0] === prefs.taxCategory)![1]}
          options={CATEGORIES.map((x) => x[1])}
          onChange={(v) => prefs.set({ taxCategory: CATEGORIES.find((x) => x[1] === v)![0] })}
        />
        <SwitchRow
          label="First-time taxpayer"
          hint="The minimum tax is lower"
          value={prefs.taxFirstTime}
          onChange={(v) => prefs.set({ taxFirstTime: v })}
        />
        <NumberField
          opsBar
          label="Tax already paid (salary deduction, advance tax, bank interest tax)"
          value={prefs.taxPaid}
          onChange={(n) => prefs.set({ taxPaid: n })}
        />
        <NumberField
          opsBar
          label="Other deductions you can claim"
          value={prefs.taxDeductions}
          onChange={(n) => prefs.set({ taxDeductions: n })}
        />
        <SwitchRow
          label="Work out eligible investment for me"
          hint={`From DPS / savings-certificate entries: ${m(model.guess)}`}
          value={prefs.taxInvestmentOverride < 0}
          onChange={(v) => prefs.set({ taxInvestmentOverride: v ? -1 : model.guess })}
        />
        {prefs.taxInvestmentOverride >= 0 ? (
          <NumberField
            opsBar
            label="Eligible investment (DPS, savings certificates, insurance premium...)"
            value={prefs.taxInvestmentOverride}
            onChange={(n) => prefs.set({ taxInvestmentOverride: n })}
          />
        ) : null}
      </Card>

      <SectionTitle icon="calculator-variant-outline">How it was worked out</SectionTitle>
      <Card style={{ paddingVertical: 2 }}>
        <Row title="Total income counted" right={<Amount value={r.grossIncome} />} />
        <Divider />
        <Row
          title="Salary exemption"
          subtitle="one third of salary, up to Tk 5,00,000"
          right={<Amount value={-r.salaryExempt} />}
        />
        <Divider />
        <Row title="Taxable income" right={<Amount value={r.taxableIncome} />} />
        <Divider />
        <Row title="Tax-free part" subtitle="for your taxpayer type" right={<Amount value={r.threshold} />} />
        {r.slabLines.map((s) => (
          <View key={s.from}>
            <Divider />
            <Row
              title={`${pct(s.rate)} on ${m(s.taxable)}`}
              subtitle={s.to ? `${m(s.from)} to ${m(s.to)}` : `above ${m(s.from)}`}
              right={<Amount value={s.tax} />}
            />
          </View>
        ))}
        <Divider />
        <Row title="Tax before rebate" right={<Amount value={r.taxBeforeRebate} />} />
        <Divider />
        <Row
          title="Investment rebate"
          subtitle="lowest of 10% of investment, 3% of income, cap"
          right={<Amount value={-r.rebate} />}
        />
        {r.minTaxApplied ? (
          <>
            <Divider />
            <Row title="Minimum tax applies" right={<Amount value={r.totalTax} />} />
          </>
        ) : null}
        <Divider />
        <Row title="Total tax" right={<Amount value={r.totalTax} v="headline" />} />
      </Card>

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
        title="This is an estimate, not a tax return"
        body={`${rules.note} Rates and limits change every budget. Check the National Board of Revenue website or a tax professional before you file.`}
      />
      <T v="caption" color={c.textMuted}>
        You can switch this feature off in Settings, under Features.
      </T>
    </Screen>
  );
}
