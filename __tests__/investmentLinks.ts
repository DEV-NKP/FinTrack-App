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
console.log('INVESTMENT LINK TESTS OK');
