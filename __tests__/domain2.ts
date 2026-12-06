import fs from 'node:fs';
import { AlertCtx, AlertRule, buildSchedule, evaluateConditions } from '../src/domain/alerts';
import { calendarEvents } from '../src/domain/calendar';
import { dpsMaturity, fdMaturity, monthlyToReach, monthsToReach } from '../src/domain/calc';
import {
  accountIcon,
  categoryGroup,
  categoryIcon,
  ICON_CHOICES,
  paymentIcon,
  typeIcon,
} from '../src/domain/categoryMeta';
import { incomeOverview } from '../src/domain/income';
import { occurrences, viewRecurring } from '../src/domain/recurring';
import { Transaction } from '../src/types';
import { PAGES } from '../src/features/pages';
import { mk, searchItems } from '../src/domain/search';

let fail = 0;
const ok = (l: string, c: boolean) => {
  if (!c) {
    fail++;
    console.log('FAIL', l);
  }
};
const fmt = (n: number) => `Tk ${Math.round(n)}`;
// occurrences
ok(
  'monthly occ',
  JSON.stringify(
    occurrences({ cycleDate: '2026-01-31', frequency: 'Monthly' }, '2026-02-01', '2026-04-30'),
  ) === JSON.stringify(['2026-02-28', '2026-03-31', '2026-04-30']),
);
ok(
  'weekly occ',
  occurrences({ cycleDate: '2026-11-23', frequency: 'Weekly' }, '2026-12-01', '2026-12-20').join() ===
    '2026-12-07,2026-12-14',
);
ok(
  'yearly occ',
  occurrences({ cycleDate: '2026-03-15', frequency: 'Yearly' }, '2026-12-01', '2028-01-01').join() ===
    '2027-03-15',
);
// alerts
const tx = (over: Partial<Transaction>): Transaction => ({
  row: 2,
  id: 'i' + Math.random(),
  date: '2026-12-02',
  type: 'Expense',
  account: 'Cash',
  toAccount: '',
  category: 'Dining Out',
  amount: 100,
  payment: '',
  note: '',
  ...over,
});
const rec = (r: Parameters<typeof viewRecurring>[0]) => viewRecurring(r, '2026-12-02', 7);
const ctx: AlertCtx = {
  today: '2026-12-02',
  txs: [tx({ amount: 6000, id: 'big' }), tx({ date: '2026-11-20', id: 'old' })],
  balances: { Cash: 300, bKash: 5000 },
  totalBalance: 5300,
  budget: [
    { category: 'Dining Out', budget: 5000, spent: 4200, remaining: 800, used: 0.84, status: 'Warning' },
  ],
  income: 50000,
  expense: 40000,
  recurring: [
    rec({
      row: 9,
      name: 'Rent',
      type: 'Expense',
      amount: 22000,
      frequency: 'Monthly',
      cycleDate: '2026-11-05',
      account: 'Cash',
      category: '',
    }),
  ],
  investments: [],
  loans: [],
  goals: [],
  fmt,
};
const R = (id: string, trigger: AlertRule['trigger']): AlertRule => ({
  id,
  name: id,
  enabled: true,
  trigger,
});
const fired = evaluateConditions(
  [
    R('lo', { kind: 'balance_below', account: 'Cash', amount: 500 }),
    R('hi', { kind: 'balance_above', account: 'bKash', amount: 10000 }),
    R('bud', { kind: 'budget_percent', category: 'Dining Out', percent: 0.8 }),
    R('big', { kind: 'large_transaction', amount: 5000 }),
    R('sr', { kind: 'savings_rate_below', percent: 0.3 }),
    R('spend', { kind: 'spend_over', category: 'Dining Out', amount: 5000, window: 'day' }),
  ],
  ctx,
);
const keys = fired.map((f) => f.key);
ok('below fires', keys.includes('lo:Cash:balance_below'));
ok('above does not fire', !keys.some((k) => k.startsWith('hi:')));
ok(
  'budget fires',
  keys.some((k) => k.startsWith('bud:')),
);
ok('large fires once', keys.filter((k) => k.startsWith('big:')).length === 1);
ok('savings waits until day 10', !keys.some((k) => k.startsWith('sr:')));
ok(
  'savings fires later in month',
  evaluateConditions([R('sr', { kind: 'savings_rate_below', percent: 0.3 })], { ...ctx, today: '2026-12-12' })
    .length === 1,
);
ok(
  'spend day fires (6000>=5000)',
  keys.some((k) => k.startsWith('spend:')),
);
ok(
  'disabled skipped',
  evaluateConditions(
    [{ ...R('x', { kind: 'balance_below', account: 'Cash', amount: 500 }), enabled: false }],
    ctx,
  ).length === 0,
);
const sched = buildSchedule(
  [R('b', { kind: 'bill_due', daysBefore: 2 }), R('d', { kind: 'daily_reminder', hour: 20, minute: 0 })],
  ctx,
  new Date(2026, 11, 2, 21, 0),
);
ok(
  'schedule has rent reminder 3 Jan? (due 5 Dec -> 3 Dec 09:00)',
  sched.some((s) => s.title.includes('Rent') && s.when.getDate() === 3 && s.when.getHours() === 9),
);
ok(
  'daily skips passed time today',
  !sched.some((s) => s.key === 'd:2026-12-02') && sched.some((s) => s.key === 'd:2026-12-03'),
);
ok(
  'schedule sorted',
  sched.every((s, i) => i === 0 || sched[i - 1]!.when <= s.when),
);
// calendar + income
const ev = calendarEvents({
  recurring: [
    rec({
      row: 9,
      name: 'Salary',
      type: 'Income',
      amount: 85000,
      frequency: 'Monthly',
      cycleDate: '2026-12-01',
      account: '',
      category: 'Salary',
    }),
  ],
  loans: [],
  investments: [],
  goals: [],
  from: '2026-12-01',
  to: '2027-02-28',
});
ok('calendar 3 salaries', ev.length === 3 && ev[0]!.kind === 'income');
const io = incomeOverview(
  [
    rec({
      row: 9,
      name: 'Salary',
      type: 'Income',
      amount: 85000,
      frequency: 'Monthly',
      cycleDate: '2026-12-01',
      account: '',
      category: 'Salary',
    }),
  ],
  [tx({ type: 'Income', category: 'Salary', amount: 85000, date: '2026-12-01' })],
  '2026-12',
  [],
);
ok(
  'income received',
  io.sources[0]!.status === 'Received' &&
    io.receivedThisMonth === 85000 &&
    Math.round(io.expectedMonthly) === 85000,
);
// calc
ok('fd simple', Math.round(fdMaturity(100000, 0.09, 1)) === 109000);
ok('dps', Math.abs(dpsMaturity(10000, 12, 0.085) - 125525) < 1);
ok('monthlyToReach 0%', monthlyToReach(120000, 12) === 10000);
ok('monthsToReach', monthsToReach(120000, 10000) === 12);
// icons exist
const glyph = JSON.parse(
  fs.readFileSync(
    'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json',
    'utf8',
  ),
) as Record<string, number>;
const used = new Set<string>([
  ...PAGES.map((p) => p.icon),
  ...ICON_CHOICES,
  ...[
    'Groceries',
    'Dining Out',
    'Transport',
    'Rent',
    'Utilities',
    'Mobile',
    'Health',
    'Education',
    'Shopping',
    'Entertainment',
    'Subscriptions',
    'Loan EMI',
    'Insurance',
    'Personal Care',
    'Family & Gifts',
    'Donation',
    'Travel',
    'Commute',
    'Bank Charges',
    'Kids & School',
    'Pets',
    'Salary',
    'Freelance',
    'Business',
    'Bonus',
    'Pocket Money',
    'Pension',
    'Rental Income',
    'Investment Returns',
    'Gift Received',
    'Uncategorized',
    'Miscellaneous',
    'Fuel & Vehicle',
    'Home & Maintenance',
    'zzz',
  ].map((n) => categoryIcon(n)),
  accountIcon('Cash'),
  accountIcon('Bank'),
  accountIcon('Mobile Wallet'),
  accountIcon('Mobile Wallet', 'bKash'),
  ...['Cash', 'bKash', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Cheque', 'Other'].map(paymentIcon),
  ...['Income', 'Expense', 'Transfer', 'Investment'].map(typeIcon),
]);
for (const i of used) ok(`icon exists: ${i}`, i in glyph);
ok('group', categoryGroup('Salary') === 'Income' && categoryGroup('Dining Out') === 'Lifestyle');
const idx = [
  ...PAGES.map((p) =>
    mk({
      kind: 'page',
      title: p.title,
      subtitle: p.desc,
      route: p.route,
      icon: p.icon,
      extra: p.keywords,
      boost: 2,
    }),
  ),
  mk({
    kind: 'transaction',
    title: 'Pathao ride',
    subtitle: 'Transport',
    route: '/add',
    icon: 'x',
    extra: '450',
  }),
];
ok('search salary -> income page', searchItems(idx, 'salary')[0]?.route === '/income');
ok(
  'search bank charge -> periodic',
  searchItems(idx, 'bank charge').some((r) => r.route === '/periodic'),
);
ok('search notification -> alerts', searchItems(idx, 'notification')[0]?.route === '/alerts');
ok(
  'search amount finds tx',
  searchItems(idx, '450').some((r) => r.kind === 'transaction'),
);
ok('search nonsense empty', searchItems(idx, 'zzzqqq').length === 0);
ok('page ids unique', new Set(PAGES.map((p) => p.id)).size === PAGES.length);
console.log(fail ? `${fail} failures` : 'DOMAIN2 TESTS OK');
process.exit(fail ? 1 : 0);
