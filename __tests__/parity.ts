// Run: npx tsx __tests__/parity.ts   (Phase 2 converts this into Jest tests)
import fs from 'node:fs';
import { accountBalances, monthTotals, resolveCategory } from '../src/domain/aggregate';
import { viewRecurring } from '../src/domain/recurring';
import { viewInvestment } from '../src/domain/investments';
import { viewLoan } from '../src/domain/loans';
import { budgetLines, viewGoal } from '../src/domain/budget';

const f = JSON.parse(fs.readFileSync(__dirname + '/fixtures/parity.json', 'utf8'));
let fail = 0;
const check = (label: string, got: unknown, want: unknown) => {
  const ok = typeof got === 'number' && typeof want === 'number' ? Math.abs(got - want) < 0.01 : got === want;
  if (!ok) {
    fail++;
    console.log('MISMATCH', label, got, want);
  }
};
for (const t of f.tx) check(`category row ${t.row}`, resolveCategory(t, f.kw), t.finalCategory);
const bal = accountBalances(f.acc, f.tx);
for (const [name, want] of Object.entries(f.bal)) check(`balance ${name}`, bal[name], want);
f.months.forEach((m: any, i: number) => {
  const ym = `2026-${String(i + 1).padStart(2, '0')}`;
  const got = monthTotals(f.tx, ym);
  check(`income ${ym}`, got.income, m.income);
  check(`expense ${ym}`, got.expense, m.expense);
  check(`invested ${ym}`, got.invested, m.invested);
});
for (const r of f.rec) {
  const v = viewRecurring(r, f.today, 7);
  check(`${r.name} nextDue`, v.nextDue, r.exp.nextDue);
  check(`${r.name} days`, v.daysUntil, r.exp.days);
  check(`${r.name} monthlyEq`, v.monthlyEq, r.exp.monthlyEq);
  check(`${r.name} monthsToDue`, v.monthsToDue, r.exp.monthsToDue);
  if (r.exp.setAside !== null) check(`${r.name} setAside`, v.setAsideNow ?? -1, r.exp.setAside);
}
for (const i of f.inv) {
  const v = viewInvestment(i, f.today, f.invDays),
    e = i.exp;
  check(`${i.name} maturity`, v.maturity, e.maturity);
  check(`${i.name} invested`, v.investedToDate, e.investedToDate);
  check(`${i.name} gross`, v.expectedGross, e.expectedGross);
  check(`${i.name} net`, v.netMaturity, e.netMaturity);
  check(`${i.name} accrued`, v.accrued, e.accrued);
  check(`${i.name} current`, v.currentValue, e.currentValue);
  check(`${i.name} alert`, v.alert, e.alert);
}
for (const l of f.loans) {
  const v = viewLoan(l, f.today, f.dueDays),
    e = l.exp;
  check('emi', v.emi, e.emi);
  check('paid', v.paid, e.paid);
  check('outstanding', v.outstanding, e.outstanding);
  check('nextDue', v.nextDue, e.nextDue);
  check('loan status', v.status, e.status);
  check('remaining', v.remainingPayable, e.remaining);
}
for (const g of f.goals) {
  const v = viewGoal(g, f.today),
    e = g.exp;
  check(`${g.name} remaining`, v.remaining, e.remaining);
  check(`${g.name} required`, v.requiredPerMonth, e.required);
  check(`${g.name} monthsLeft`, v.monthsLeft ?? -1, e.monthsLeft);
  check(`${g.name} status`, v.status, e.status);
}
const ym = f.today.slice(0, 7);
const bl = budgetLines(f.cats, f.tx, ym, f.kw, f.warn);
for (const b of f.bud) {
  const m = bl.find((x) => x.category === b.category)!;
  check(`budget ${b.category} spent`, m.spent, b.spent);
  check(`budget ${b.category} status`, m.status, b.status);
}
console.log(
  fail === 0
    ? `PARITY OK (${f.tx.length} transactions, ${f.rec.length} recurring items)`
    : `${fail} mismatches`,
);
process.exit(fail ? 1 : 0);
