import { addMonths } from '@/lib/dates';
import { Investment, InvestmentLink, NewTransaction, RenewMode, Transaction } from '@/types';
import { InvestmentView, viewInvestment } from './investments';
import { autoId, hash } from './sources';
import type { DueItem } from './schedules';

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
  confirmPayout: true,
  confirmInstalments: true,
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
  /** Expense category for a payout that came in lower than the money put in (empty if none). */
  feeCategory?: string;
  /** Formats money for notification text. */
  fmt: (n: number) => string;
  /** Output: matured investments that wait for the user to type the amount the bank paid. */
  payoutDues?: PayoutDue[];
  /** Output: DPS instalments that wait for "Paid" (the link asks for confirmation). */
  instalmentDues?: DueItem[];
}

/** A matured investment that waits for "Received" (the user confirms the real amount). */
export interface PayoutDue {
  row: number;
  /** Key of the investment as it is now, and its stored link (with source id). */
  key: string;
  link: InvestmentLink;
  sourceId: string;
  investment: Omit<Investment, 'row'>;
  label: string;
  bank: string;
  maturity: string;
  /** Principal that goes back to the bank (0 when it renews, or principal return is off). */
  principalBack: number;
  /** Interest after tax, as estimated. */
  interestNet: number;
  renews: boolean;
  renew: RenewMode;
  /** What the bank is expected to pay in total. */
  expectedCash: number;
}

export interface SettleInput {
  investment: Omit<Investment, 'row'>;
  link: InvestmentLink;
  sourceId: string;
  bank: string;
  label: string;
  maturity: string;
  /** Date written on the transactions. */
  date: string;
  principalBack: number;
  /** Interest actually received (negative = the bank paid less than the principal). */
  interest: number;
  renews: boolean;
  interestCategory: string;
  feeCategory: string;
  auto: boolean;
}
export interface Settlement {
  txs: NewTransaction[];
  /** The investment after renewing, or null when it closes. */
  next: { investment: Omit<Investment, 'row'>; link: InvestmentLink } | null;
}

/** The bank entries and the follow-up (renew or close) for one maturity. Used for estimates and for amounts the user typed. */
export function settlement(i: SettleInput): Settlement {
  const id = (part: string) => autoId('mat', i.sourceId, i.maturity, part);
  const tag = i.auto ? ' (auto)' : '';
  const entry = (
    part: string,
    type: NewTransaction['type'],
    category: string,
    amount: number,
    note: string,
  ): NewTransaction => ({
    id: id(part),
    date: i.date,
    type,
    account: i.bank,
    toAccount: '',
    category,
    amount,
    payment: '',
    note,
  });
  const txs: NewTransaction[] = [];
  if (i.principalBack > 0)
    txs.push(
      entry('principal', 'Investment', '', -i.principalBack, `${i.label} matured: principal back${tag}`),
    );
  if (i.interest > 0)
    txs.push(
      entry(
        'interest',
        'Income',
        i.interestCategory,
        cents(i.interest),
        i.auto
          ? `${i.label} interest after tax (auto estimate - edit if your bank paid a different amount)`
          : `${i.label} interest received`,
      ),
    );
  if (i.interest < 0)
    txs.push(
      entry(
        'interest',
        'Expense',
        i.feeCategory,
        cents(-i.interest),
        `${i.label} paid less than the money put in`,
      ),
    );
  const reinvest = i.renews && i.link.renew === 'Principal + interest' ? Math.max(0, i.interest) : 0;
  if (reinvest > 0)
    txs.push(entry('reinvest', 'Investment', '', cents(reinvest), `${i.label} renewed with interest${tag}`));
  if (!i.renews) return { txs, next: null };
  const investment = { ...i.investment, start: i.maturity, amount: cents(i.investment.amount + reinvest) };
  return { txs, next: { investment, link: { ...i.link, openingDone: investment.start } } };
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
        const id = autoId('dps', sid, date);
        if (link.confirmInstalments) {
          // Ask first: it shows as due until the user confirms (or skips) it. Nothing is recorded by itself.
          if (seen.has(id) || blocked.has(id)) continue;
          const note = `DPS instalment ${k + 1}/${inv.tenureMonths}: ${inv.name}`;
          input.instalmentDues?.push({
            id,
            kind: 'dps',
            sourceId: sid,
            planKey: `dps:${key}`,
            name: `${inv.name} instalment`,
            date,
            amount: inv.amount,
            verb: 'Pay',
            askAmount: false,
            tx: entry(id, date, 'Investment', '', inv.amount, note),
          });
          continue;
        }
        const note = `DPS instalment ${k + 1}/${inv.tenureMonths}: ${inv.name} (auto)`;
        addTx(entry(id, date, 'Investment', '', inv.amount, note));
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
      const settleInput: SettleInput = {
        investment: cur,
        link: curLink,
        sourceId: sid,
        bank,
        label,
        maturity: view.maturity,
        date: view.maturity,
        principalBack: pay.principalBack,
        interest: pay.interestNet,
        renews: pay.renews,
        interestCategory: input.interestCategory,
        feeCategory: input.feeCategory ?? '',
        auto: true,
      };
      const done = autoId('mat', sid, view.maturity, 'interest');
      const alreadyPaid = seen.has(done) || seen.has(autoId('mat', sid, view.maturity, 'principal'));

      // Ask first: the bank often pays a different amount than the estimate (tax, fees), so wait for "Received".
      if (curLink.confirmPayout && !alreadyPaid) {
        input.payoutDues?.push({
          row: inv.row,
          key: curKey,
          link: curLink,
          sourceId: sid,
          investment: cur,
          label,
          bank,
          maturity: view.maturity,
          principalBack: pay.principalBack,
          interestNet: pay.interestNet,
          renews: pay.renews,
          renew: curLink.renew,
          expectedCash: pay.principalBack + pay.interestNet,
        });
        break;
      }

      const message = pay.renews
        ? `${label} matured. About ${fmt(pay.interestNet)} interest went to ${bank} and it was renewed.`
        : `${label} matured. About ${fmt(pay.toBank)} was added to ${bank} (an estimate - check your bank, tax may differ).`;
      for (const tx of settlement(settleInput).txs) addTx(tx, message);
      const { next } = settlement(settleInput);
      if (!next) {
        steps.push({ kind: 'close', row: inv.row, key: curKey });
        break;
      }
      steps.push({
        kind: 'renew',
        oldKey: curKey,
        investment: next.investment,
        row: inv.row,
        link: next.link,
      });
      cur = next.investment;
      curLink = next.link;
      curKey = linkKey(cur);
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
