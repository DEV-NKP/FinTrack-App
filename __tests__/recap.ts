import assert from 'node:assert/strict';
import { buildRecap, nextRecapTime, recapPeriod } from '../src/domain/recap';
import type { Transaction } from '../src/types';

const tx = (
  id: string,
  date: string,
  type: Transaction['type'],
  amount: number,
  category = '',
  payment = 'Cash',
): Transaction => ({
  row: 0,
  id,
  date,
  type,
  account: 'Bank',
  toAccount: '',
  category,
  amount,
  payment,
  note: '',
});
const fmt = (n: number) => `T${Math.round(n)}`;

// Periods: today is Saturday 12 Dec 2026.
assert.deepEqual(recapPeriod('week', '2026-12-12'), {
  from: '2026-11-30',
  to: '2026-12-06',
  label: 'Last week',
});
const m = recapPeriod('month', '2026-12-12');
assert.deepEqual([m.from, m.to, m.label], ['2026-11-01', '2026-11-30', 'November 2026']);
assert.deepEqual(
  [recapPeriod('year', '2026-12-12').from, recapPeriod('year', '2026-12-12').label],
  ['2026-01-01', '2026 so far'],
);
assert.equal(recapPeriod('year', '2027-01-03').label, '2026');
assert.equal(recapPeriod('month', '2027-01-03').from, '2026-12-01');

const txs = [
  tx('1', '2026-10-05', 'Expense', 1000, 'Food'),
  tx('2', '2026-11-03', 'Income', 50000, 'Salary'),
  tx('3', '2026-11-04', 'Expense', 4000, 'Food', 'bKash'),
  tx('4', '2026-11-20', 'Expense', 6000, 'Rent'),
  tx('5', '2026-03-01', 'Income', 40000, 'Salary'),
  tx('6', '2026-03-09', 'Expense', 30000, 'Shopping'),
];
const month = buildRecap({ kind: 'month', today: '2026-12-12', txs, rules: [], accounts: [], fmt });
assert.equal(month.title, 'November 2026 recap');
assert.equal(month.report.totals.expense, 10000);
assert.ok(
  month.body.includes('You spent T10000') &&
    month.body.includes('up 900%') &&
    month.body.includes('saved 80%') &&
    month.body.includes('Rent was the biggest cost'),
);
const empty = buildRecap({ kind: 'week', today: '2026-12-12', txs, rules: [], accounts: [], fmt });
assert.ok(empty.body.startsWith('No transactions recorded'));

const year = buildRecap({ kind: 'year', today: '2026-12-12', txs, rules: [], accounts: [], fmt });
assert.equal(year.title, 'Your 2026 so far in review');
assert.equal(year.year!.bestMonth!.month, 'November');
assert.equal(year.year!.worstMonth!.month, 'October');
assert.equal(year.year!.topSpendMonth!.month, 'March');
assert.equal(year.year!.biggestExpense!.amount, 30000);
assert.ok(year.year!.longestNoSpendStreak > 200);
assert.equal(year.year!.topPayment!.label, 'Cash');

// Next notification time (local time).
const now = new Date(2026, 11, 12, 10, 0); // Sat 12 Dec 10:00
const wk = nextRecapTime('week', now, { weekday: 5, hour: 19, monthDay: 1 });
assert.deepEqual([wk.getDay(), wk.getHours(), wk.getDate()], [5, 19, 18]);
assert.equal(nextRecapTime('week', now, { weekday: 6, hour: 9, monthDay: 1 }).getDate(), 19); // today 09:00 already passed -> next Saturday
assert.equal(nextRecapTime('week', now, { weekday: 6, hour: 20, monthDay: 1 }).getDate(), 12); // later today
const mo = nextRecapTime('month', now, { weekday: 5, hour: 9, monthDay: 1 });
assert.deepEqual([mo.getFullYear(), mo.getMonth(), mo.getDate()], [2027, 0, 1]);
console.log('RECAP TESTS OK');

// Most recent recap time.
import { lastRecapTime } from '../src/domain/recap';
const lw = lastRecapTime('week', now, { weekday: 5, hour: 19, monthDay: 1 });
assert.deepEqual([lw.getDay(), lw.getDate(), lw.getHours()], [5, 11, 19]); // Fri 11 Dec 19:00
assert.equal(lastRecapTime('week', now, { weekday: 6, hour: 9, monthDay: 1 }).getDate(), 12); // today 09:00 already passed
assert.equal(lastRecapTime('week', now, { weekday: 6, hour: 20, monthDay: 1 }).getDate(), 5); // today 20:00 not yet -> last Saturday
const lm = lastRecapTime('month', now, { weekday: 5, hour: 9, monthDay: 1 });
assert.deepEqual([lm.getMonth(), lm.getDate()], [11, 1]);
assert.equal(lastRecapTime('month', now, { weekday: 5, hour: 9, monthDay: 20 }).getMonth(), 10); // 20 Dec is still ahead -> 20 Nov
console.log('RECAP TIMES OK');
