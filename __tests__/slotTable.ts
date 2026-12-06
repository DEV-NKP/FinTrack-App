import { TABLES } from '../src/schema/sheetSchema';
import { Cell, ConflictError, SheetsPort } from '../src/services/google/errors';
import { txCodec, recurringCodec } from '../src/services/sheet/codecs';
import { SlotTable, TableFullError } from '../src/services/sheet/slotTable';

/** In-memory fake of one Google Sheet: sparse grid + formula-column sentinels that must never be overwritten. */
class FakeSheet implements SheetsPort {
  cells = new Map<string, Cell>();
  writes: string[] = [];
  private static col = (c: string) => c.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  private static name = (n: number) => {
    let s = '';
    while (n > 0) {
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  };
  private parse(range: string) {
    const m = range.split('!')[1]!.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/)!;
    return { c1: FakeSheet.col(m[1]!), r1: +m[2]!, c2: FakeSheet.col(m[3] ?? m[1]!), r2: +(m[4] ?? m[2]!) };
  }
  async batchGet(_: string, ranges: string[]) {
    return ranges.map((rg) => {
      const { c1, r1, c2, r2 } = this.parse(rg);
      const out: Cell[][] = [];
      for (let r = r1; r <= r2; r++) {
        const row: Cell[] = [];
        for (let c = c1; c <= c2; c++) row.push(this.cells.get(`${FakeSheet.name(c)}${r}`) ?? '');
        while (row.length && row[row.length - 1] === '') row.pop();
        out.push(row);
      }
      while (out.length && out[out.length - 1]!.length === 0) out.pop();
      return out;
    });
  }
  async batchUpdate(_: string, data: { range: string; values: Cell[][] }[]) {
    for (const d of data) {
      const { c1, r1 } = this.parse(d.range);
      this.writes.push(d.range);
      d.values.forEach((row, i) =>
        row.forEach((v, j) => this.cells.set(`${FakeSheet.name(c1 + j)}${r1 + i}`, v)),
      );
    }
  }
  async batchClear(_: string, ranges: string[]) {
    for (const rg of ranges) {
      const { c1, r1, c2, r2 } = this.parse(rg);
      for (let r = r1; r <= r2; r++)
        for (let c = c1; c <= c2; c++) this.cells.delete(`${FakeSheet.name(c)}${r}`);
    }
  }
}
let fail = 0;
const ok = (l: string, c: boolean) => {
  if (!c) {
    fail++;
    console.log('FAIL', l);
  }
};
const tx = (id: string, amount: number) => ({
  id,
  date: '2026-11-30',
  type: 'Expense' as const,
  account: 'Cash',
  toAccount: '',
  category: '',
  amount,
  payment: 'Cash',
  note: 'n' + id,
});

(async () => {
  const fake = new FakeSheet();
  // formula columns I:K hold sentinels that must survive every write
  for (let r = 2; r < 8; r++) {
    fake.cells.set(`I${r}`, 'FORMULA');
    fake.cells.set(`J${r}`, 'FORMULA');
    fake.cells.set(`K${r}`, 'FORMULA');
  }
  const t = new SlotTable(fake, 'x', TABLES.transactions, txCodec);
  ok('add row 2', (await t.add(tx('a', 10))) === 2);
  ok('add row 3', (await t.add(tx('b', 20))) === 3);
  ok('add row 4', (await t.add(tx('c', 30))) === 4);
  let list = await t.list();
  ok('list 3', list.length === 3 && list[1]!.amount === 20 && list[1]!.id === 'b');
  ok('date serial written', typeof fake.cells.get('A2') === 'number');
  await t.update(3, tx('b', 25));
  list = await t.list();
  ok('update', list[1]!.amount === 25);
  await t.remove(3);
  list = await t.list();
  ok('delete leaves gap', list.length === 2 && !list.some((x) => x.id === 'b'));
  ok('slot reused', (await t.add(tx('d', 40))) === 3);
  for (const col of 'IJK')
    for (let r = 2; r < 6; r++) ok(`formula ${col}${r} intact`, fake.cells.get(`${col}${r}`) === 'FORMULA');
  ok(
    'no write touched I:K',
    fake.writes.every((w) => !/![IJK]\d/.test(w)),
  );
  // conflict: someone edits the sheet between read and write
  await t.list();
  fake.cells.set('F4', 999);
  let conflict = false;
  try {
    await t.update(4, tx('c', 31));
  } catch (e) {
    conflict = e instanceof ConflictError;
  }
  ok('conflict detected', conflict);
  await t.update(4, tx('c', 31), { force: true });
  ok('force overrides', (await t.list()).find((x) => x.id === 'c')!.amount === 31);
  // capacity
  const small = new FakeSheet();
  const rt = new SlotTable(small, 'y', { ...TABLES.recurring, lastRow: 10 }, recurringCodec);
  const item = {
    name: 'x',
    type: 'Expense' as const,
    amount: 1,
    frequency: 'Monthly' as const,
    cycleDate: '2026-11-01',
    account: 'Cash',
    category: '',
  };
  await rt.add(item);
  await rt.add(item);
  let full = false;
  try {
    await rt.add(item);
  } catch (e) {
    full = e instanceof TableFullError;
  }
  ok('table full error', full);
  console.log(fail ? `${fail} failures` : 'SLOT TABLE TESTS OK');
  process.exit(fail ? 1 : 0);
})();
