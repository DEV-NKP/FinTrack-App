import { Report } from './reportBuilder';
import { IncomeLine, TaxInput, TaxResult, TaxRules } from './incomeTax';
import { ZakatInput, ZakatResult } from './zakat';
import { Transaction } from '@/types';

/**
 * Documents (tax-year report, Zakat report, period report workbook) described as plain data: titles, key-value rows and tables.
 * The same description becomes a PDF page (statementHtml) or an Excel workbook (xlsxExport), so both always agree.
 */
export type DocCell = string | number | null;
export interface DocTable {
  head: string[];
  rows: DocCell[][];
  /** Columns (0-based) that hold money: formatted with the currency in the PDF, a number format in Excel. */
  moneyCols?: number[];
  /** Columns that hold percentages stored as fractions (0.1 = 10%). */
  pctCols?: number[];
  /** Add a totals row for these money columns (a SUM formula in Excel). */
  totalCols?: number[];
}
export interface DocSection {
  heading: string;
  note?: string;
  /** Label / value pairs shown as cards or a two-column table. */
  facts?: { label: string; value: DocCell; money?: boolean; pct?: boolean; strong?: boolean }[];
  table?: DocTable;
}
export interface Doc {
  title: string;
  subtitle: string;
  sections: DocSection[];
  /** Small print at the bottom. */
  footer: string;
  /** Extra Excel-only sheets (for example every transaction). */
  sheets?: { name: string; table: DocTable }[];
}

const TAX_HEAD_NAMES: Record<string, string> = {
  salary: 'Salary',
  interest: 'Interest / profit',
  rent: 'House rent',
  business: 'Business / freelance',
  other: 'Other',
  exempt: 'Exempt (not taxed)',
  ignore: 'Left out',
};

export interface TaxModel {
  incomeYearFrom: string;
  incomeYearTo: string;
  rules: TaxRules;
  input: TaxInput;
  lines: IncomeLine[];
  result: TaxResult;
  /** Where the eligible investment number came from. */
  investmentNote: string;
  owner?: string;
}

export function taxDoc(m: TaxModel): Doc {
  const r = m.result;
  const cats = {
    general: 'General taxpayer',
    womanSenior: 'Woman / aged 65+',
    disabled: 'Person with disability',
    freedomFighter: 'Freedom fighter / war-wounded',
  };
  return {
    title: 'Income tax estimate',
    subtitle: `Income year ${m.incomeYearFrom} to ${m.incomeYearTo} · Assessment year ${m.rules.ay}${m.owner ? ` · ${m.owner}` : ''}`,
    sections: [
      {
        heading: 'Result',
        facts: [
          { label: 'Taxable income', value: r.taxableIncome, money: true },
          { label: 'Tax on income (before rebate)', value: r.taxBeforeRebate, money: true },
          { label: 'Investment rebate', value: -r.rebate, money: true },
          {
            label: r.minTaxApplied ? 'Tax (minimum tax applied)' : 'Total tax',
            value: r.totalTax,
            money: true,
            strong: true,
          },
          { label: 'Tax already paid', value: -r.taxPaid, money: true },
          {
            label: r.payable >= 0 ? 'Still to pay' : 'Refund / credit',
            value: Math.abs(r.payable),
            money: true,
            strong: true,
          },
          { label: 'Effective rate', value: r.effectiveRate, pct: true },
        ],
        note: 'This is an estimate from your recorded income. Check the figures with the National Board of Revenue or a tax professional before filing.',
      },
      {
        heading: 'Your income in the income year',
        table: {
          head: ['Category', 'Counted as', 'Amount'],
          rows: m.lines.map((l) => [l.category, TAX_HEAD_NAMES[l.head] ?? l.head, l.amount]),
          moneyCols: [2],
          totalCols: [2],
        },
      },
      {
        heading: 'How the taxable income was worked out',
        table: {
          head: ['Step', 'Amount'],
          rows: [
            ['Salary', m.input.byHead.salary],
            ['Less: exempt part of salary (one third, up to the limit)', -r.salaryExempt],
            ['Interest / profit', m.input.byHead.interest],
            ['House rent', m.input.byHead.rent],
            ['Business / freelance', m.input.byHead.business],
            ['Other income', m.input.byHead.other],
            ['Less: other deductions you entered', -m.input.otherDeductions],
            ['Taxable income', r.taxableIncome],
          ],
          moneyCols: [1],
        },
      },
      {
        heading: `Tax bands (${cats[m.input.category]}: first ${r.threshold.toLocaleString('en-US')} is tax free)`,
        table: {
          head: ['From', 'To', 'Rate', 'Income in band', 'Tax'],
          rows: r.slabLines.map((s) => [s.from, s.to ?? 'and above', s.rate, s.taxable, s.tax]),
          moneyCols: [0, 3, 4],
          pctCols: [2],
          totalCols: [3, 4],
        },
      },
      {
        heading: 'Investment rebate',
        facts: [
          {
            label: `Eligible investment (${m.investmentNote})`,
            value: m.input.eligibleInvestment,
            money: true,
          },
          {
            label: `${(m.rules.rebateInvestmentPct * 100).toFixed(0)}% of investment`,
            value: r.rebateBasis.byInvestment,
            money: true,
          },
          {
            label: `${(m.rules.rebateIncomePct * 100).toFixed(0)}% of taxable income`,
            value: r.rebateBasis.byIncome,
            money: true,
          },
          { label: 'Upper limit', value: r.rebateBasis.cap, money: true },
          {
            label: 'Rebate allowed (the lowest of the three, and not more than the tax)',
            value: r.rebate,
            money: true,
            strong: true,
          },
        ],
      },
      {
        heading: 'Rules used',
        note: m.rules.note,
      },
    ],
    footer:
      "Estimate only. Not a tax return. Rates come from the app's rule table for the assessment year shown.",
  };
}

export interface ZakatModel {
  input: ZakatInput;
  result: ZakatResult;
  zakatDate: string;
  yearFrom: string;
  parts: { label: string; value: number }[];
  owner?: string;
}
export function zakatDoc(m: ZakatModel): Doc {
  const z = m.result;
  return {
    title: 'Zakat estimate',
    subtitle: `Zakat year ${m.yearFrom} to ${m.zakatDate || '-'}${m.owner ? ` · ${m.owner}` : ''}`,
    sections: [
      {
        heading: 'Result',
        facts: [
          {
            label: `Nisab (${z.nisabBasis === 'silver' ? '52.5 tola silver' : '7.5 tola gold'})`,
            value: z.nisab,
            money: true,
          },
          { label: 'Zakatable wealth', value: z.netWealth, money: true },
          {
            label: z.liable ? 'Zakat due (2.5%)' : 'Zakat due (below the nisab)',
            value: z.due,
            money: true,
            strong: true,
          },
          { label: 'Already given this year', value: z.paid, money: true },
          { label: 'Still to give', value: z.remaining, money: true, strong: true },
        ],
        note: z.missingPrice ? 'Enter the gold / silver price to work out the nisab.' : undefined,
      },
      {
        heading: 'What was counted',
        table: {
          head: ['Item', 'Amount'],
          rows: [
            ...m.parts.map((p) => [p.label, p.value] as DocCell[]),
            ['Less: debts due soon', -m.input.debts],
            ['Zakatable wealth', z.netWealth],
          ],
          moneyCols: [1],
        },
      },
      {
        heading: 'Notes',
        note: 'Zakat is due when your wealth stays above the nisab for one lunar year. Scholars differ on some items (jewellery, debts, retirement funds): ask a scholar you trust about your own case.',
      },
    ],
    footer: 'Estimate only. The amounts of gold, silver and other assets are the ones you entered.',
  };
}

/** Every transaction in a period, for the Excel export. */
export function transactionsTable(txs: Transaction[]): DocTable {
  return {
    head: ['Date', 'Type', 'Account', 'To account', 'Category', 'Amount', 'Payment', 'Note'],
    rows: [...txs]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t) => [t.date, t.type, t.account, t.toAccount, t.category, t.amount, t.payment, t.note]),
    moneyCols: [5],
  };
}

/** The period report as a workbook: one sheet per topic, ready for filters and pivot tables. */
export function reportDoc(r: Report, txs: Transaction[], owner?: string): Doc {
  const t = r.totals;
  const p = r.prevTotals;
  return {
    title: 'Financial report',
    subtitle: `${r.period.label} · ${r.period.from} to ${r.period.to}${owner ? ` · ${owner}` : ''}`,
    sections: [
      {
        heading: 'Summary',
        facts: [
          { label: 'Income', value: t.income, money: true },
          { label: 'Expenses', value: t.expense, money: true },
          { label: 'Net saved', value: t.net, money: true, strong: true },
          { label: 'Savings rate', value: t.savingsRate, pct: true },
          { label: 'Invested', value: t.invested, money: true },
          { label: 'Cash & bank at the start', value: r.openingBalance, money: true },
          { label: 'Cash & bank at the end', value: r.closingBalance, money: true },
          ...(p
            ? [
                { label: 'Previous period: income', value: p.income, money: true },
                { label: 'Previous period: expenses', value: p.expense, money: true },
              ]
            : []),
        ],
      },
      { heading: 'Highlights', note: r.insights.join('\n') },
      {
        heading: `By ${r.grain}`,
        table: {
          head: ['Period', 'Income', 'Expenses', 'Invested', 'Net', 'Cash & bank at the end'],
          rows: r.buckets.map((b, i) => [b.label, b.income, b.expense, b.invested, b.net, r.balance[i] ?? 0]),
          moneyCols: [1, 2, 3, 4, 5],
          totalCols: [1, 2, 3, 4],
        },
      },
      {
        heading: 'Expenses by category',
        table: {
          head: ['Category', 'Spent', 'Share', 'Previous', 'Change'],
          rows: r.expenseCats.map((c) => [c.category, c.amount, c.share, c.prev, c.change]),
          moneyCols: [1, 3],
          pctCols: [2, 4],
          totalCols: [1],
        },
      },
      {
        heading: 'Income sources',
        table: {
          head: ['Source', 'Received', 'Share'],
          rows: r.incomeCats.map((c) => [c.category, c.amount, c.share]),
          moneyCols: [1],
          pctCols: [2],
          totalCols: [1],
        },
      },
      {
        heading: 'Accounts',
        table: {
          head: ['Account', 'Start', 'Change', 'End'],
          rows: r.accounts.map((a) => [a.name, a.opening, a.change, a.closing]),
          moneyCols: [1, 2, 3],
        },
      },
      {
        heading: 'Biggest expenses',
        table: {
          head: ['Date', 'Note', 'Category', 'Amount'],
          rows: r.biggest.map((b) => [b.date, b.note, b.category, b.amount]),
          moneyCols: [3],
        },
      },
    ],
    footer: 'Made with FinTrack. Amounts are as recorded in your Google Sheet.',
    sheets: [{ name: 'Transactions', table: transactionsTable(txs) }],
  };
}
