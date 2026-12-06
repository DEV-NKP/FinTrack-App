import { addMonths } from '@/lib/dates';
import { Investment, InvestmentLink, NewTransaction, Transaction } from '@/types';
import { InvestmentView, viewInvestment } from './investments';

/**
 * Bank automation for FDR / DPS / other investments.
 *
 * Everything here is PURE (no network, no storage): given today's data it returns the list of steps the app should
 * perform. Every transaction it creates has a fixed id, so running the plan twice never records anything twice.
 */

/** Stable identity of an investment. Rows can be reused by the Sheet, so the key is name + start date instead. */
export const linkKey = (i: Pick<Investment, 'name' | 'start'>): string =>
  `${i.name.trim().toLowerCase()}|${i.start}`;

const hash = (s: string): string => {
  let h = 5381;
  for (const ch of s) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
};
const autoId = (kind: string, key: string, date: string, part = ''): string =>
  `auto:${kind}:${hash(key)}:${date}${part ? ':' + part : ''}`;
/** Ids created by a maturity payout all start with this. */
export const PAYOUT_ID_PREFIX = 'auto:mat:';

export const defaultLink = (): InvestmentLink => ({
  bank: '',
  renew: 'None',
  recordPayments: true,
  returnPrincipal: true,
  autoFrom: '',
});

/** The day automatic payments begin: never in the past, so old months already typed by hand are not repeated. */
export const firstAutoDate = (start: string, today: string): string => (start > today ? start : today);

/** Money that reaches the bank when this investment matures (what the Home card shows). */
export interface Payout {
  principalBack: number;
  interestNet: number;
  /** Interest added to the new principal instead of staying in the bank. */
  reinvested: number;
  /** Total landing in the bank account. */
  toBank: number;
  renews: boolean;
}
const cents = (n: number): number => Math.round(n * 100) / 100;

export function expectedPayout(v: InvestmentView, link?: InvestmentLink): Payout {
  const renews = !!link && v.method !== 'DPS' && link.renew !== 'None';
  const interestNet = cents(Math.max(0, v.expectedInterest * (1 - v.taxRate)));
  const principalBack = renews
    ? 0
    : link
      ? link.returnPrincipal
        ? v.principalAtMaturity
        : 0
      : v.principalAtMaturity;
  const reinvested = renews && link!.renew === 'Principal + interest' ? interestNet : 0;
  return { principalBack, interestNet, reinvested, toBank: principalBack + interestNet - reinvested, renews };
}

export type Step =
  | { kind: 'tx'; tx: NewTransaction; message?: string }
  | { kind: 'renew'; oldKey: string; investment: Omit<Investment, 'row'>; row: number; link: InvestmentLink }
  | { kind: 'close'; row: number; key: string }
  | { kind: 'link'; key: string; link: InvestmentLink };

export interface PlanInput {
  investments: Investment[];
  links: Record<string, InvestmentLink>;
  txs: Pick<Transaction, 'id'>[];
  today: string;
  /** Names of accounts that exist, so a deleted account never receives money. */
  accounts: string[];
  /** Income category used for interest (empty if the Sheet has none). */
  interestCategory: string;
  /** Formats money for notification text. */
  fmt: (n: number) => string;
}

const MAX_RENEWALS = 12;

export function planInvestmentAutomation(input: PlanInput): Step[] {
  const { today, links, fmt } = input;
  const seen = new Set(input.txs.map((t) => t.id));
  const steps: Step[] = [];
  const addTx = (tx: NewTransaction, message?: string) => {
    if (seen.has(tx.id)) return;
    seen.add(tx.id);
    steps.push({ kind: 'tx', tx, message });
  };

  for (const inv of input.investments) {
    if (inv.status !== 'Active') continue;
    const key = linkKey(inv);
    const link = links[key];
    if (!link?.bank || !input.accounts.includes(link.bank)) continue;
    const bank = link.bank;
    const lumpSum = inv.method !== 'DPS';

    // 1) Money going IN to the investment.
    if (link.recordPayments && lumpSum) {
      // FDR etc.: one payment on the start date (never repeated after a renewal).
      if (inv.start <= today && inv.start >= link.autoFrom && link.openingDone !== inv.start) {
        addTx({
          id: autoId('open', key, inv.start),
          date: inv.start,
          type: 'Investment',
          account: bank,
          toAccount: '',
          category: '',
          amount: inv.amount,
          payment: '',
          note: `${inv.type} opened: ${inv.name} (auto)`,
        });
        steps.push({ kind: 'link', key, link: { ...link, openingDone: inv.start } });
      }
    } else if (link.recordPayments) {
      // DPS: one instalment per month, from the first automatic day up to today.
      for (let k = 0; k < inv.tenureMonths; k++) {
        const date = addMonths(inv.start, k);
        if (date > today) break;
        if (date < link.autoFrom) continue;
        addTx({
          id: autoId('dps', key, date),
          date,
          type: 'Investment',
          account: bank,
          toAccount: '',
          category: '',
          amount: inv.amount,
          payment: '',
          note: `DPS instalment ${k + 1}/${inv.tenureMonths}: ${inv.name} (auto)`,
        });
      }
    }

    // 2) Money coming OUT at maturity (possibly several times if the app was not opened for a long while).
    let cur: Omit<Investment, 'row'> = inv;
    let curKey = key;
    let curLink = link;
    for (let n = 0; n < MAX_RENEWALS; n++) {
      const view = viewInvestment({ ...cur, row: inv.row }, today, 0);
      if (view.maturity > today) break;
      const pay = expectedPayout(view, curLink);
      const id = (part: string) => autoId('mat', curKey, view.maturity, part);
      const label = `${inv.type} ${inv.name}`;
      const message = pay.renews
        ? `${label} matured. About ${fmt(pay.interestNet)} interest went to ${bank} and it was renewed.`
        : `${label} matured. About ${fmt(pay.toBank)} was added to ${bank} (an estimate - check your bank, tax may differ).`;
      if (pay.principalBack > 0)
        addTx(
          {
            id: id('principal'),
            date: view.maturity,
            type: 'Investment',
            account: bank,
            toAccount: '',
            category: '',
            amount: -pay.principalBack,
            payment: '',
            note: `${label} matured: principal back (auto)`,
          },
          message,
        );
      if (pay.interestNet > 0)
        addTx(
          {
            id: id('interest'),
            date: view.maturity,
            type: 'Income',
            account: bank,
            toAccount: '',
            category: input.interestCategory,
            amount: pay.interestNet,
            payment: '',
            note: `${label} interest after tax (auto estimate - edit if your bank paid a different amount)`,
          },
          message,
        );
      if (pay.reinvested > 0)
        addTx({
          id: id('reinvest'),
          date: view.maturity,
          type: 'Investment',
          account: bank,
          toAccount: '',
          category: '',
          amount: pay.reinvested,
          payment: '',
          note: `${label} renewed with interest (auto)`,
        });

      if (!pay.renews) {
        steps.push({ kind: 'close', row: inv.row, key: curKey });
        break;
      }
      const next: Omit<Investment, 'row'> = {
        ...cur,
        start: view.maturity,
        amount: cents(cur.amount + pay.reinvested),
      };
      const nextKey = linkKey(next);
      curLink = { ...curLink, openingDone: next.start };
      steps.push({ kind: 'renew', oldKey: curKey, investment: next, row: inv.row, link: curLink });
      cur = next;
      curKey = nextKey;
    }
  }
  return steps;
}

/** Payouts due soon, for the Home card and notifications. */
export interface UpcomingPayout {
  name: string;
  type: string;
  date: string;
  bank: string;
  renews: boolean;
  toBank: number;
  linked: boolean;
}
export function upcomingPayouts(
  views: InvestmentView[],
  links: Record<string, InvestmentLink>,
  untilIso: string,
): UpcomingPayout[] {
  return views
    .filter((v) => v.status === 'Active' && v.maturity <= untilIso)
    .map((v) => {
      const link = links[linkKey(v)];
      const linked = !!link?.bank;
      const pay = expectedPayout(v, linked ? link : undefined);
      return {
        name: v.name,
        type: v.type,
        date: v.maturity,
        bank: link?.bank ?? '',
        renews: pay.renews,
        toBank: pay.toBank,
        linked,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
