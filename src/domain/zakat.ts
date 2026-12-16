import { Transaction } from '@/types';

/**
 * Zakat estimate. Zakat is 2.5% of your zakatable wealth, but only when that wealth is at least the nisab (the value of
 * 52.5 tola of silver or 7.5 tola of gold) and you have held it for one lunar year. The app adds up what it knows (cash, bank,
 * investments, loans) and you add gold, silver and anything else. A planning aid: ask a scholar about your own situation.
 */
export const TOLA_GRAMS = 11.664;
export const NISAB_SILVER_GRAMS = 52.5 * TOLA_GRAMS; // 612.36 g
export const NISAB_GOLD_GRAMS = 7.5 * TOLA_GRAMS; // 87.48 g
export const ZAKAT_RATE = 0.025;
/** A lunar year is about 354 days. */
export const LUNAR_YEAR_DAYS = 354;

export type NisabBasis = 'silver' | 'gold';
export interface ZakatInput {
  basis: NisabBasis;
  goldPricePerGram: number;
  silverPricePerGram: number;
  goldGrams: number;
  silverGrams: number;
  cashAndBank: number;
  /** Savings, FDR, DPS and other deposits. */
  investments: number;
  /** Money other people owe you and you expect to get back. */
  receivables: number;
  /** Trade goods / stock for business. */
  businessStock: number;
  otherAssets: number;
  /** Debts you must pay soon (taken off before zakat). */
  debts: number;
  /** Zakat already given in this zakat year. */
  paid: number;
}
export interface ZakatResult {
  nisab: number;
  nisabBasis: NisabBasis;
  goldValue: number;
  silverValue: number;
  grossWealth: number;
  netWealth: number;
  /** Wealth is at least the nisab. */
  liable: boolean;
  due: number;
  paid: number;
  remaining: number;
  /** Needs a price to be worked out. */
  missingPrice: boolean;
}

export function estimateZakat(i: ZakatInput): ZakatResult {
  const goldValue = i.goldGrams * i.goldPricePerGram;
  const silverValue = i.silverGrams * i.silverPricePerGram;
  const nisab =
    i.basis === 'silver' ? NISAB_SILVER_GRAMS * i.silverPricePerGram : NISAB_GOLD_GRAMS * i.goldPricePerGram;
  const grossWealth =
    i.cashAndBank + i.investments + i.receivables + i.businessStock + i.otherAssets + goldValue + silverValue;
  const netWealth = Math.max(0, grossWealth - i.debts);
  const missingPrice = nisab <= 0;
  const liable = !missingPrice && netWealth >= nisab;
  const due = liable ? Math.round(netWealth * ZAKAT_RATE * 100) / 100 : 0;
  return {
    nisab,
    nisabBasis: i.basis,
    goldValue,
    silverValue,
    grossWealth,
    netWealth,
    liable,
    due,
    paid: i.paid,
    remaining: Math.max(0, due - i.paid),
    missingPrice,
  };
}

const addDays = (iso: string, n: number): string =>
  new Date(Date.parse(iso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
/** The zakat year that ends on `zakatDate`: one lunar year before it. */
export const zakatYearStart = (zakatDate: string): string => addDays(zakatDate, -LUNAR_YEAR_DAYS + 1);
/** The next zakat date after this one (a lunar year later). */
export const nextZakatDate = (zakatDate: string): string => addDays(zakatDate, LUNAR_YEAR_DAYS);

/** Zakat given between two dates, from transactions whose category or note says zakat. */
export function zakatPaid(txs: Transaction[], from: string, to: string): number {
  let sum = 0;
  for (const t of txs) {
    if (t.type !== 'Expense' || t.date < from || t.date > to) continue;
    if (/zakat|zakah|যাকাত/i.test(`${t.category} ${t.note}`)) sum += t.amount;
  }
  return sum;
}
