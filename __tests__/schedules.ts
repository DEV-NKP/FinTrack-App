import assert from 'node:assert/strict';
import { billKey, byDateAmount, goalKey, planSchedules } from '../src/domain/schedules';
import type { Goal, RecurringItem, SchedulePlan } from '../src/types';

const accounts = ['City Bank', 'Savings', 'Cash'];
const goal: Goal = { row: 18, name: 'Bike', target: 10000, saved: 0, targetDate: '', monthlyPlan: 0 };
const plan = (o: Partial<SchedulePlan> = {}): SchedulePlan => ({
  sourceId: 'G1',
  confirm: true,
  notify: true,
  account: 'City Bank',
  toAccount: 'Savings',
  amount: 4000,
  mode: 'monthly',
  startFrom: '2026-10-05',
  suppressed: [],
  ...o,
});
const base = {
  recurring: [] as RecurringItem[],
  accounts,
  fallbackAccount: 'Cash',
  txIds: new Set<string>(),
};

// Goal with confirmation: every month since the plan started is DUE until paid (nothing before the start date).
let r = planSchedules({ ...base, goals: [goal], plans: { [goalKey('Bike')]: plan() }, today: '2026-12-07' });
assert.deepEqual(
  r.dues.map((d) => d.date),
  ['2026-10-05', '2026-11-05', '2026-12-05'],
);
assert.deepEqual(
  r.dues.map((d) => d.amount),
  [4000, 4000, 2000],
); // last payment is capped at what is left
assert.ok(
  r.dues.every(
    (d) => d.tx.type === 'Transfer' && d.tx.toAccount === 'Savings' && d.tx.id.startsWith('auto:goal:G1:'),
  ),
);
assert.equal(r.upcoming.length, 0);
assert.equal(r.autos.length, 0);

// Paying one removes it from the list; the rest are unchanged.
r = planSchedules({
  ...base,
  txIds: new Set([r.dues[0]!.id]),
  goals: [{ ...goal, saved: 4000 }],
  plans: { [goalKey('Bike')]: plan() },
  today: '2026-12-07',
});
assert.deepEqual(
  r.dues.map((d) => d.date),
  ['2026-11-05', '2026-12-05'],
);
assert.deepEqual(
  r.dues.map((d) => d.amount),
  [4000, 2000],
);

// Skipped / deleted payments (suppressed) never return.
r = planSchedules({
  ...base,
  goals: [goal],
  plans: { [goalKey('Bike')]: plan({ suppressed: ['auto:goal:G1:2026-10-05'] }) },
  today: '2026-12-07',
});
assert.equal(r.dues.length, 2);

// No confirmation: recorded by itself, and the goal's saved amount is raised once.
r = planSchedules({
  ...base,
  goals: [goal],
  plans: { [goalKey('Bike')]: plan({ confirm: false }) },
  today: '2026-12-07',
});
assert.equal(r.dues.length, 0);
assert.equal(r.autos.length, 3);
assert.equal(r.autoSteps.filter((s) => s.kind === 'tx').length, 3);
const saved = r.autoSteps.find((s) => s.kind === 'goalSaved');
assert.ok(saved && saved.kind === 'goalSaved');
assert.equal(saved.add, 10000);

// A goal plan starting today is never back-filled; future payments only show as upcoming.
r = planSchedules({
  ...base,
  goals: [goal],
  plans: { [goalKey('Bike')]: plan({ startFrom: '2026-12-07' }) },
  today: '2026-12-07',
});
assert.deepEqual(
  r.dues.map((d) => d.date),
  ['2026-12-07'],
);
assert.equal(r.upcoming.length, 1); // only the next 60 days are listed

// No savings account chosen: recorded as an investment-style entry (money set aside).
r = planSchedules({
  ...base,
  goals: [goal],
  plans: { [goalKey('Bike')]: plan({ toAccount: '' }) },
  today: '2026-10-06',
});
assert.equal(r.dues[0]!.tx.type, 'Investment');

// Goal reached -> congratulations once; no more payments.
r = planSchedules({
  ...base,
  goals: [{ ...goal, saved: 10000 }],
  plans: { [goalKey('Bike')]: plan() },
  today: '2026-12-07',
});
assert.equal(r.completed.length, 1);
assert.equal(r.dues.length, 0);
r = planSchedules({
  ...base,
  goals: [{ ...goal, saved: 10000 }],
  plans: { [goalKey('Bike')]: plan({ celebrated: true }) },
  today: '2026-12-07',
});
assert.equal(r.completed.length, 0);

// "By date" ends at the target date and the amount is worked out.
assert.equal(byDateAmount(12000, 0, '2026-12-05', '2027-05-05'), 2000); // Dec..May = 6 payments
const g2: Goal = { ...goal, targetDate: '2027-02-05' };
r = planSchedules({
  ...base,
  goals: [g2],
  plans: { [goalKey('Bike')]: plan({ mode: 'byDate', amount: 2500, startFrom: '2026-12-05' }) },
  today: '2027-06-01',
});
assert.equal(r.dues.length, 3); // Dec, Jan, Feb only

// Bills: monthly rent from the plan start, salary shows "Receive", weekly works too.
const rent: RecurringItem = {
  row: 9,
  name: 'Rent',
  type: 'Expense',
  amount: 15000,
  frequency: 'Monthly',
  cycleDate: '2024-01-03',
  account: 'City Bank',
  category: 'Housing / Rent',
};
const salary: RecurringItem = {
  row: 10,
  name: 'Salary',
  type: 'Income',
  amount: 50000,
  frequency: 'Monthly',
  cycleDate: '2024-01-10',
  account: 'City Bank',
  category: 'Salary',
};
r = planSchedules({
  ...base,
  goals: [],
  recurring: [rent, salary],
  plans: {
    [billKey('Rent')]: plan({ sourceId: 'R1', startFrom: '2026-11-20' }),
    [billKey('Salary')]: plan({ sourceId: 'S1', startFrom: '2026-11-20' }),
  },
  today: '2026-12-07',
});
assert.deepEqual(
  r.dues.map((d) => `${d.name}@${d.date}`),
  ['Rent@2026-12-03'],
);
assert.equal(r.upcoming.find((u) => u.name === 'Salary')!.verb, 'Receive');
assert.equal(r.dues[0]!.tx.type, 'Expense');
assert.equal(r.dues[0]!.tx.category, 'Housing / Rent');
assert.ok(r.dues[0]!.id.startsWith('auto:rec:R1:'));
// Auto bills: no due list, created by themselves.
r = planSchedules({
  ...base,
  goals: [],
  recurring: [rent],
  plans: { [billKey('Rent')]: plan({ sourceId: 'R1', startFrom: '2026-09-01', confirm: false }) },
  today: '2026-12-07',
});
assert.equal(r.dues.length, 0);
assert.deepEqual(
  r.autos.map((a) => a.date),
  ['2026-09-03', '2026-10-03', '2026-11-03', '2026-12-03'],
);
// Account deleted -> falls back; none at all -> skipped.
r = planSchedules({
  ...base,
  goals: [],
  recurring: [{ ...rent, account: 'Gone' }],
  plans: { [billKey('Rent')]: plan({ sourceId: 'R1', startFrom: '2026-12-01' }) },
  today: '2026-12-07',
});
assert.equal(r.dues[0]!.tx.account, 'Cash');
console.log('SCHEDULE TESTS OK');

// ---- Deleting an automatic entry remembers its id on the right owner.
import { suppressId } from '../src/domain/suppress';
import { hash } from '../src/domain/sources';
const owned = {
  links: {
    'ucb fdr|2020-12-19': {
      bank: 'City Bank',
      renew: 'None',
      recordPayments: true,
      returnPrincipal: true,
      autoFrom: '2026-12-07',
    } as never,
  },
  plans: { [goalKey('Bike')]: plan({ sourceId: 'G1' }) },
};
let sup = suppressId(owned, 'auto:goal:G1:2026-10-05', true);
assert.deepEqual(sup.data.plans[goalKey('Bike')]!.suppressed, ['auto:goal:G1:2026-10-05']);
assert.equal(sup.change?.kind, 'plan');
sup = suppressId(sup.data, 'auto:goal:G1:2026-10-05', false);
assert.deepEqual(sup.data.plans[goalKey('Bike')]!.suppressed, []);
// Older investment links have no source id; theirs is derived from the key, so older entries are still found.
const legacy = suppressId(owned, `auto:dps:${hash('ucb fdr|2020-12-19')}:2026-12-19`, true);
assert.equal(legacy.change?.kind, 'link');
assert.equal(legacy.data.links['ucb fdr|2020-12-19']!.suppressed!.length, 1);
assert.equal(suppressId(owned, 'plain-uuid', true).change, null);
assert.equal(suppressId(owned, 'auto:rec:NOPE:2026-01-01', true).change, null);
console.log('SUPPRESS TESTS OK');

// ---- Duplicate cleaner: keeps the first row of an automatic id and removes the rest. Never touches typed entries.
import { duplicateRows } from '../src/domain/dedupe';
const dup = duplicateRows([
  { id: 'auto:dps:S1:2026-12-05', row: 12 },
  { id: 'auto:dps:S1:2026-12-05', row: 9 },
  { id: 'auto:dps:S1:2026-12-05', row: 30 },
  { id: 'auto:rec:S2:2026-12-01', row: 5 },
  { id: 'abc', row: 6 },
  { id: 'abc', row: 7 },
  { id: 'auto:goal:G:2026-12-01', row: -5 },
  { id: 'auto:goal:G:2026-12-01', row: 8 },
]);
assert.deepEqual(dup, [{ id: 'auto:dps:S1:2026-12-05', keep: 9, remove: [12, 30] }]);
console.log('DEDUPE TESTS OK');
