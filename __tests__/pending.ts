import { applyPending, PendingOp } from '../src/domain/pending';
import { buildRenameWrites, usageCount } from '../src/domain/rename';
import {
  friendlyError,
  GoogleApiError,
  NetworkError,
  AuthExpiredError,
  TableFullError,
} from '../src/services/google/errors';
import { tablesFor, isOlderTemplate } from '../src/schema/sheetSchema';
import { Transaction } from '../src/types';
let fail = 0;
const ok = (l: string, c: boolean) => {
  if (!c) {
    fail++;
    console.log('FAIL', l);
  }
};
const t = (id: string, row: number, over: Partial<Transaction> = {}): Transaction => ({
  row,
  id,
  date: '2026-12-01',
  type: 'Expense',
  account: 'bKash',
  toAccount: '',
  category: 'Food',
  amount: 100,
  payment: 'bKash',
  note: 'x',
  ...over,
});
const base = [t('a', 2), t('b', 3)];
const nt = (id: string, amount = 5) => ({
  id,
  date: '2026-12-02',
  type: 'Expense' as const,
  account: 'Cash',
  toAccount: '',
  category: '',
  amount,
  payment: '',
  note: 'n',
});
const ops: PendingOp[] = [
  { opId: '1', kind: 'tx.add', tx: nt('c') },
  { opId: '2', kind: 'tx.update', txId: 'a', tx: nt('a', 777) },
  { opId: '3', kind: 'tx.delete', txId: 'b' },
];
const out = applyPending(base, ops);
ok(
  'overlay add',
  out.some((x) => x.id === 'c' && x.row < 0),
);
ok(
  'overlay update keeps row',
  out.find((x) => x.id === 'a')!.amount === 777 && out.find((x) => x.id === 'a')!.row === 2,
);
ok('overlay delete', !out.some((x) => x.id === 'b'));
ok('overlay idempotent add', applyPending(out, [ops[0]!]).filter((x) => x.id === 'c').length === 1);
// rename
const txs = [
  t('a', 2, { account: 'bKash', category: '' }),
  t('b', 3, { type: 'Transfer', account: 'Cash', toAccount: 'bKash', category: '' }),
  t('c', 4, { category: 'Food', account: 'Cash' }),
];
const rec = [
  {
    row: 9,
    name: 'r',
    type: 'Expense' as const,
    amount: 1,
    frequency: 'Monthly' as const,
    cycleDate: '',
    account: 'bKash',
    category: 'Food',
  },
];
const kw = [{ row: 5, keyword: 'k', category: 'Food' }];
ok('usage account', usageCount('account', 'bKash', txs, rec, kw) === 3);
const w = buildRenameWrites('account', 'bKash', 'bKash Personal', txs, rec, kw)
  .map((x) => x.range)
  .sort();
ok(
  'rename account cells',
  JSON.stringify(w) === JSON.stringify(['Recurring!F9', 'Transactions!C2', 'Transactions!D3']),
);
const wc = buildRenameWrites('category', 'Food', 'Groceries', txs, rec, kw)
  .map((x) => x.range)
  .sort();
ok(
  'rename category cells',
  JSON.stringify(wc) === JSON.stringify(['Recurring!G9', 'Settings!L5', 'Transactions!E4']),
);
// errors
ok('err auth', friendlyError(new AuthExpiredError()).action === 'signin');
ok('err net', friendlyError(new NetworkError()).action === 'retry');
ok('err 404', friendlyError(new GoogleApiError(404, 'x')).action === 'reconnect');
ok(
  'err api off',
  friendlyError(new GoogleApiError(403, 'Google Sheets API has not been used in project')).title.includes(
    'not enabled',
  ),
);
ok('err full', friendlyError(new TableFullError('Settings')).title.includes('full'));
// versions
ok(
  'v1.1 cap',
  tablesFor('1.1.0').categories.lastRow === 39 && tablesFor(undefined).categories.lastRow === 39,
);
ok('v1.2 cap', tablesFor('1.2.0').categories.lastRow === 64);
ok('older', isOlderTemplate('1.1.0') && !isOlderTemplate('1.2.0'));
console.log(fail ? `${fail} failures` : 'PENDING/RENAME/ERROR TESTS OK');
process.exit(fail ? 1 : 0);
