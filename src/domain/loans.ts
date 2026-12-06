import { addMonths, daysBetween, monthsBetween } from '@/lib/dates';
import { Loan } from '@/types';

export interface LoanView extends Loan {
  emi: number;
  paid: number;
  endDate: string;
  nextDue: string | null;
  outstanding: number;
  totalInterest: number;
  paidSoFar: number;
  remainingPayable: number;
  daysToNext: number | null;
  status: 'Paid off' | 'EMI due soon' | 'Active';
}
export const emiOf = (p: number, rate: number, n: number): number =>
  rate === 0 ? p / n : (p * (rate / 12)) / (1 - (1 + rate / 12) ** -n);

/** Port of Loans sheet formulas G:P. */
export function viewLoan(l: Loan, today: string, dueAlertDays: number): LoanView {
  const emi = emiOf(l.principal, l.rate, l.tenureMonths);
  const paid = l.start > today ? 0 : Math.min(l.tenureMonths, monthsBetween(l.start, today));
  const done = paid >= l.tenureMonths;
  const i = l.rate / 12;
  const outstanding = done
    ? 0
    : Math.max(
        0,
        l.rate === 0
          ? l.principal - emi * paid
          : l.principal * (1 + i) ** paid - (emi * ((1 + i) ** paid - 1)) / i,
      );
  const nextDue = done ? null : addMonths(l.start, paid + 1);
  const daysToNext = nextDue ? daysBetween(today, nextDue) : null;
  return {
    ...l,
    emi,
    paid,
    endDate: addMonths(l.start, l.tenureMonths),
    nextDue,
    outstanding,
    totalInterest: emi * l.tenureMonths - l.principal,
    paidSoFar: emi * paid,
    remainingPayable: emi * (l.tenureMonths - paid),
    daysToNext,
    status: done ? 'Paid off' : daysToNext! <= dueAlertDays ? 'EMI due soon' : 'Active',
  };
}

export interface AmortRow {
  n: number;
  date: string;
  emi: number;
  interest: number;
  principal: number;
  balance: number;
}
export function amortization(l: Loan, extraMonthly = 0): AmortRow[] {
  const emi = emiOf(l.principal, l.rate, l.tenureMonths),
    i = l.rate / 12;
  const rows: AmortRow[] = [];
  let bal = l.principal;
  for (let n = 1; n <= l.tenureMonths && bal > 0.5; n++) {
    const interest = bal * i;
    const pay = Math.min(bal + interest, emi + extraMonthly);
    bal = Math.max(0, bal + interest - pay);
    rows.push({
      n,
      date: addMonths(l.start, n),
      emi: pay,
      interest,
      principal: pay - interest,
      balance: bal,
    });
  }
  return rows;
}
