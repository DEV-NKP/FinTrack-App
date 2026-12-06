import { addMonths, daysBetween, monthsBetween } from '@/lib/dates';
import { Investment } from '@/types';

/** Port of Investments sheet formulas J:S. Keep in sync with the template (parity-tested). */
export interface InvestmentView extends Investment {
  maturity: string;
  investedToDate: number;
  principalAtMaturity: number;
  expectedGross: number;
  expectedInterest: number;
  netMaturity: number;
  accrued: number;
  currentValue: number;
  daysToMaturity: number | null;
  alert: 'Closed' | 'Matured' | 'Maturing soon' | 'Active';
}
export function viewInvestment(i: Investment, today: string, alertDays: number): InvestmentView {
  const maturity = addMonths(i.start, i.tenureMonths);
  const dps = i.method === 'DPS';
  const paid = i.start > today ? 0 : Math.min(i.tenureMonths, monthsBetween(i.start, today) + 1);
  const investedToDate = i.start > today ? 0 : dps ? i.amount * paid : i.amount;
  const principalAtMaturity = dps ? i.amount * i.tenureMonths : i.amount;
  const n = i.tenureMonths;
  const expectedGross =
    i.method === 'Simple'
      ? i.amount * (1 + (i.rate * n) / 12)
      : i.method === 'Compound'
        ? i.amount * (1 + i.rate) ** (n / 12)
        : i.amount * n + ((i.amount * i.rate) / 12) * ((n * (n + 1)) / 2);
  const expectedInterest = expectedGross - principalAtMaturity;
  const netMaturity = principalAtMaturity + expectedInterest * (1 - i.taxRate);
  const elapsedDays = Math.max(0, daysBetween(i.start, today < maturity ? today : maturity));
  const accrued =
    i.start > today
      ? 0
      : i.method === 'Simple'
        ? (i.amount * i.rate * elapsedDays) / 365
        : i.method === 'Compound'
          ? i.amount * ((1 + i.rate) ** (elapsedDays / 365) - 1)
          : (((i.amount * i.rate) / 12) * paid * (paid + 1)) / 2;
  const closed = i.status === 'Closed';
  const days = closed ? null : daysBetween(today, maturity);
  return {
    ...i,
    maturity,
    investedToDate,
    principalAtMaturity,
    expectedGross,
    expectedInterest,
    netMaturity,
    accrued,
    currentValue: closed ? 0 : investedToDate + accrued,
    daysToMaturity: days,
    alert: closed ? 'Closed' : days! < 0 ? 'Matured' : days! <= alertDays ? 'Maturing soon' : 'Active',
  };
}
