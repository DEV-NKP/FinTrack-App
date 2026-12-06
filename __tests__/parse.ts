import { parseQuickEntry, parseSms } from '../src/domain/parse';
const acc = (name: string, type: 'Cash' | 'Bank' | 'Mobile Wallet', row: number) => ({
  row,
  name,
  type,
  opening: 0,
});
const accounts = [
  acc('Cash', 'Cash', 5),
  acc('bKash', 'Mobile Wallet', 6),
  acc('Nagad', 'Mobile Wallet', 7),
  acc('Bank – Primary', 'Bank', 9),
  acc('Bank – Savings', 'Bank', 10),
];
const methods = ['Cash', 'bKash', 'Debit Card', 'Bank Transfer'].map((name, i) => ({ row: i, name }));
let fail = 0;
const eq = (l: string, g: unknown, w: unknown) => {
  if (JSON.stringify(g) !== JSON.stringify(w)) {
    fail++;
    console.log('FAIL', l, JSON.stringify(g), 'want', JSON.stringify(w));
  }
};
const q = (s: string) => parseQuickEntry(s, accounts, methods, '2026-11-30');
let d = q('bkash 450 pathao');
eq('q1', [d.type, d.amount, d.account, d.note], ['Expense', 450, 'bKash', 'Pathao']);
d = q('salary 85k bank primary');
eq('q2', [d.type, d.amount, d.account], ['Income', 85000, 'Bank – Primary']);
d = q('transfer 5000 bank primary to bkash');
eq('q3', [d.type, d.amount, d.account, d.toAccount], ['Transfer', 5000, 'Bank – Primary', 'bKash']);
d = q('yesterday 1,200 lunch cash');
eq('q4', [d.amount, d.date, d.account, d.note], [1200, '2026-11-29', 'Cash', 'Lunch']);
let s = parseSms(
  'You have received Tk 2,500.00 from 01712345678. Fee Tk 0.00. Balance Tk 3,000.00. TrxID ABC123XYZ at 29/11/2026 14:30',
  accounts,
  '2026-11-30',
);
eq('s1', [s?.type, s?.amount, s?.date], ['Income', 2500, '2026-11-29']);
s = parseSms(
  'bKash: You have sent Tk 450.00 to 01898765432. Fee Tk 5.00. TrxID QWE789 at 28/11/2026',
  accounts,
  '2026-11-30',
);
eq('s2', [s?.type, s?.amount, s?.account, s?.date], ['Expense', 450, 'bKash', '2026-11-28']);
s = parseSms(
  'Your A/C XXXX1234 has been debited by BDT 1,200.00 for purchase at Shwapno',
  accounts,
  '2026-11-30',
);
eq('s3', [s?.type, s?.amount], ['Expense', 1200]);
s = parseSms('Nagad: Cash Out Tk 500.00 successful.', accounts, '2026-11-30');
eq('s4', [s?.type, s?.amount, s?.account], ['Expense', 500, 'Nagad']);
eq('s5', parseSms('hello there', accounts, '2026-11-30'), null);
console.log(fail ? `${fail} failures` : 'PARSER TESTS OK');
process.exit(fail ? 1 : 0);
