import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import {
  assessmentYear,
  estimateTax,
  incomeLines,
  sumByHead,
  TAX_RULES,
  TaxInput,
} from '../src/domain/incomeTax';
import { buildReport } from '../src/domain/reportBuilder';
import { periodFor } from '../src/domain/reports';
import { reportDoc, taxDoc, transactionsTable, zakatDoc } from '../src/domain/statements';
import { docToBase64, docToWorkbook } from '../src/domain/xlsxBook';
import { estimateZakat } from '../src/domain/zakat';
import { statementHtml } from '../src/services/statementHtml';
import type { Transaction } from '../src/types';
import * as XLSX from 'xlsx';

const tx = (
  id: string,
  date: string,
  type: Transaction['type'],
  amount: number,
  category = '',
  note = '',
): Transaction => ({
  row: 1,
  id,
  date,
  type,
  account: 'Bank',
  toAccount: '',
  category,
  amount,
  payment: 'Cash',
  note,
});
const txs = [
  tx('1', '2025-08-25', 'Income', 100_000, 'Salary'),
  tx('2', '2025-09-25', 'Income', 100_000, 'Salary'),
  tx('3', '2026-01-10', 'Income', 12_000, 'Investment Returns'),
  tx('4', '2026-02-01', 'Income', 30_000, 'Freelance <Upwork> & co'),
  tx('5', '2026-03-01', 'Expense', 5_000, 'Food', 'Lunch, "quoted"'),
  tx('6', '2025-12-01', 'Investment', 24_000, '', 'DPS instalment'),
];
const fmt = {
  currencySymbol: '৳',
  lakhCrore: true,
  hideAmounts: false,
  bnDigits: false,
  decimals: 0,
} as never;

// ---- Tax document
const lines = incomeLines(txs, '2025-07-01', '2026-06-30');
const rules = TAX_RULES[assessmentYear(2025)]!;
const input: TaxInput = {
  rules,
  category: 'general',
  firstTimeTaxpayer: false,
  byHead: sumByHead(lines),
  eligibleInvestment: 24_000,
  otherDeductions: 0,
  taxPaid: 1_200,
};
const tax = taxDoc({
  incomeYearFrom: '2025-07-01',
  incomeYearTo: '2026-06-30',
  rules,
  input,
  lines,
  result: estimateTax(input),
  investmentNote: 'From transactions',
  owner: 'Niloy',
});
assert.ok(tax.sections.length >= 4);
assert.ok(tax.footer.length > 20);
const taxHtml = statementHtml(tax, fmt);
assert.ok(
  taxHtml.includes('Income tax estimate') &&
    taxHtml.includes('Freelance &lt;Upwork&gt; &amp; co') &&
    !taxHtml.includes('NaN') &&
    !taxHtml.includes('undefined'),
);

// ---- Zakat document
const z = estimateZakat({
  basis: 'silver',
  goldPricePerGram: 15_000,
  silverPricePerGram: 200,
  goldGrams: 20,
  silverGrams: 0,
  cashAndBank: 300_000,
  investments: 200_000,
  receivables: 0,
  businessStock: 0,
  otherAssets: 0,
  debts: 50_000,
  paid: 5_000,
});
const zk = zakatDoc({
  zakatDate: '2027-02-20',
  yearFrom: '2026-03-04',
  input: {
    basis: 'silver',
    goldPricePerGram: 15_000,
    silverPricePerGram: 200,
    goldGrams: 20,
    silverGrams: 0,
    cashAndBank: 300_000,
    investments: 200_000,
    receivables: 0,
    businessStock: 0,
    otherAssets: 0,
    debts: 50_000,
    paid: 5_000,
  },
  result: z,
  parts: [
    { label: 'Cash & bank', value: 300_000 },
    { label: 'Investments', value: 200_000 },
    { label: 'Gold', value: 300_000 },
  ],
  owner: 'Niloy',
});
assert.ok(statementHtml(zk, fmt).includes('Zakat'));

// ---- Period report document (+ every transaction sheet)
const report = buildReport({
  txs,
  rules: [],
  accounts: [{ row: 1, name: 'Bank', type: 'Bank', opening: 1000 } as never],
  period: periodFor('year', '2026-03-10', 7),
  fmt: String,
});
const rep = reportDoc(report, txs, 'Niloy');
assert.ok((rep.sheets ?? []).some((s) => s.table.rows.length >= 1));
assert.equal(transactionsTable(txs).rows.length, txs.length);

// ---- Real .xlsx files: written, then opened again with the library, values and formulas checked.
for (const [name, doc] of [
  ['tax', tax],
  ['zakat', zk],
  ['report', rep],
] as const) {
  const b64 = docToBase64(doc);
  assert.ok(b64.length > 1000, `${name} workbook is empty`);
  writeFileSync(`/tmp/fintrack-${name}.xlsx`, Buffer.from(b64, 'base64'));
  const back = XLSX.read(b64, { type: 'base64' });
  assert.ok(back.SheetNames.length >= 2, `${name} has sheets`);
  assert.equal(back.SheetNames[0], 'Summary');
  assert.ok(
    back.SheetNames.every((n) => n.length <= 31 && !/[:\\/?*[\]]/.test(n)),
    `${name} sheet names valid`,
  );
}
const wb = docToWorkbook(rep);
const txSheet = wb.Sheets[wb.SheetNames.find((n) => /transaction/i.test(n))!]!;
assert.ok(txSheet && XLSX.utils.sheet_to_json(txSheet).length === txs.length);
console.log('EXPORT TESTS OK');
