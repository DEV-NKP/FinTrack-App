import assert from 'node:assert/strict';
import {
  buildCashForecast,
  flexibleDailySpend,
  monthlyAverages,
  suggestInvestments,
} from '../src/domain/cashflow';
import { viewInvestment } from '../src/domain/investments';
import { viewLoan } from '../src/domain/loans';
import { viewRecurring } from '../src/domain/recurring';
import type { DueItem } from '../src/domain/schedules';
import type { Investment, Loan, RecurringItem, Transaction } from '../src/types';

const today = '2026-12-12';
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
const salary: RecurringItem = {
  row: 1,
  name: 'Salary',
  type: 'Income',
  amount: 50000,
  frequency: 'Monthly',
  cycleDate: '2026-01-25',
  account: 'Bank',
  category: 'Salary',
};
const rent: RecurringItem = {
  row: 2,
  name: 'Rent',
  type: 'Expense',
  amount: 15000,
  frequency: 'Monthly',
  cycleDate: '2026-01-05',
  account: 'Bank',
  category: 'Rent',
};
const recurring = [salary, rent].map((r) => viewRecurring(r, today, 7));
const fmt = (n: number) => `T${Math.round(n)}`;
const base = {
  today,
  buffer: 5000,
  txs: [] as Transaction[],
  recurring,
  loans: [],
  investments: [],
  links: {},
  scheduled: [] as DueItem[],
  payoutDues: [],
};

// ---- Everyday spending is learned from history, leaving out bills.
const history: Transaction[] = [];
for (let i = 1; i <= 60; i++) {
  const d = new Date(Date.UTC(2026, 11, 12 - i)).toISOString().slice(0, 10);
  history.push(tx(`f${i}`, d, 'Expense', 300, 'Food'));
}
history.push(tx('r1', '2026-12-05', 'Expense', 15000, 'Rent', 'Rent'));
const flex = flexibleDailySpend(history, recurring, today);
assert.ok(Math.abs(flex - 300) < 10, `flex ${flex}`); // 300/day, rent not counted

// ---- Plain forecast: salary on the 25th, rent on the 5th, everyday spending in between.
let f = buildCashForecast({ ...base, startBalance: 60000, txs: history });
assert.equal(f.points.length, 91);
assert.equal(f.points[0]!.expected, 60000);
const ev = (label: string) => f.events.filter((e) => e.label === label);
assert.equal(ev('Salary').length, 3);
assert.equal(ev('Salary')[0]!.date, '2026-12-25');
assert.equal(ev('Rent')[0]!.date, '2027-01-05');
assert.ok(f.points[1]!.expected < f.points[0]!.expected);
assert.ok(f.points[1]!.cautious < f.points[1]!.expected);
// Cash at day 13 = 60,000 - 13*300 + 50,000 salary on the 25th
const p13 = f.points[13]!;
assert.equal(Math.round(p13.expected), Math.round(60000 - 13 * flex + 50000));

// ---- Warning date: little cash, big bill ahead.
f = buildCashForecast({
  ...base,
  startBalance: 12000,
  txs: history,
  recurring: [rent].map((r) => viewRecurring(r, today, 7)),
});
assert.equal(f.warningExpected.level, 'negative');
assert.ok(f.warningExpected.date! <= '2027-01-05');
assert.ok(f.warningCautious.date! <= f.warningExpected.date!);
assert.ok(f.safeDailySpend !== null && f.safeDailySpend < flex);
// Plenty of cash: no warning and no daily limit.
f = buildCashForecast({ ...base, startBalance: 500000, txs: history });
assert.equal(f.warningCautious.level, 'none');
assert.equal(f.safeDailySpend, null);
// A buffer warning (not negative).
f = buildCashForecast({ ...base, startBalance: 20000, buffer: 15000, txs: [], recurring: [] });
assert.equal(f.warningExpected.level, 'none');
f = buildCashForecast({ ...base, startBalance: 20000, buffer: 25000, txs: [], recurring: [] });
assert.equal(f.warningExpected.level, 'low');
assert.equal(f.warningExpected.date, today);

// ---- EMIs, DPS instalments, FDR payouts, goal savings and unconfirmed dues.
const loan: Loan = {
  row: 1,
  name: 'Car loan',
  principal: 120000,
  rate: 0.1,
  tenureMonths: 12,
  start: '2026-06-20',
} as Loan;
const dps: Investment = {
  row: 1,
  type: 'DPS',
  name: 'City DPS',
  amount: 5000,
  tenureMonths: 24,
  rate: 0.08,
  start: '2026-10-05',
  method: 'DPS',
  status: 'Active',
  taxRate: 0.1,
};
const fdr: Investment = {
  row: 2,
  type: 'FDR',
  name: 'UCB FDR',
  amount: 100000,
  tenureMonths: 12,
  rate: 0.09,
  start: '2025-12-20',
  method: 'Simple',
  status: 'Active',
  taxRate: 0.1,
};
const due: DueItem = {
  id: 'auto:goal:G1:2026-12-01',
  kind: 'goal',
  sourceId: 'G1',
  planKey: 'goal:bike',
  name: 'Bike',
  date: '2026-12-01',
  amount: 4000,
  verb: 'Save',
  askAmount: false,
  tx: {
    id: 'x',
    date: '2026-12-01',
    type: 'Investment',
    account: 'Bank',
    toAccount: '',
    category: '',
    amount: 4000,
    payment: '',
    note: '',
  },
};
const internal: DueItem = {
  ...due,
  id: 'y',
  name: 'Trip',
  tx: { ...due.tx, type: 'Transfer', toAccount: 'Savings' },
};
f = buildCashForecast({
  ...base,
  startBalance: 80000,
  txs: history,
  recurring: [],
  loans: [viewLoan(loan, today, 7)],
  investments: [viewInvestment(dps, today, 7), viewInvestment(fdr, today, 7)],
  scheduled: [due, internal, { ...due, id: 'z', date: '2027-01-01', name: 'Bike' }],
});
assert.ok(f.events.some((e) => e.kind === 'emi' && e.label === 'Car loan EMI' && e.date === '2026-12-20'));
assert.equal(f.events.filter((e) => e.kind === 'dps').length, 3); // 5 Jan, 5 Feb, 5 Mar
const mat = f.events.find((e) => e.kind === 'maturity')!;
assert.equal(mat.date, '2026-12-20');
assert.equal(mat.certain, false);
assert.equal(Math.round(mat.amount), 108100);
assert.equal(f.events.filter((e) => e.kind === 'goal').length, 2); // overdue one counted today + the January one; the Transfer saving is ignored
assert.equal(f.events.find((e) => e.kind === 'goal')!.date, today);
// Cautious leaves the uncertain FDR payout out.
assert.ok(f.endExpected - f.endCautious > 100000 * 0.9);

// ---- Monthly summary and averages.
assert.ok(f.monthly.length >= 3);
const hist3: Transaction[] = [
  tx('a', '2026-09-10', 'Income', 60000),
  tx('b', '2026-09-12', 'Expense', 30000),
  tx('c', '2026-10-10', 'Income', 60000),
  tx('d', '2026-10-12', 'Expense', 40000),
  tx('e', '2026-11-10', 'Income', 60000),
  tx('g', '2026-11-12', 'Expense', 20000),
];
const av = monthlyAverages(hist3, today);
assert.deepEqual([av.income, av.expense, av.months], [60000, 30000, 3]);

// ---- Suggestions: emergency fund first, then a lump sum and a DPS; nothing while a shortfall is coming.
const calm = buildCashForecast({ ...base, startBalance: 400000, txs: hist3, recurring: [] });
const sug = suggestInvestments({
  forecast: calm,
  txs: hist3,
  investments: [],
  links: {},
  payoutDues: [],
  emergencyFundSaved: 50000,
  emergencyMonths: 6,
  assumedRate: 0.08,
  fmt,
});
assert.equal(sug[0]!.kind, 'emergency');
assert.ok(sug[0]!.amount! >= 100000); // target 180k, saved 50k
assert.ok(sug.some((s) => s.kind === 'invest'));
assert.ok(sug.some((s) => s.kind === 'dps' && s.amount === 15000));
const rich = suggestInvestments({
  forecast: calm,
  txs: hist3,
  investments: [],
  links: {},
  payoutDues: [],
  emergencyFundSaved: 500000,
  emergencyMonths: 6,
  assumedRate: 0.08,
  fmt,
});
assert.ok(rich[0]!.kind === 'invest' && rich[0]!.body.includes('assumed rate'));
const tight = buildCashForecast({
  ...base,
  startBalance: 12000,
  txs: history,
  recurring: [rent].map((r) => viewRecurring(r, today, 7)),
});
const warn = suggestInvestments({
  forecast: tight,
  txs: history,
  investments: [],
  links: {},
  payoutDues: [],
  emergencyFundSaved: 0,
  emergencyMonths: 6,
  assumedRate: 0.08,
  fmt,
});
assert.equal(warn.length, 1);
assert.equal(warn[0]!.kind, 'warning');
// A maturing FDR when cash is comfortable: safe to renew.
const withFdr = buildCashForecast({
  ...base,
  startBalance: 400000,
  txs: hist3,
  recurring: [],
  investments: [viewInvestment(fdr, today, 7)],
});
assert.ok(
  suggestInvestments({
    forecast: withFdr,
    txs: hist3,
    investments: [viewInvestment(fdr, today, 7)],
    links: {},
    payoutDues: [],
    emergencyFundSaved: 500000,
    emergencyMonths: 6,
    assumedRate: 0.08,
    fmt,
  }).some((s) => s.kind === 'maturity' && s.body.includes('renew')),
);
console.log('CASHFLOW TESTS OK');
