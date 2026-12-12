import assert from 'node:assert/strict';
import { bucketize, buildReport, grainFor, previousPeriod } from '../src/domain/reportBuilder';
import { periodFor } from '../src/domain/reports';
import type { AccountDef, Transaction } from '../src/types';

const tx = (
  id: string,
  date: string,
  type: Transaction['type'],
  amount: number,
  category = '',
  account = 'Bank',
): Transaction => ({
  row: 0,
  id,
  date,
  type,
  account,
  toAccount: '',
  category,
  amount,
  payment: 'Cash',
  note: '',
});
const accounts: AccountDef[] = [{ row: 1, name: 'Bank', type: 'Bank', opening: 1000 } as AccountDef];
const txs = [
  tx('1', '2026-11-03', 'Expense', 300, 'Food'),
  tx('2', '2026-11-20', 'Income', 5000, 'Salary'),
  tx('3', '2026-12-01', 'Income', 6000, 'Salary'),
  tx('4', '2026-12-02', 'Expense', 500, 'Food'),
  tx('5', '2026-12-02', 'Expense', 200, 'Transport'),
  tx('6', '2026-12-10', 'Expense', 100, 'Food'),
  tx('7', '2026-12-10', 'Investment', 1000, '', 'Bank'),
];
const fmt = (n: number) => `T${Math.round(n)}`;

// Periods: day, week (Mon-Sun), all.
assert.deepEqual(periodFor('day', '2026-12-10', 7), {
  from: '2026-12-10',
  to: '2026-12-10',
  label: '2026-12-10',
});
const wk = periodFor('week', '2026-12-10', 7);
assert.equal(wk.from, '2026-12-07');
assert.equal(wk.to, '2026-12-13');
assert.equal(periodFor('last30', '2026-12-10', 7).from, '2026-11-11');

// Bar size follows the span.
assert.equal(grainFor(periodFor('week', '2026-12-10', 7)), 'day');
assert.equal(grainFor(periodFor('month', '2026-12-10', 7)), 'day');
assert.equal(grainFor(periodFor('last90', '2026-12-10', 7)), 'week');
assert.equal(grainFor(periodFor('year', '2026-12-10', 7)), 'month');
assert.equal(grainFor({ from: '2020-01-01', to: '2026-12-10', label: 'All time' }), 'year');

// December report: totals, previous period, buckets, balance.
const dec = periodFor('month', '2026-12-10', 7);
const r = buildReport({ txs, rules: [], accounts, period: dec, fmt });
assert.equal(r.totals.income, 6000);
assert.equal(r.totals.expense, 800);
assert.equal(r.totals.invested, 1000);
assert.equal(r.buckets.length, 31);
assert.equal(r.buckets[1]!.expense, 700);
assert.equal(r.openingBalance, 1000 - 300 + 5000); // before December
assert.equal(r.closingBalance, 5700 + 6000 - 800 - 1000);
assert.equal(r.balance.length, 31);
assert.equal(r.balance[0], 5700 + 6000);
assert.equal(r.expenseCats[0]!.category, 'Food');
assert.equal(r.expenseCats[0]!.amount, 600);
assert.equal(r.expenseCats[0]!.prev, 300);
assert.equal(Math.round(r.expenseCats[0]!.change! * 100), 100);
assert.equal(r.biggest[0]!.amount, 500);
assert.equal(r.stats.noSpendDays, 29);
assert.equal(r.accounts[0]!.change, 6000 - 800 - 1000);
assert.ok(r.insights.some((x) => x.includes('Food is your biggest cost')));
assert.ok(r.insights.some((x) => x.includes('higher than the previous period')));

// Year by months, all time has no comparison, empty period says so.
const year = buildReport({ txs, rules: [], accounts, period: periodFor('year', '2026-12-10', 7), fmt });
assert.equal(year.buckets.length, 12);
assert.equal(year.buckets[10]!.expense, 300);
const all = buildReport({
  txs,
  rules: [],
  accounts,
  period: { from: '2026-11-03', to: '2026-12-10', label: 'All time' },
  all: true,
  fmt,
});
assert.equal(all.prev, null);
assert.equal(all.prevTotals, null);
assert.deepEqual(buildReport({ txs: [], rules: [], accounts, period: dec, fmt }).insights, [
  'No transactions in this period.',
]);
assert.equal(previousPeriod(dec, false)!.to, '2026-11-30');
// Buckets cover the whole period even when empty.
assert.equal(bucketize([], periodFor('week', '2026-12-10', 7), 'day').length, 7);
console.log('REPORT BUILDER TESTS OK');

// ---- The PDF page: built without errors for busy, empty and all-time reports, contains charts and escapes text.
import { reportHtml } from '../src/services/reportHtml';
const prefs = {
  currencySymbol: '৳',
  lakhCrore: true,
  hideAmounts: false,
  bnDigits: false,
  decimals: 0,
} as never;
const busy = buildReport({
  txs: [...txs, tx('9', '2026-12-11', 'Expense', 50, '<b>Evil & co</b>')],
  rules: [],
  accounts,
  period: dec,
  fmt,
});
const page = reportHtml({ report: busy, fmt: prefs, owner: 'Niloy' });
assert.ok(page.startsWith('<!doctype html>'));
assert.ok((page.match(/<svg/g) ?? []).length >= 3);
assert.ok(page.includes('Financial report') && page.includes('Niloy') && page.includes('Biggest expenses'));
assert.ok(!page.includes('<b>Evil') && page.includes('&lt;b&gt;Evil &amp; co'));
assert.ok(page.includes('NaN') === false && page.includes('undefined') === false);
for (const [name, rep] of [
  ['empty', buildReport({ txs: [], rules: [], accounts, period: dec, fmt })],
  ['all', all],
  ['year', year],
] as const) {
  const h = reportHtml({ report: rep, fmt: prefs });
  assert.ok(!h.includes('NaN') && !h.includes('undefined'), `${name} report has NaN/undefined`);
}
console.log('REPORT HTML OK');
