import assert from 'node:assert/strict';
import {
  expectedPayout,
  firstAutoDate,
  linkKey,
  planInvestmentAutomation,
  upcomingPayouts,
  Step,
} from '../src/domain/investmentLinks';
import { viewInvestment } from '../src/domain/investments';
import type { Investment, InvestmentLink } from '../src/types';

const fdr: Investment = {
  row: 14,
  type: 'FDR',
  name: 'Sonali FDR',
  amount: 100000,
  tenureMonths: 12,
  rate: 0.09,
  start: '2025-12-01',
  method: 'Simple',
  status: 'Active',
  taxRate: 0.1,
};
const dps: Investment = {
  row: 15,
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
const link = (o: Partial<InvestmentLink> = {}): InvestmentLink => ({
  bank: 'City Bank',
  renew: 'None',
  recordPayments: true,
  returnPrincipal: true,
  autoFrom: '2025-12-01',
  openingDone: '2025-12-01',
  ...o,
});
const base = {
  accounts: ['City Bank', 'Cash'],
  interestCategory: 'Investment Returns',
  fmt: (n: number) => String(Math.round(n)),
  txs: [] as { id: string }[],
};
const txs = (steps: Step[]) => steps.flatMap((s) => (s.kind === 'tx' ? [s.tx] : []));

// Unlinked investments do nothing.
assert.equal(
  planInvestmentAutomation({ ...base, investments: [fdr], links: {}, today: '2026-12-06' }).length,
  0,
);

// Matured FDR: principal back + interest after tax, then the row is closed.
let steps = planInvestmentAutomation({
  ...base,
  investments: [fdr],
  links: { [linkKey(fdr)]: link() },
  today: '2026-12-06',
});
let t = txs(steps);
assert.equal(t.find((x) => x.type === 'Investment')!.amount, -100000);
assert.equal(t.find((x) => x.type === 'Income')!.amount, 8100); // 9,000 interest - 10% tax
assert.equal(t.find((x) => x.type === 'Income')!.account, 'City Bank');
assert.equal(steps.at(-1)!.kind, 'close');

// Running twice never records twice (ids already present).
const again = planInvestmentAutomation({
  ...base,
  txs: t,
  investments: [fdr],
  links: { [linkKey(fdr)]: link() },
  today: '2026-12-06',
});
assert.equal(txs(again).length, 0);
assert.equal(again.at(-1)!.kind, 'close'); // closing is still retried

// Not matured yet -> nothing.
assert.equal(
  planInvestmentAutomation({
    ...base,
    investments: [fdr],
    links: { [linkKey(fdr)]: link() },
    today: '2026-11-30',
  }).filter((s) => s.kind !== 'link').length,
  0,
);

// Renew principal only: interest to bank, same principal, new start = maturity date.
steps = planInvestmentAutomation({
  ...base,
  investments: [fdr],
  links: { [linkKey(fdr)]: link({ renew: 'Principal' }) },
  today: '2026-12-06',
});
const ren = steps.find((s) => s.kind === 'renew');
assert.ok(ren && ren.kind === 'renew');
assert.equal(ren.investment.start, '2026-12-01');
assert.equal(ren.investment.amount, 100000);
assert.equal(
  txs(steps).some((x) => x.type === 'Investment' && x.amount < 0),
  false,
);

// Renew with interest: principal grows by the interest after tax.
steps = planInvestmentAutomation({
  ...base,
  investments: [fdr],
  links: { [linkKey(fdr)]: link({ renew: 'Principal + interest' }) },
  today: '2026-12-06',
});
const ren2 = steps.find((s) => s.kind === 'renew');
assert.ok(ren2 && ren2.kind === 'renew');
assert.equal(ren2.investment.amount, 108100);

// Renewal catches up several missed years, once each.
steps = planInvestmentAutomation({
  ...base,
  investments: [fdr],
  links: { [linkKey(fdr)]: link({ renew: 'Principal' }) },
  today: '2028-12-10',
});
assert.equal(steps.filter((s) => s.kind === 'renew').length, 3);

// No back-dating: an FDR that renews since 2020 but is linked today records nothing for the past, and only moves forward.
const old: Investment = { ...fdr, name: 'UCB FDR', start: '2020-12-19', tenureMonths: 12 };
steps = planInvestmentAutomation({
  ...base,
  investments: [old],
  links: { [linkKey(old)]: link({ renew: 'Principal', autoFrom: '2026-12-07', openingDone: '2020-12-19' }) },
  today: '2026-12-07',
});
assert.equal(txs(steps).length, 0);
const fwd = steps.find((s) => s.kind === 'renew');
assert.ok(fwd && fwd.kind === 'renew');
assert.equal(fwd.investment.start, '2025-12-19');
assert.equal(steps.filter((s) => s.kind === 'renew').length, 1);
// ...and when that cycle really matures after the link day, it pays out once.
steps = planInvestmentAutomation({
  ...base,
  investments: [fwd.investment as Investment],
  links: { [linkKey(fwd.investment)]: fwd.link },
  today: '2026-12-19',
});
assert.equal(txs(steps).filter((x) => x.type === 'Income').length, 1);
// Without renew, a maturity before the link day is left alone (nothing recorded, not closed).
steps = planInvestmentAutomation({
  ...base,
  investments: [old],
  links: { [linkKey(old)]: link({ autoFrom: '2026-12-07', openingDone: '2020-12-19' }) },
  today: '2026-12-07',
});
assert.equal(steps.length, 0);

// Every automatic entry carries its source id, and deleted ones (suppressed) never return.
steps = planInvestmentAutomation({
  ...base,
  investments: [fdr],
  links: { [linkKey(fdr)]: link({ sourceId: 'S1' }) },
  today: '2026-12-06',
});
assert.ok(txs(steps).every((x) => x.id.startsWith('auto:mat:S1:2026-12-01')));
const blockedId = txs(steps).find((x) => x.type === 'Income')!.id;
steps = planInvestmentAutomation({
  ...base,
  investments: [fdr],
  links: { [linkKey(fdr)]: link({ sourceId: 'S1', suppressed: [blockedId] }) },
  today: '2026-12-06',
});
assert.equal(
  txs(steps).some((x) => x.id === blockedId),
  false,
);

// DPS: instalments from autoFrom up to today, none in the future, none before autoFrom.
const dl = link({ autoFrom: '2026-10-05' });
steps = planInvestmentAutomation({
  ...base,
  investments: [dps],
  links: { [linkKey(dps)]: dl },
  today: '2026-12-06',
});
t = txs(steps);
assert.equal(t.length, 3);
assert.deepEqual(
  t.map((x) => x.date),
  ['2026-10-05', '2026-11-05', '2026-12-05'],
);
assert.ok(t.every((x) => x.type === 'Investment' && x.amount === 5000));
steps = planInvestmentAutomation({
  ...base,
  investments: [dps],
  links: { [linkKey(dps)]: link({ autoFrom: '2026-12-06' }) },
  today: '2026-12-06',
});
assert.equal(txs(steps).length, 0);

// FDR opening payment recorded once on the start date, and marked done.
const fresh: Investment = { ...fdr, name: 'New FDR', start: '2026-12-06' };
steps = planInvestmentAutomation({
  ...base,
  investments: [fresh],
  links: { [linkKey(fresh)]: link({ autoFrom: '2026-12-06', openingDone: undefined }) },
  today: '2026-12-06',
});
assert.equal(txs(steps).length, 1);
assert.equal(txs(steps)[0]!.amount, 100000);
assert.ok(steps.some((s) => s.kind === 'link' && s.link.openingDone === '2026-12-06'));

// Account that no longer exists never receives money.
assert.equal(
  planInvestmentAutomation({
    ...base,
    accounts: ['Cash'],
    investments: [fdr],
    links: { [linkKey(fdr)]: link() },
    today: '2026-12-06',
  }).length,
  0,
);

// "Return principal" off -> interest only.
steps = planInvestmentAutomation({
  ...base,
  investments: [fdr],
  links: { [linkKey(fdr)]: link({ returnPrincipal: false }) },
  today: '2026-12-06',
});
assert.equal(txs(steps).length, 1);

// Payout preview + first automatic day.
const v = viewInvestment({ ...fdr, start: '2026-12-20' }, '2026-12-06', 30);
assert.equal(Math.round(expectedPayout(v).toBank), 108100 - 0);
assert.equal(
  upcomingPayouts([viewInvestment({ ...fdr, start: '2025-12-20' }, '2026-12-06', 30)], {}, '2026-12-31')
    .length,
  1,
);
assert.equal(firstAutoDate('2026-01-01', '2026-12-06'), '2026-12-06');
assert.equal(firstAutoDate('2027-01-01', '2026-12-06'), '2027-01-01');

// Ask first: matured FDR waits for "Received"; typing the real amount records exactly that.
import { settlement } from '../src/domain/investmentLinks';
const askLink = link({ confirmPayout: true, sourceId: 'S9' });
const dues: any[] = [];
steps = planInvestmentAutomation({
  ...base,
  investments: [fdr],
  links: { [linkKey(fdr)]: askLink },
  today: '2026-12-06',
  payoutDues: dues,
});
assert.equal(steps.length, 0);
assert.equal(dues.length, 1);
assert.equal(dues[0].expectedCash, 108100);
// Typed amount 107,500 (more tax taken): principal back 100,000 + interest 7,500, then closed.
const typed = settlement({
  investment: fdr,
  link: askLink,
  sourceId: 'S9',
  bank: 'City Bank',
  label: 'FDR Sonali FDR',
  maturity: '2026-12-01',
  date: '2026-12-15',
  principalBack: 100000,
  interest: 7500,
  renews: false,
  interestCategory: 'Investment Returns',
  feeCategory: '',
  auto: false,
});
assert.deepEqual(
  typed.txs.map((x) => [x.type, x.amount, x.date]),
  [
    ['Investment', -100000, '2026-12-15'],
    ['Income', 7500, '2026-12-15'],
  ],
);
assert.equal(typed.next, null);
// Once those entries exist the FDR is no longer waiting.
dues.length = 0;
steps = planInvestmentAutomation({
  ...base,
  txs: typed.txs,
  investments: [fdr],
  links: { [linkKey(fdr)]: askLink },
  today: '2026-12-06',
  payoutDues: dues,
});
assert.equal(dues.length, 0);
assert.equal(steps.at(-1)!.kind, 'close');
// Lower than the deposit is recorded as an expense, never a negative income.
assert.equal(
  settlement({
    investment: fdr,
    link: askLink,
    sourceId: 'S9',
    bank: 'City Bank',
    label: 'x',
    maturity: '2026-12-01',
    date: '2026-12-01',
    principalBack: 100000,
    interest: -500,
    renews: false,
    interestCategory: '',
    feeCategory: 'Fees',
    auto: false,
  }).txs[1]!.type,
  'Expense',
);

// DPS "ask first": instalments wait as dues, nothing is recorded by itself, paid or skipped ones disappear.
const dpsLink = link({ autoFrom: '2026-10-05', confirmInstalments: true, sourceId: 'D1' });
const instal: any[] = [];
steps = planInvestmentAutomation({
  ...base,
  investments: [dps],
  links: { [linkKey(dps)]: dpsLink },
  today: '2026-12-06',
  instalmentDues: instal,
});
assert.equal(txs(steps).length, 0);
assert.deepEqual(
  instal.map((x) => x.date),
  ['2026-10-05', '2026-11-05', '2026-12-05'],
);
assert.ok(
  instal.every(
    (x) =>
      x.kind === 'dps' && x.amount === 5000 && x.tx.type === 'Investment' && x.id.startsWith('auto:dps:D1:'),
  ),
);
instal.length = 0;
planInvestmentAutomation({
  ...base,
  txs: [{ id: instal.length ? '' : 'auto:dps:D1:2026-10-05' }],
  investments: [dps],
  links: { [linkKey(dps)]: { ...dpsLink, suppressed: ['auto:dps:D1:2026-11-05'] } },
  today: '2026-12-06',
  instalmentDues: instal,
});
assert.deepEqual(
  instal.map((x) => x.date),
  ['2026-12-05'],
);
// Without "ask first" the same instalments are recorded automatically (as before).
assert.equal(
  txs(
    planInvestmentAutomation({
      ...base,
      investments: [dps],
      links: { [linkKey(dps)]: link({ autoFrom: '2026-10-05' }) },
      today: '2026-12-06',
    }),
  ).length,
  3,
);
console.log('INVESTMENT LINK TESTS OK');
