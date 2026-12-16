import { Transaction } from '@/types';

/**
 * Bangladesh individual income-tax ESTIMATE (National Board of Revenue rules), worked out from the transactions in your Sheet.
 * Rates change every budget, so they live in the table below (checked against the Finance Act 2026 reports in December 2026)
 * and every number can be overridden in the app. This is a planning aid, not a tax return: always check with NBR or a tax
 * professional before filing. PURE and tested.
 */
export type TaxpayerCategory = 'general' | 'womanSenior' | 'disabled' | 'freedomFighter';
export type TaxHead = 'salary' | 'interest' | 'rent' | 'business' | 'other' | 'exempt' | 'ignore';

export interface TaxRules {
  /** Assessment year, e.g. "2026-27". The income year is the July-June year before it. */
  ay: string;
  thresholds: Record<TaxpayerCategory, number>;
  /** Rates above the threshold: [width of the band in Taka (null = the rest), rate]. */
  slabs: [number | null, number][];
  minTax: number;
  minTaxNewTaxpayer: number;
  /** Rebate = the lowest of: investment x this, taxable income x incomePct, cap. */
  rebateInvestmentPct: number;
  rebateIncomePct: number;
  rebateCap: number;
  /** Salary: this share (or the cap) of salary is exempt, whichever is lower. */
  salaryExemptFraction: number;
  salaryExemptCap: number;
  note: string;
}

const SLABS_2026: [number | null, number][] = [
  [300_000, 0.1],
  [400_000, 0.15],
  [500_000, 0.2],
  [2_000_000, 0.25],
  [null, 0.3],
];
export const TAX_RULES: Record<string, TaxRules> = {
  '2027-28': {
    ay: '2027-28',
    thresholds: { general: 400_000, womanSenior: 450_000, disabled: 525_000, freedomFighter: 550_000 },
    slabs: SLABS_2026,
    minTax: 5_000,
    minTaxNewTaxpayer: 1_000,
    rebateInvestmentPct: 0.1,
    rebateIncomePct: 0.03,
    rebateCap: 750_000,
    salaryExemptFraction: 1 / 3,
    salaryExemptCap: 500_000,
    note: 'Finance Act 2026 rules (as reported in 2026). Check the NBR site for any later change.',
  },
  '2026-27': {
    ay: '2026-27',
    thresholds: { general: 400_000, womanSenior: 450_000, disabled: 525_000, freedomFighter: 550_000 },
    slabs: SLABS_2026,
    minTax: 5_000,
    minTaxNewTaxpayer: 1_000,
    rebateInvestmentPct: 0.1,
    rebateIncomePct: 0.03,
    rebateCap: 750_000,
    salaryExemptFraction: 1 / 3,
    salaryExemptCap: 500_000,
    note: 'Finance Act 2026 rules (as reported in 2026). Some websites still show the older Tk 3,75,000 limit: check the NBR site.',
  },
  '2025-26': {
    ay: '2025-26',
    thresholds: { general: 375_000, womanSenior: 425_000, disabled: 500_000, freedomFighter: 525_000 },
    slabs: SLABS_2026,
    minTax: 5_000,
    minTaxNewTaxpayer: 1_000,
    rebateInvestmentPct: 0.15,
    rebateIncomePct: 0.03,
    rebateCap: 1_000_000,
    salaryExemptFraction: 1 / 3,
    salaryExemptCap: 500_000,
    note: 'Rules of the previous year (older rebate of 15% of investment).',
  },
};
export const TAX_YEARS = Object.keys(TAX_RULES).sort().reverse();

/** Income year starting in July `fyStart` is assessed in the assessment year "fyStart+1 - fyStart+2". */
export const assessmentYear = (fyStart: number): string =>
  `${fyStart + 1}-${String((fyStart + 2) % 100).padStart(2, '0')}`;
/** The July-June income year that contains `date`. */
export function incomeYearOf(date: string): { start: number; from: string; to: string } {
  const y = Number(date.slice(0, 4));
  const start = Number(date.slice(5, 7)) >= 7 ? y : y - 1;
  return { start, from: `${start}-07-01`, to: `${start + 1}-06-30` };
}

const HEAD_WORDS: [RegExp, TaxHead][] = [
  [/salary|wage|বেতন|job|allowance|overtime|bonus|pay ?check/i, 'salary'],
  [/interest|profit|return|dividend|fdr|dps|sanchay|সুদ|মুনাফা/i, 'interest'],
  [/rent|ভাড়া/i, 'rent'],
  [/freelance|business|client|sales|upwork|fiverr|project|consult|commission|ব্যবসা|ফ্রিল্যান্স/i, 'business'],
  [/remit|gift|loan|refund|reimburs|cashback|transfer|উপহার|প্রবাস/i, 'exempt'],
];
/** Which part of the tax return an income category belongs to, unless the user chose one. */
export const defaultHead = (category: string): TaxHead =>
  HEAD_WORDS.find(([re]) => re.test(category))?.[1] ?? 'other';

export interface IncomeLine {
  category: string;
  amount: number;
  head: TaxHead;
}
/** Income received in the income year, by category, with its tax head. */
export function incomeLines(
  txs: Transaction[],
  from: string,
  to: string,
  overrides: Record<string, TaxHead> = {},
): IncomeLine[] {
  const map = new Map<string, number>();
  for (const t of txs) {
    if (t.type !== 'Income' || t.date < from || t.date > to) continue;
    const c = t.category || 'Uncategorized';
    map.set(c, (map.get(c) ?? 0) + t.amount);
  }
  return [...map.entries()]
    .map(([category, amount]) => ({ category, amount, head: overrides[category] ?? defaultHead(category) }))
    .sort((a, b) => b.amount - a.amount);
}

export interface TaxInput {
  rules: TaxRules;
  category: TaxpayerCategory;
  firstTimeTaxpayer: boolean;
  byHead: Record<'salary' | 'interest' | 'rent' | 'business' | 'other', number>;
  /** Eligible investments for the rebate (DPS, savings certificates, life insurance premium...). */
  eligibleInvestment: number;
  /** Deductions you can claim and are sure about. */
  otherDeductions: number;
  /** Tax already paid: deducted from salary, taken from bank interest, advance tax, car tax... */
  taxPaid: number;
}
export interface SlabLine {
  from: number;
  to: number | null;
  rate: number;
  taxable: number;
  tax: number;
}
export interface TaxResult {
  threshold: number;
  salary: number;
  salaryExempt: number;
  grossIncome: number;
  taxableIncome: number;
  slabLines: SlabLine[];
  taxBeforeRebate: number;
  rebate: number;
  rebateBasis: { byInvestment: number; byIncome: number; cap: number };
  taxAfterRebate: number;
  minTaxApplied: boolean;
  totalTax: number;
  taxPaid: number;
  /** Positive: still to pay. Negative: refund / credit. */
  payable: number;
  /** Tax as a share of taxable income. */
  effectiveRate: number;
}

export function estimateTax(i: TaxInput): TaxResult {
  const r = i.rules;
  const threshold = r.thresholds[i.category];
  const salary = Math.max(0, i.byHead.salary);
  const salaryExempt = Math.min(salary * r.salaryExemptFraction, r.salaryExemptCap);
  const grossIncome = salary + i.byHead.interest + i.byHead.rent + i.byHead.business + i.byHead.other;
  const taxableIncome = Math.max(0, grossIncome - salaryExempt - Math.max(0, i.otherDeductions));

  // Walk the bands: the first `threshold` is free.
  const slabLines: SlabLine[] = [];
  let remaining = Math.max(0, taxableIncome - threshold);
  let from = threshold;
  let tax = 0;
  for (const [width, rate] of r.slabs) {
    if (remaining <= 0) break;
    const part = width === null ? remaining : Math.min(width, remaining);
    slabLines.push({ from, to: width === null ? null : from + width, rate, taxable: part, tax: part * rate });
    tax += part * rate;
    remaining -= part;
    from += width ?? 0;
  }
  const taxBeforeRebate = tax;

  const basis = {
    byInvestment: Math.max(0, i.eligibleInvestment) * r.rebateInvestmentPct,
    byIncome: taxableIncome * r.rebateIncomePct,
    cap: r.rebateCap,
  };
  const rebate = Math.min(basis.byInvestment, basis.byIncome, basis.cap, taxBeforeRebate);
  const taxAfterRebate = Math.max(0, taxBeforeRebate - rebate);
  const minTax = i.firstTimeTaxpayer ? r.minTaxNewTaxpayer : r.minTax;
  const minTaxApplied = taxableIncome > threshold && taxAfterRebate < minTax;
  const totalTax = taxableIncome > threshold ? Math.max(taxAfterRebate, minTax) : 0;
  return {
    threshold,
    salary,
    salaryExempt,
    grossIncome,
    taxableIncome,
    slabLines,
    taxBeforeRebate,
    rebate,
    rebateBasis: basis,
    taxAfterRebate,
    minTaxApplied,
    totalTax,
    taxPaid: i.taxPaid,
    payable: totalTax - i.taxPaid,
    effectiveRate: taxableIncome > 0 ? totalTax / taxableIncome : 0,
  };
}

/** Sums income lines into the heads used by the estimate. Exempt income and ignored categories are left out. */
export function sumByHead(lines: IncomeLine[]): TaxInput['byHead'] {
  const out = { salary: 0, interest: 0, rent: 0, business: 0, other: 0 };
  for (const l of lines) if (l.head !== 'exempt' && l.head !== 'ignore') out[l.head] += l.amount;
  return out;
}

/** Money put into DPS / savings certificates / insurance during the income year, from transactions noted as such. */
export function eligibleInvestmentGuess(txs: Transaction[], from: string, to: string): number {
  let sum = 0;
  for (const t of txs) {
    if (t.type !== 'Investment' || t.date < from || t.date > to) continue;
    if (
      /dps|sanchay|savings certificate|insurance|premium|mutual|provident|pf\b|ডিপিএস|সঞ্চয়/i.test(
        `${t.note} ${t.category}`,
      )
    )
      sum += t.amount;
  }
  return Math.max(0, sum);
}
