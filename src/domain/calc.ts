import { emiOf } from './loans';
export { emiOf };

/** Fixed deposit maturity. compoundsPerYear = 0 means simple interest. */
export const fdMaturity = (
  principal: number,
  annualRate: number,
  years: number,
  compoundsPerYear = 0,
): number =>
  compoundsPerYear === 0
    ? principal * (1 + annualRate * years)
    : principal * (1 + annualRate / compoundsPerYear) ** (compoundsPerYear * years);

/** Same DPS approximation as the Sheet: installments earning simple interest. */
export const dpsMaturity = (installment: number, months: number, annualRate: number): number =>
  installment * months + ((installment * annualRate) / 12) * ((months * (months + 1)) / 2);

/** Monthly saving needed to reach `target` in `months` (monthly compounding at annualRate, deposits at month end). */
export function monthlyToReach(target: number, months: number, annualRate = 0): number {
  if (months <= 0) return target;
  const i = annualRate / 12;
  return i === 0 ? target / months : (target * i) / ((1 + i) ** months - 1);
}
/** Months needed to reach `target` saving `monthly` (0 if never). */
export function monthsToReach(target: number, monthly: number, annualRate = 0, cap = 1200): number {
  if (monthly <= 0) return 0;
  let bal = 0;
  const i = annualRate / 12;
  for (let m = 1; m <= cap; m++) {
    bal = bal * (1 + i) + monthly;
    if (bal >= target) return m;
  }
  return 0;
}
export function growth(startBalance: number, monthly: number, annualRate: number, years: number): number[] {
  const out: number[] = [startBalance];
  let bal = startBalance;
  const i = annualRate / 12;
  for (let m = 1; m <= years * 12; m++) {
    bal = bal * (1 + i) + monthly;
    if (m % 12 === 0) out.push(bal);
  }
  return out;
}
