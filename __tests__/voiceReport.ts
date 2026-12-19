import assert from 'node:assert/strict';
import { bnWordsToDigits, parseEntry } from '../src/domain/nlEntry';
import { relativeDays } from '../src/lib/format';
import { buildCashForecast } from '../src/domain/cashflow';
import { buildReport } from '../src/domain/reportBuilder';
import { periodFor } from '../src/domain/reports';
import { reportHtml } from '../src/services/reportHtml';

// Spoken Bangla amounts become digits.
assert.match(bnWordsToDigits('পাঁচশো টাকা রিকশা'), /\b500\b/);
assert.match(bnWordsToDigits('দুই হাজার পাঁচশো বেতন'), /\b2500\b/);
assert.match(bnWordsToDigits('দেড় হাজার ক্যাশ'), /\b1500\b/);
assert.match(bnWordsToDigits('এক লাখ বিনিয়োগ'), /\b100000\b/);
assert.equal(bnWordsToDigits('tea 20'), 'tea 20');

// Income / investment / transfer are recognised, in both languages.
const ctx = {
  today: '2026-12-17',
  accounts: [
    { name: 'Cash', row: 1, type: 'Cash', opening: 0 },
    { name: 'City Bank', row: 2, type: 'Bank', opening: 0 },
  ],
  payments: [],
  categories: [],
  rules: [],
  defaultAccount: 'Cash',
  defaultPayment: '',
} as never;
const kind = (t: string) => parseEntry(t, ctx);
assert.equal(kind('বেতন পেয়েছি ৫০০০০ city bank').type, 'Income');
assert.equal(kind('বেতন পেয়েছি ৫০০০০ city bank').amount, 50000);
assert.equal(kind('got 5000 freelance').type, 'Income');
assert.equal(kind('I got lunch 200').type, 'Expense');
assert.equal(kind('ডিপিএস ৫০০০ জমা দিলাম').type, 'Investment');
assert.equal(kind('invest 10000 in fdr').type, 'Investment');
assert.equal(kind('ক্যাশ আউট ২০০০ city bank থেকে cash').type, 'Transfer');
assert.equal(kind('পাঁচশো টাকা রিকশা').amount, 500);

// Long gaps stay short enough for one line.
assert.equal(relativeDays(-859), '2y 4m ago');
assert.equal(relativeDays(-3), '3d ago');
assert.equal(relativeDays(0), 'today');

// The PDF carries the logo, the cover and (when asked) the forecast section.
const fmt = {
  currencySymbol: '৳',
  lakhCrore: true,
  hideAmounts: false,
  bnDigits: false,
  decimals: 0,
} as never;
const accounts = [{ row: 1, name: 'Cash', type: 'Cash', opening: 1000 }] as never;
const tx = (id: string, date: string, type: string, amount: number) =>
  ({
    row: 1,
    id,
    date,
    type,
    account: 'Cash',
    toAccount: '',
    category: '',
    amount,
    payment: '',
    note: id,
  }) as never;
const report = buildReport({
  txs: [tx('a', '2026-12-02', 'Income', 5000), tx('b', '2026-12-05', 'Expense', 700)],
  rules: [],
  accounts,
  period: periodFor('month', '2026-12-17', 7),
  fmt: (n: number) => `T${Math.round(n)}`,
});
const forecast = buildCashForecast({
  today: '2026-12-17',
  days: 60,
  startBalance: 5300,
  buffer: 1000,
  txs: [tx('a', '2026-12-02', 'Income', 5000), tx('b', '2026-12-05', 'Expense', 700)],
  recurring: [],
  loans: [],
  investments: [],
  links: {},
  scheduled: [],
  payoutDues: [],
} as never);
const withFc = reportHtml({ report, fmt, owner: 'Niloy', forecast });
assert.ok(withFc.includes('Cash forecast') && withFc.includes('Coming up') === forecast.events.length > 0);
assert.ok(withFc.includes('Fin<b>Track</b>') && withFc.includes('Financial report'));
assert.ok(!withFc.includes('NaN') && !withFc.includes('undefined'));
// Every page has its own header, footer and "Page n of N"; N is the real number of pages.
const pageCount = (withFc.match(/class="page"/g) ?? []).length;
assert.ok(pageCount >= 2);
assert.equal((withFc.match(new RegExp(`Page \\d+ of ${pageCount}`, 'g')) ?? []).length, pageCount);
assert.equal((withFc.match(/class="footer"/g) ?? []).length, pageCount);
assert.equal((withFc.match(/class="slim"/g) ?? []).length, pageCount - 1);
const without = reportHtml({ report, fmt });
assert.ok(!without.includes('Cash forecast'));
console.log('VOICE + REPORT TESTS OK');
