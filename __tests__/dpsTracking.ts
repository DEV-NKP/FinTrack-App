import assert from 'node:assert/strict';
import { implicitDpsLink, linkKey, planInvestmentAutomation } from '../src/domain/investmentLinks';
import { suppressId } from '../src/domain/suppress';
import type { DueItem } from '../src/domain/schedules';
import { SlotTable } from '../src/services/sheet/slotTable';
import type { Investment, InvestmentLink } from '../src/types';

/** The DPS from the bug report: 5000 BDT a month, started 17 September 2024, never linked to a bank. */
const dps: Investment = {
  row: 3,
  type: 'DPS',
  name: 'Dutch-Bangla DPS',
  amount: 5000,
  tenureMonths: 60,
  rate: 0.09,
  start: '2024-09-17',
  method: 'DPS',
  status: 'Active',
  taxRate: 0.1,
};
const run = (o: Partial<Parameters<typeof planInvestmentAutomation>[0]> = {}) => {
  const instalmentDues: DueItem[] = [];
  const instalmentUpcoming: DueItem[] = [];
  const steps = planInvestmentAutomation({
    investments: [dps],
    links: {},
    txs: [],
    today: '2026-12-16',
    accounts: ['Cash', 'City Bank'],
    fallbackAccount: 'City Bank',
    interestCategory: '',
    fmt: String,
    instalmentDues,
    instalmentUpcoming,
    ...o,
  });
  return { steps, instalmentDues, instalmentUpcoming };
};

// 1) Never linked: every month since the start date is due (Sep 2024 .. Nov 2026 = 27; 17 Dec is still ahead), nothing is recorded by itself.
{
  const r = run();
  assert.equal(r.instalmentDues.length, 27);
  assert.equal(r.instalmentDues[0]!.date, '2024-09-17');
  assert.equal(r.instalmentDues[26]!.date, '2026-11-17');
  assert.ok(
    r.instalmentDues.every((d) => d.amount === 5000 && d.tx.account === 'City Bank' && d.kind === 'dps'),
  );
  assert.equal(
    r.steps.filter((s) => s.kind === 'tx').length,
    0,
    'asking first: nothing is written by itself',
  );
  // The next instalment is announced ahead of time (60-day look-ahead).
  assert.deepEqual(
    r.instalmentUpcoming.map((d) => d.date),
    ['2026-12-17', '2027-01-17'],
  );
}

// 2) A DPS whose type says DPS but whose interest method was left on Simple is still a monthly plan.
{
  const r = run({ investments: [{ ...dps, method: 'Simple' }] });
  assert.equal(r.instalmentDues.length, 27);
}

// 3) Months already typed by hand are recognised: one entry covers one month, a few days either side.
{
  const hand = (id: string, date: string) => ({
    id,
    date,
    type: 'Investment' as const,
    amount: 5000,
    note: 'dutch-bangla dps monthly',
  });
  const r = run({ txs: [hand('a', '2024-09-15'), hand('b', '2024-10-19'), hand('c', '2026-11-17')] });
  assert.equal(r.instalmentDues.length, 24);
  assert.ok(
    !r.instalmentDues.some(
      (d) => d.date === '2024-09-17' || d.date === '2024-10-17' || d.date === '2026-11-17',
    ),
  );
  // An entry for another amount or another name is not mistaken for an instalment.
  const other = run({
    txs: [
      { ...hand('x', '2024-09-17'), amount: 900 },
      { ...hand('y', '2024-10-17'), note: 'FDR' },
    ],
  });
  assert.equal(other.instalmentDues.length, 27);
}

// 4) Already paid (the automatic id exists) or skipped (suppressed) months are not asked again.
{
  const first = run().instalmentDues[0]!;
  const paid = run({ txs: [{ id: first.id }] });
  assert.equal(paid.instalmentDues.length, 26);
  const key = linkKey(dps);
  const link: InvestmentLink = { ...implicitDpsLink(dps), suppressed: [first.id] };
  const skipped = run({ links: { [key]: link } });
  assert.equal(skipped.instalmentDues.length, 26);
}

// 5) "Only from today" (the person switched the old months off): nothing before the first automatic day.
{
  const key = linkKey(dps);
  const link: InvestmentLink = { ...implicitDpsLink(dps), autoFrom: '2026-12-16', fromStart: false };
  const r = run({ links: { [key]: link } });
  assert.equal(r.instalmentDues.length, 0);
  assert.equal(r.instalmentUpcoming[0]!.date, '2026-12-17');
}

// 6) Without "ask me first" the instalments are recorded by themselves, from the account the person chose (or the default).
{
  const key = linkKey(dps);
  const link: InvestmentLink = {
    ...implicitDpsLink(dps),
    confirmInstalments: false,
    autoFrom: '2026-10-01',
    bank: '',
  };
  const r = run({ links: { [key]: link } });
  const txs = r.steps.filter((s) => s.kind === 'tx');
  assert.equal(txs.length, 2); // 17 Oct and 17 Nov; 17 Dec is still ahead
  assert.ok(txs.every((s) => s.kind === 'tx' && s.tx.account === 'City Bank')); // no account chosen: the default one
}
{
  const key = linkKey(dps);
  const link: InvestmentLink = {
    ...implicitDpsLink(dps),
    confirmInstalments: false,
    autoFrom: '2026-10-01',
    bank: 'Cash',
  };
  const txs = run({ links: { [key]: link } }).steps.filter((s) => s.kind === 'tx');
  assert.ok(txs.every((s) => s.kind === 'tx' && s.tx.account === 'Cash' && s.tx.amount === 5000));
}

// 7) Tracking switched off: no instalments at all.
{
  const key = linkKey(dps);
  const r = run({ links: { [key]: { ...implicitDpsLink(dps), recordPayments: false } } });
  assert.equal(r.instalmentDues.length + r.instalmentUpcoming.length, 0);
}

// 8) An unlinked DPS never gets maturity payouts, renewals or closing by itself.
{
  const old: Investment = { ...dps, start: '2020-01-05', tenureMonths: 12 };
  const r = run({ investments: [old] });
  assert.equal(r.steps.filter((s) => s.kind === 'close' || s.kind === 'renew').length, 0);
}

// 9) Skipping an instalment of an unlinked DPS creates its settings on the spot, and the skip survives.
{
  const due = run().instalmentDues[5]!;
  const r = suppressId({ links: {}, plans: {} }, due.id, true, [dps]);
  assert.ok(r.change && r.change.kind === 'link');
  assert.deepEqual((r.change!.value as InvestmentLink).suppressed, [due.id]);
  const after = run({ links: r.data.links });
  assert.equal(after.instalmentDues.length, 26);
  assert.ok(!after.instalmentDues.some((d) => d.id === due.id));
  // Bringing it back (Undo) works too.
  const back = suppressId(r.data, due.id, false, [dps]);
  assert.equal(run({ links: back.data.links }).instalmentDues.length, 27);
}

// 10) Writing many rows at once: one read and one write instead of three requests per row.
async function manyRows() {
  const calls: string[] = [];
  const sheet: unknown[][] = [['x'], ['y']]; // two rows already used
  const api = {
    async batchGet() {
      calls.push('get');
      return [sheet.map((r) => [r[0]])];
    },
    async batchUpdate(_id: string, data: { range: string; values: unknown[][] }[]) {
      calls.push(`update:${data.length}`);
    },
    async batchClear() {},
    async sheetTitles() {
      return [];
    },
  };
  const table = new SlotTable<{ row: number; id: string }>(
    api as never,
    'sid',
    { tab: 'T', firstRow: 5, lastRow: 20, readCols: ['A', 'A'], writeSegments: [[0, 0]] } as never,
    {
      decode: (v: unknown[], row: number) => (v[0] ? { row, id: String(v[0]) } : null),
      encode: (i: { id: string }) => [i.id],
    } as never,
  );
  const rows = await table.addMany([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  assert.deepEqual(rows, [7, 8, 9]);
  assert.deepEqual(calls, ['get', 'update:3']);
  assert.deepEqual(await table.addMany([]), []);
}

manyRows()
  .then(() => console.log('DPS TRACKING TESTS OK'))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
