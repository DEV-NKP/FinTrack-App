import assert from 'node:assert/strict';
import {
  assessmentYear,
  defaultHead,
  eligibleInvestmentGuess,
  estimateTax,
  incomeLines,
  incomeYearOf,
  sumByHead,
  TAX_RULES,
  TaxInput,
} from '../src/domain/incomeTax';
import {
  estimateZakat,
  NISAB_GOLD_GRAMS,
  NISAB_SILVER_GRAMS,
  nextZakatDate,
  zakatPaid,
  zakatYearStart,
} from '../src/domain/zakat';
import type { Transaction } from '../src/types';

const rules = TAX_RULES['2026-27']!;
const input = (o: Partial<TaxInput> & { salary?: number } = {}): TaxInput => ({
  rules,
  category: 'general',
  firstTimeTaxpayer: false,
  byHead: {
    salary: 0,
    interest: 0,
    rent: 0,
    business: 0,
    other: 0,
    ...(o.salary ? { salary: o.salary } : {}),
    ...o.byHead,
  },
  eligibleInvestment: 0,
  otherDeductions: 0,
  taxPaid: 0,
  ...o,
});

// Years
assert.equal(assessmentYear(2025), '2026-27');
assert.equal(assessmentYear(2026), '2027-28');
assert.deepEqual(incomeYearOf('2026-03-10'), { start: 2025, from: '2025-07-01', to: '2026-06-30' });
assert.equal(incomeYearOf('2026-07-01').start, 2026);

// Published example: woman, taxable income 9,00,000 -> tax before rebate 52,500.
const woman = estimateTax(
  input({
    category: 'womanSenior',
    byHead: { salary: 0, interest: 0, rent: 0, business: 900_000, other: 0 },
  }),
);
assert.equal(woman.threshold, 450_000);
assert.equal(woman.taxBeforeRebate, 52_500);
assert.equal(woman.slabLines.length, 2);

// General taxpayer, business income 10,00,000, 2 lakh eligible investment: 30,000 + 45,000 = 75,000; rebate min(20,000, 30,000, 7.5L) = 20,000.
const g = estimateTax(
  input({
    byHead: { salary: 0, interest: 0, rent: 0, business: 1_000_000, other: 0 },
    eligibleInvestment: 200_000,
  }),
);
assert.deepEqual(
  [g.taxBeforeRebate, g.rebate, g.taxAfterRebate, g.totalTax],
  [75_000, 20_000, 55_000, 55_000],
);
// The 3%-of-income cap bites when investment is large.
assert.equal(
  estimateTax(
    input({
      byHead: { salary: 0, interest: 0, rent: 0, business: 1_000_000, other: 0 },
      eligibleInvestment: 900_000,
    }),
  ).rebate,
  30_000,
);
// Salary: one third (max 5 lakh) is exempt. 12 lakh salary -> exempt 4 lakh, taxable 8 lakh.
const s = estimateTax(input({ salary: 1_200_000 }));
assert.deepEqual([s.salaryExempt, s.taxableIncome], [400_000, 800_000]);
assert.equal(s.totalTax, 30_000 + 400_000 * 0.15 - 400_000 * 0.15 + (800_000 - 400_000 - 300_000) * 0.15); // 30,000 + 15,000
assert.equal(s.totalTax, 45_000);
// Big income uses every band; the top band is 30%.
const big = estimateTax(
  input({ byHead: { salary: 0, interest: 0, rent: 0, business: 5_000_000, other: 0 } }),
);
assert.equal(big.slabLines.at(-1)!.rate, 0.3);
assert.equal(
  big.taxBeforeRebate,
  30_000 + 60_000 + 100_000 + 500_000 + 0.3 * (5_000_000 - 400_000 - 300_000 - 400_000 - 500_000 - 2_000_000),
);
// Minimum tax: a small taxable income over the threshold pays at least 5,000 (1,000 for a first-time filer); under the threshold pays nothing.
const small = estimateTax(
  input({ byHead: { salary: 0, interest: 0, rent: 0, business: 420_000, other: 0 } }),
);
assert.deepEqual([small.taxAfterRebate, small.totalTax, small.minTaxApplied], [2_000, 5_000, true]);
assert.equal(
  estimateTax(
    input({
      firstTimeTaxpayer: true,
      byHead: { salary: 0, interest: 0, rent: 0, business: 420_000, other: 0 },
    }),
  ).totalTax,
  2_000,
);
assert.equal(
  estimateTax(input({ byHead: { salary: 0, interest: 0, rent: 0, business: 390_000, other: 0 } })).totalTax,
  0,
);
// Tax already paid reduces what is payable (negative = refund).
assert.equal(
  estimateTax(
    input({ byHead: { salary: 0, interest: 0, rent: 0, business: 1_000_000, other: 0 }, taxPaid: 80_000 }),
  ).payable,
  75_000 - 80_000,
);
// The previous year's rules use the 15% rebate.
assert.equal(
  estimateTax({
    ...(g as never),
    ...input({
      rules: TAX_RULES['2025-26']!,
      byHead: { salary: 0, interest: 0, rent: 0, business: 1_000_000, other: 0 },
      eligibleInvestment: 100_000,
    }),
  }).rebate,
  15_000,
);

// Income by category and head.
const tx = (
  id: string,
  date: string,
  type: Transaction['type'],
  amount: number,
  category = '',
  note = '',
): Transaction => ({
  row: 0,
  id,
  date,
  type,
  account: 'Bank',
  toAccount: '',
  category,
  amount,
  payment: '',
  note,
});
const txs = [
  tx('1', '2025-08-25', 'Income', 100_000, 'Salary'),
  tx('2', '2025-09-25', 'Income', 100_000, 'Salary'),
  tx('3', '2026-01-10', 'Income', 12_000, 'Investment Returns'),
  tx('4', '2026-02-01', 'Income', 30_000, 'Freelance'),
  tx('5', '2026-03-01', 'Income', 50_000, 'Remittance'),
  tx('6', '2026-07-05', 'Income', 999, 'Salary'),
  tx('7', '2025-12-01', 'Investment', 24_000, '', 'DPS instalment'),
  tx('8', '2025-12-01', 'Investment', 99_000, '', 'FDR opened'),
];
const lines = incomeLines(txs, '2025-07-01', '2026-06-30');
assert.deepEqual(
  lines.map((l) => [l.category, l.head, l.amount]),
  [
    ['Salary', 'salary', 200_000],
    ['Remittance', 'exempt', 50_000],
    ['Freelance', 'business', 30_000],
    ['Investment Returns', 'interest', 12_000],
  ],
);
assert.deepEqual(sumByHead(lines), {
  salary: 200_000,
  interest: 12_000,
  rent: 0,
  business: 30_000,
  other: 0,
});
assert.equal(
  incomeLines(txs, '2025-07-01', '2026-06-30', { Freelance: 'other' }).find(
    (l) => l.category === 'Freelance',
  )!.head,
  'other',
);
assert.equal(defaultHead('House rent income'), 'rent');
assert.equal(defaultHead('Gift'), 'exempt');
assert.equal(defaultHead('Misc'), 'other');
assert.equal(eligibleInvestmentGuess(txs, '2025-07-01', '2026-06-30'), 24_000);

// ---- Zakat
assert.ok(Math.abs(NISAB_SILVER_GRAMS - 612.36) < 1e-9 && Math.abs(NISAB_GOLD_GRAMS - 87.48) < 1e-9);
const base = {
  basis: 'silver' as const,
  goldPricePerGram: 15_000,
  silverPricePerGram: 200,
  goldGrams: 0,
  silverGrams: 0,
  cashAndBank: 0,
  investments: 0,
  receivables: 0,
  businessStock: 0,
  otherAssets: 0,
  debts: 0,
  paid: 0,
};
let z = estimateZakat({ ...base, cashAndBank: 100_000 }); // nisab = 612.36 x 200 = 122,472
assert.equal(Math.round(z.nisab), 122_472);
assert.equal(z.liable, false);
assert.equal(z.due, 0);
z = estimateZakat({
  ...base,
  cashAndBank: 300_000,
  investments: 200_000,
  goldGrams: 20,
  debts: 50_000,
  paid: 5_000,
}); // gross 800,000 -> net 750,000
assert.deepEqual([z.grossWealth, z.netWealth, z.due, z.remaining], [800_000, 750_000, 18_750, 13_750]);
z = estimateZakat({ ...base, basis: 'gold', cashAndBank: 1_000_000 }); // gold nisab = 87.48 x 15,000 = 1,312,200
assert.equal(z.liable, false);
assert.equal(estimateZakat({ ...base, basis: 'gold', cashAndBank: 1_400_000 }).liable, true);
assert.equal(estimateZakat({ ...base, silverPricePerGram: 0, cashAndBank: 1 }).missingPrice, true);
assert.equal(estimateZakat({ ...base, cashAndBank: 400_000, paid: 99_999 }).remaining, 0);
assert.equal(zakatYearStart('2027-02-20'), '2026-03-04');
assert.equal(nextZakatDate('2026-03-04'), '2027-02-21');
assert.equal(
  zakatPaid(
    [
      tx('a', '2026-05-01', 'Expense', 5_000, 'Zakat'),
      tx('b', '2026-05-02', 'Expense', 700, '', 'যাকাত'),
      tx('c', '2026-05-03', 'Expense', 900, 'Food'),
      tx('d', '2025-01-01', 'Expense', 100, 'Zakat'),
    ],
    '2026-03-03',
    '2027-02-20',
  ),
  5_700,
);
console.log('TAX + ZAKAT TESTS OK');
