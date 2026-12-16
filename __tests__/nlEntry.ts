import assert from 'node:assert/strict';
import {
  extractAmount,
  extractDate,
  parseEntries,
  parseEntry,
  splitEntries,
  toAsciiDigits,
  NlContext,
} from '../src/domain/nlEntry';

const cat = (name: string, type: 'Expense' | 'Income' = 'Expense') => ({ row: 0, name, type, budget: 0 });
const ctx: NlContext = {
  today: '2026-12-12', // a Saturday
  accounts: [
    { row: 1, name: 'Cash', type: 'Cash', opening: 0 },
    { row: 2, name: 'City Bank', type: 'Bank', opening: 0 },
    { row: 3, name: 'bKash', type: 'Mobile Wallet', opening: 0 },
    { row: 4, name: 'Nagad', type: 'Mobile Wallet', opening: 0 },
  ],
  payments: ['Auto', 'Cash', 'bKash', 'Nagad', 'Rocket', 'Debit Card', 'Credit Card', 'Bank Transfer'].map(
    (name, i) => ({ row: i, name }),
  ),
  categories: [
    cat('Food & Dining'),
    cat('Transport'),
    cat('Housing / Rent'),
    cat('Groceries'),
    cat('Utilities'),
    cat('Health'),
    cat('Shopping'),
    cat('Salary', 'Income'),
    cat('Investment Returns', 'Income'),
    cat('Freelance', 'Income'),
  ],
  rules: [{ row: 1, keyword: 'uber', category: 'Transport' }],
  defaultAccount: 'City Bank',
  defaultPayment: 'Auto',
};
const one = (t: string) => parseEntry(t, ctx);

// Amounts
assert.equal(extractAmount('lunch 250').amount, 250);
assert.equal(extractAmount('৳1,200 shirt').amount, 1200);
assert.equal(extractAmount('85k salary').amount, 85000);
assert.equal(extractAmount('1.5k tea').amount, 1500);
assert.equal(extractAmount('2 lakh fdr').amount, 200000);
assert.equal(extractAmount('rice 100+50').amount, 150);
assert.equal(extractAmount('৫০০ টাকা বাজার').amount, 500);
assert.equal(extractAmount('buy 2 shirts 1500 tk').amount, 1500);
assert.equal(extractAmount('no number here').amount, null);
assert.equal(toAsciiDigits('১২৩৪৫৬৭৮৯০'), '1234567890');

// Dates
assert.equal(extractDate('lunch yesterday', '2026-12-12').date, '2026-12-11');
assert.equal(extractDate('3 days ago coffee', '2026-12-12').date, '2026-12-09');
assert.equal(extractDate('on friday', '2026-12-12').date, '2026-12-11'); // most recent Friday
assert.equal(extractDate('last saturday', '2026-12-12').date, '2026-12-05'); // today is Saturday -> a week ago
assert.equal(extractDate('5 dec rent', '2026-12-12').date, '2026-12-05');
assert.equal(extractDate('rent dec 20', '2026-12-12').date, '2025-12-20'); // not in the future
assert.equal(extractDate('2026-11-03 fuel', '2026-12-12').date, '2026-11-03');
assert.equal(extractDate('গতকাল চা', '2026-12-12').date, '2026-12-11');
assert.equal(extractDate('৫ ডিসেম্বর বাজার', '2026-12-12').date, '2026-12-05');
assert.equal(extractDate('hello', '2026-12-12').date, null);

// Entries
let e = one('lunch 250 bKash');
assert.deepEqual(
  [e.type, e.amount, e.payment, e.account, e.category, e.note, e.date],
  ['Expense', 250, 'bKash', 'bKash', 'Food & Dining', 'Lunch', '2026-12-12'],
);
e = one('yesterday salary 85k city bank');
assert.deepEqual(
  [e.type, e.amount, e.account, e.category, e.date],
  ['Income', 85000, 'City Bank', 'Salary', '2026-12-11'],
);
e = one('রিকশা ৫০ ক্যাশ');
assert.deepEqual([e.type, e.amount, e.payment, e.category], ['Expense', 50, 'Cash', 'Transport']);
e = one('বাজার ১২০০ নগদ');
assert.equal(e.amount, 1200);
assert.equal(e.payment, 'Nagad');
assert.ok(e.warnings.some((w) => w.includes('নগদ')));
e = one('transfer 5000 from city bank to bkash');
assert.deepEqual([e.type, e.amount, e.account, e.toAccount], ['Transfer', 5000, 'City Bank', 'bKash']);
e = one('withdraw 2000 city bank to cash');
assert.deepEqual([e.type, e.account, e.toAccount], ['Transfer', 'City Bank', 'Cash']);
e = one('invested 20000 fdr');
assert.equal(e.type, 'Investment');
assert.equal(e.amount, 20000);
e = one('uber 350');
assert.equal(e.category, 'Transport'); // from the Sheet's keyword rule
e = one('electricity bill 1800 bkash');
assert.equal(e.category, 'Utilities');
e = one('got 12k freelance project');
assert.deepEqual([e.type, e.amount, e.category], ['Income', 12000, 'Freelance']);
e = one('interest received 3500 city bank');
assert.deepEqual([e.type, e.category], ['Income', 'Investment Returns']);
e = one('something without a number');
assert.equal(e.complete, false);
assert.ok(e.warnings[0]!.includes('No amount'));
e = one('coffee 120');
assert.equal(e.account, 'City Bank');
assert.equal(e.payment, 'Auto'); // defaults

// Several entries in one message
assert.deepEqual(splitEntries('tea 20, lunch 250\nrickshaw 40; buy rice, dal 500'), [
  'tea 20',
  'lunch 250',
  'rickshaw 40',
  'buy rice, dal 500',
]);
assert.deepEqual(splitEntries('lunch 1,200 bkash'), ['lunch 1,200 bkash']);
assert.deepEqual(splitEntries('tea 20, bkash'), ['tea 20 bkash']);
const many = parseEntries('tea 20, lunch 250 bkash, 3 days ago rent 15000', ctx);
assert.deepEqual(
  many.map((x) => [x.amount, x.note]),
  [
    [20, 'Tea'],
    [250, 'Lunch'],
    [15000, 'Rent'],
  ],
);
assert.equal(many[2]!.date, '2026-12-09');
assert.equal(many[2]!.category, 'Housing / Rent');

// Voice: repeated results replace each other instead of piling up.
import { voiceText } from '../src/lib/voice';
assert.equal(voiceText('', 'cash 200 travel'), 'cash 200 travel');
assert.equal(voiceText('', 'cash 200 travel, cash 200 travel, cash 200 travel'), 'cash 200 travel');
assert.equal(voiceText('tea 20', 'lunch 250'), 'tea 20, lunch 250');
assert.equal(voiceText('tea 20,', 'lunch 250'), 'tea 20, lunch 250');
let box = 'tea 20';
for (const guess of ['lunch', 'lunch 250', 'lunch 250 bkash', 'lunch 250 bkash', 'lunch 250 bkash'])
  box = voiceText('tea 20', guess);
assert.equal(box, 'tea 20, lunch 250 bkash'); // five results, one entry
assert.equal(voiceText('tea 20', ''), 'tea 20');
assert.equal(parseEntries(voiceText('', 'cash 200 travel, Cash 200 Travel'), ctx).length, 1);
console.log('NL ENTRY TESTS OK');
