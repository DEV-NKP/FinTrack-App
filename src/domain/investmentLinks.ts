import { addMonths } from '@/lib/dates';
import { Investment, InvestmentLink, NewTransaction, Transaction } from '@/types';
import { InvestmentView, viewInvestment } from './investments';
import { autoId, hash } from './sources';

/**
 * Bank automation for FDR / DPS / other investments.
 *
 * Everything here is PURE (no network, no storage): given today's data it returns the list of steps the app should
 * perform. Every transaction it creates has a fixed id, so running the plan twice never records anything twice.
 */

/** Stable identity of an investment. Rows can be reused by the Sheet, so the key is name + start date instead. */
export const linkKey = (i: Pick<Investment, 'name' | 'start'>): string =>
  `${i.name.trim().toLowerCase()}|${i.start}`;

/** Id that ties automatic entries to this investment. Links made by older versions have none: it is derived from the key. */
export const sourceOf = (link: InvestmentLink | undefined, key: string): string =>
  link?.sourceId ?? hash(key);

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
  const steps: Step[] = [];
  // Ids already recorded in the Sheet. The planner never creates an id twice.
  const seen = new Set(input.txs.map((t) => t.id));

  for (const inv of input.investments) {
    if (inv.status !== 'Active') continue;
    const key = linkKey(inv);
    const link = links[key];
    if (!link?.bank || !input.accounts.includes(link.bank)) continue;

    const bank = link.bank;
    const sid = sourceOf(link, key);
    // The same link, with its source id saved so renewals (which change the key) keep the same source.
    const owned: InvestmentLink = { ...link, sourceId: sid };
    const lumpSum = inv.method !== 'DPS';
    const label = `${inv.type} ${inv.name}`;
    // Entries the user deleted are remembered, so they do not come back.
    const blocked = new Set(link.suppressed ?? []);
    const addTx = (tx: NewTransaction, message?: string) => {
      if (seen.has(tx.id) || blocked.has(tx.id)) return;
      seen.add(tx.id);
      steps.push({ kind: 'tx', tx, message });
    };
    const entry = (
      id: string,
      date: string,
      type: NewTransaction['type'],
      category: string,
      amount: number,
      note: string,
    ) =>
      ({
        id,
        date,
        type,
        account: bank,
        toAccount: '',
        category,
        amount,
        payment: '',
        note,
      }) satisfies NewTransaction;

    // 1) Money going IN to the investment.
    if (link.recordPayments && lumpSum) {
      // FDR etc.: one payment on the start date (never repeated after a renewal).
      if (inv.start <= today && inv.start >= link.autoFrom && link.openingDone !== inv.start) {
        addTx(
          entry(
            autoId('open', sid, inv.start),
            inv.start,
            'Investment',
            '',
            inv.amount,
            `${label} opened (auto)`,
          ),
        );
        steps.push({ kind: 'link', key, link: { ...owned, openingDone: inv.start } });
      }
    } else if (link.recordPayments) {
      // DPS: one instalment per month, from the first automatic day up to today.
      for (let k = 0; k < inv.tenureMonths; k++) {
        const date = addMonths(inv.start, k);
        if (date > today) break;
        if (date < link.autoFrom) continue;
        const note = `DPS instalment ${k + 1}/${inv.tenureMonths}: ${inv.name} (auto)`;
        addTx(entry(autoId('dps', sid, date), date, 'Investment', '', inv.amount, note));
      }
    }

    // 2) Money coming OUT at maturity.
    // Maturities before the day the link was made already happened in real life: nothing is recorded for them, an
    // auto-renewing investment is just moved forward to its current cycle. Only maturities from the link day on pay out.
    let cur: Omit<Investment, 'row'> = inv;
    let curKey = key;
    let curLink = owned;
    let movedForward = false;
    for (let n = 0; n < MAX_RENEWALS; n++) {
      const view = viewInvestment({ ...cur, row: inv.row }, today, 0);
      if (view.maturity > today) break;
      const renews = inv.method !== 'DPS' && curLink.renew !== 'None';

      if (view.maturity < link.autoFrom) {
        if (!renews) break; // matured before it was linked and does not renew: leave it for the user to close
        cur = { ...cur, start: view.maturity };
        movedForward = true;
        continue;
      }
      if (movedForward) {
        // Save the silent move-forward before recording the first real payout.
        curLink = { ...curLink, openingDone: cur.start };
        steps.push({ kind: 'renew', oldKey: curKey, investment: cur, row: inv.row, link: curLink });
        curKey = linkKey(cur);
        movedForward = false;
      }

      const pay = expectedPayout(view, curLink);
      const id = (part: string) => autoId('mat', sid, view.maturity, part);
      const message = pay.renews
        ? `${label} matured. About ${fmt(pay.interestNet)} interest went to ${bank} and it was renewed.`
        : `${label} matured. About ${fmt(pay.toBank)} was added to ${bank} (an estimate - check your bank, tax may differ).`;
      if (pay.principalBack > 0)
        addTx(
          entry(
            id('principal'),
            view.maturity,
            'Investment',
            '',
            -pay.principalBack,
            `${label} matured: principal back (auto)`,
          ),
          message,
        );
      if (pay.interestNet > 0)
        addTx(
          entry(
            id('interest'),
            view.maturity,
            'Income',
            input.interestCategory,
            pay.interestNet,
            `${label} interest after tax (auto estimate - edit if your bank paid a different amount)`,
          ),
          message,
        );
      if (pay.reinvested > 0)
        addTx(
          entry(
            id('reinvest'),
            view.maturity,
            'Investment',
            '',
            pay.reinvested,
            `${label} renewed with interest (auto)`,
          ),
        );

      if (!pay.renews) {
        steps.push({ kind: 'close', row: inv.row, key: curKey });
        break;
      }
      const next: Omit<Investment, 'row'> = {
        ...cur,
        start: view.maturity,
        amount: cents(cur.amount + pay.reinvested),
      };
      curLink = { ...curLink, openingDone: next.start };
      steps.push({ kind: 'renew', oldKey: curKey, investment: next, row: inv.row, link: curLink });
      cur = next;
      curKey = linkKey(next);
    }
    if (movedForward) {
      curLink = { ...curLink, openingDone: cur.start };
      steps.push({ kind: 'renew', oldKey: curKey, investment: cur, row: inv.row, link: curLink });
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
