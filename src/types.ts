export type TxType = 'Income' | 'Expense' | 'Transfer' | 'Investment';
export type Frequency = 'Weekly' | 'Monthly' | 'Quarterly' | 'Half-yearly' | 'Yearly';
export type InterestMethod = 'Simple' | 'Compound' | 'DPS';

/** Every entity carries `row`: its 1-based row number in the Google Sheet (its identity for edits). */
export interface Transaction {
  row: number;
  id: string; // Entry ID (column L); assigned by the app, stable across edits
  date: string; // ISO yyyy-mm-dd
  type: TxType;
  account: string;
  toAccount: string; // transfers only
  category: string; // '' = auto-categorise from keywords
  amount: number;
  payment: string;
  note: string;
  finalCategory?: string; // read-only (sheet formula, column I)
  check?: string; // read-only (sheet formula, column K)
}
export type NewTransaction = Omit<Transaction, 'row' | 'finalCategory' | 'check'>;

export interface CategoryDef {
  row: number;
  name: string;
  type: 'Expense' | 'Income';
  budget: number;
}
export interface AccountDef {
  row: number;
  name: string;
  type: 'Cash' | 'Bank' | 'Mobile Wallet';
  opening: number;
}
export interface PaymentMethod {
  row: number;
  name: string;
}
export interface KeywordRule {
  row: number;
  keyword: string;
  category: string;
}
export interface Investment {
  row: number;
  type: 'DPS' | 'FDR' | 'Sanchayapatra' | 'Other';
  name: string;
  amount: number;
  tenureMonths: number;
  rate: number;
  start: string;
  method: InterestMethod;
  status: 'Active' | 'Closed';
  taxRate: number;
}
export interface Goal {
  row: number;
  name: string;
  target: number;
  saved: number;
  targetDate: string;
  monthlyPlan: number;
}
export interface Loan {
  row: number;
  name: string;
  lender: string;
  principal: number;
  rate: number;
  tenureMonths: number;
  start: string;
}
export interface RecurringItem {
  row: number;
  name: string;
  type: 'Income' | 'Expense' | 'Investment';
  amount: number;
  frequency: Frequency;
  cycleDate: string;
  account: string;
  category: string;
}
export interface SheetConfig {
  warnThreshold: number;
  efMonths: number;
  saveRate: number;
  investAlertDays: number;
  dueAlertDays: number;
  reconcileTolerance: number;
}

/** What happens when an investment matures. Only lump-sum investments (FDR etc.) can renew; a DPS always closes. */
export type RenewMode = 'None' | 'Principal' | 'Principal + interest';

/**
 * Connects one investment to a bank account so the app keeps the bank balance right on its own.
 * Stored in the hidden `_App` sheet (and on the phone), because the Investments tab has no spare column.
 */
export interface InvestmentLink {
  /** Account name the money moves in and out of. Empty = not linked. */
  bank: string;
  renew: RenewMode;
  /** DPS: take each monthly instalment from the bank. Other types: take the amount out on the start date. */
  recordPayments: boolean;
  /** On maturity, put the principal back into the bank too (turn off if the money never left your bank in the app). */
  returnPrincipal: boolean;
  /** Payments dated before this day are never created (they were already recorded by hand). */
  autoFrom: string;
  /** Start date of the lump-sum payment the app already recorded, so a renewal does not record it again. */
  openingDone?: string;
  /** DPS: wait for "Paid" before each monthly instalment is recorded (shows as due) instead of recording it by itself. */
  confirmInstalments?: boolean;
  /** DPS: also record the instalments from the start date (earlier months were not recorded yet). */
  fromStart?: boolean;
  /** At maturity ask me how much the bank really paid (tax and fees differ) instead of adding an estimate by itself. */
  confirmPayout?: boolean;
  /** Ties every automatic transaction back to this investment. Older links have none; their id is derived from the key. */
  sourceId?: string;
  /** Transaction ids the user deleted. They are never created again. */
  suppressed?: string[];
}

/**
 * Payment plan for a savings goal or a recurring bill / subscription / salary.
 * Stored in the hidden `_App` sheet (the Goals and Recurring tabs have no spare column).
 */
export interface SchedulePlan {
  /** Ties every automatic transaction back to this goal / bill. */
  sourceId: string;
  /** true: each payment waits for the Paid button and shows as due. false: it is recorded by itself on its date. */
  confirm: boolean;
  /** Phone notification when a payment becomes due (only used when `confirm` is on). */
  notify: boolean;
  /** Goals: account the money leaves. (Bills use the account of the recurring item.) */
  account: string;
  /** Goals: savings account the money moves into. Empty = just set aside (recorded as an investment entry). */
  toAccount: string;
  /** Goals: money saved per payment. */
  amount: number;
  /** Ask for the real amount (and date) when confirming, because it differs each time: salary, interest, utility bills. */
  askAmount?: boolean;
  /** Goals: how the amount was chosen. */
  mode: 'monthly' | 'byDate';
  /** First payment date. Never earlier than the day the plan was created: nothing is back-filled. */
  startFrom: string;
  /** Transaction ids the user deleted or skipped. They are never created again. */
  suppressed: string[];
  /** The user has seen the "goal reached" message. */
  celebrated?: boolean;
}
