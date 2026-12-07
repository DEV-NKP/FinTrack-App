import { AppData, TableKey } from '@/state/data';
import { useDerived } from '@/state/derived';
import { fmtDate, money, FormatPrefs, pct } from '@/lib/format';
import { accountIcon, paymentIcon } from '@/domain/categoryMeta';
import { linkKey } from '@/domain/investmentLinks';

export type FieldKind = 'text' | 'number' | 'percent' | 'date' | 'select' | 'integer';
export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  options?: (d: AppData) => string[];
  allowEmpty?: boolean;
  suffix?: string;
  optionalDate?: boolean;
}
type Derived = NonNullable<ReturnType<typeof useDerived>['d']>;
export interface RowView {
  icon?: string;
  color?: string;
  title: string;
  subtitle?: string;
  right?: string;
  rightSub?: string;
  tone?: 'good' | 'warn' | 'bad' | 'info';
  pill?: string;
}
export interface EntityConfig {
  kind: string;
  table: TableKey;
  title: string;
  singular: string;
  empty: string;
  fields: FieldDef[];
  blank: () => Record<string, unknown>;
  rows: (
    d: Derived,
    f: FormatPrefs,
    cs: { icon: (n: string) => string; color: (n: string) => string },
  ) => (RowView & { row: number; item: Record<string, unknown> })[];
}
const accountNames = (d: AppData) => d.accounts.map((a) => a.name);
const expenseCats = (d: AppData) => d.categories.map((c) => c.name);
const m = (n: number, f: FormatPrefs, compact = false) => money(n, f, { compact });

/** How many payments of a goal / bill are waiting for confirmation. */
const dueCount = (d: Derived, kind: 'goal' | 'bill', name: string): number =>
  d.schedule.dues.filter((x) => x.kind === kind && x.name === name).length;

export const ENTITIES: Record<string, EntityConfig> = {
  recurring: {
    kind: 'recurring',
    table: 'recurring',
    title: 'Recurring & periodic',
    singular: 'recurring item',
    empty: 'Add salary, rent, subscriptions, commute passes, and yearly/quarterly bank charges.',
    blank: () => ({
      name: '',
      type: 'Expense',
      amount: 0,
      frequency: 'Monthly',
      cycleDate: '',
      account: '',
      category: '',
    }),
    fields: [
      { key: 'name', label: 'Name', kind: 'text', required: true },
      {
        key: 'type',
        label: 'Type',
        kind: 'select',
        options: () => ['Income', 'Expense', 'Investment'],
        required: true,
      },
      { key: 'amount', label: 'Amount', kind: 'number', required: true },
      {
        key: 'frequency',
        label: 'Frequency',
        kind: 'select',
        options: () => ['Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly'],
        required: true,
      },
      { key: 'cycleDate', label: 'Any date in the cycle (past or future)', kind: 'date', required: true },
      { key: 'account', label: 'Account', kind: 'select', options: accountNames },
      { key: 'category', label: 'Category', kind: 'select', options: expenseCats, allowEmpty: true },
    ],
    rows: (d, f) =>
      d.recurring.map((r) => ({
        icon:
          r.type === 'Income'
            ? 'cash-plus'
            : r.type === 'Investment'
              ? 'sprout-outline'
              : 'calendar-sync-outline',
        color: r.type === 'Income' ? 'income' : r.type === 'Investment' ? 'invest' : 'accent',
        row: r.row,
        item: r as never,
        title: r.name,
        subtitle: `${r.frequency} · next ${fmtDate(r.nextDue)}${r.category ? ` · ${r.category}` : ''}`,
        right: m(r.type === 'Income' ? r.amount : -r.amount, f),
        rightSub:
          r.setAsideNow !== null ? `set aside ${m(r.setAsideNow, f, true)}` : `${m(r.monthlyEq, f, true)}/mo`,
        tone: r.status === 'Upcoming' ? undefined : 'warn',
        pill: dueCount(d, 'bill', r.name)
          ? `${dueCount(d, 'bill', r.name)} to confirm`
          : r.status === 'Upcoming'
            ? undefined
            : r.status,
      })),
  },
  investments: {
    kind: 'investments',
    table: 'investments',
    title: 'Investments',
    singular: 'investment',
    empty: 'Track DPS, FDR and Sanchayapatra with maturity alerts.',
    blank: () => ({
      type: 'FDR',
      name: '',
      amount: 0,
      tenureMonths: 12,
      rate: 0.09,
      start: '',
      method: 'Simple',
      status: 'Active',
      taxRate: 0.1,
    }),
    fields: [
      {
        key: 'type',
        label: 'Type',
        kind: 'select',
        options: () => ['DPS', 'FDR', 'Sanchayapatra', 'Other'],
        required: true,
      },
      { key: 'name', label: 'Name / institution', kind: 'text', required: true },
      {
        key: 'amount',
        label: 'Amount (principal, or monthly installment for DPS)',
        kind: 'number',
        required: true,
      },
      { key: 'tenureMonths', label: 'Tenure', kind: 'integer', suffix: 'months', required: true },
      { key: 'rate', label: 'Annual interest rate', kind: 'percent', suffix: '%', required: true },
      { key: 'start', label: 'Start date', kind: 'date', required: true },
      {
        key: 'method',
        label: 'Interest method',
        kind: 'select',
        options: () => ['Simple', 'Compound', 'DPS'],
        required: true,
      },
      { key: 'status', label: 'Status', kind: 'select', options: () => ['Active', 'Closed'], required: true },
      { key: 'taxRate', label: 'Tax on interest (verify with your bank)', kind: 'percent', suffix: '%' },
    ],
    rows: (d, f) =>
      d.investments.map((i) => ({
        icon: 'sprout-outline',
        color: 'invest',
        row: i.row,
        item: i as never,
        title: i.name,
        subtitle: `${i.type} · ${pct(i.rate, 2)} · matures ${fmtDate(i.maturity)}${d.links[linkKey(i)]?.bank ? ` · ${d.links[linkKey(i)]!.bank}` : ''}`,
        right: m(i.currentValue, f),
        rightSub: `net at maturity ${m(i.netMaturity, f, true)}`,
        tone:
          i.alert === 'Maturing soon' || i.alert === 'Matured'
            ? 'warn'
            : i.alert === 'Closed'
              ? 'info'
              : undefined,
        pill: i.alert === 'Active' ? undefined : i.alert,
      })),
  },
  loans: {
    kind: 'loans',
    table: 'loans',
    title: 'Loans & EMI',
    singular: 'loan',
    empty: 'Add a loan to see EMI, outstanding principal and the next due date.',
    blank: () => ({ name: '', lender: '', principal: 0, rate: 0.11, tenureMonths: 24, start: '' }),
    fields: [
      { key: 'name', label: 'Loan name', kind: 'text', required: true },
      { key: 'lender', label: 'Lender', kind: 'text' },
      { key: 'principal', label: 'Principal', kind: 'number', required: true },
      { key: 'rate', label: 'Annual interest rate', kind: 'percent', suffix: '%', required: true },
      { key: 'tenureMonths', label: 'Tenure', kind: 'integer', suffix: 'months', required: true },
      { key: 'start', label: 'Start date', kind: 'date', required: true },
    ],
    rows: (d, f) =>
      d.loans.map((l) => ({
        icon: 'bank-outline',
        color: 'expense',
        row: l.row,
        item: l as never,
        title: l.name,
        subtitle: `EMI ${m(l.emi, f)} · ${l.paid}/${l.tenureMonths} paid${l.nextDue ? ` · next ${fmtDate(l.nextDue)}` : ''}`,
        right: m(-l.outstanding, f),
        rightSub: 'outstanding',
        tone: l.status === 'EMI due soon' ? 'warn' : l.status === 'Paid off' ? 'good' : undefined,
        pill: l.status === 'Active' ? undefined : l.status,
      })),
  },
  goals: {
    kind: 'goals',
    table: 'goals',
    title: 'Savings goals',
    singular: 'goal',
    empty: 'Create a goal and see the monthly amount it needs.',
    blank: () => ({ name: '', target: 0, saved: 0, targetDate: '', monthlyPlan: 0 }),
    fields: [
      { key: 'name', label: 'Goal', kind: 'text', required: true },
      { key: 'target', label: 'Target amount', kind: 'number', required: true },
      { key: 'saved', label: 'Saved so far', kind: 'number' },
      { key: 'targetDate', label: 'Target date', kind: 'date', optionalDate: true },
      { key: 'monthlyPlan', label: 'Monthly contribution you plan', kind: 'number' },
    ],
    rows: (d, f) =>
      d.goals.map((g) => ({
        icon: 'flag-checkered',
        color: 'income',
        row: g.row,
        item: g as never,
        title: g.name,
        subtitle: `${pct(g.progress)} · needs ${m(g.requiredPerMonth, f, true)}/mo${g.targetDate ? ` · by ${fmtDate(g.targetDate)}` : ''}`,
        right: m(g.saved, f),
        rightSub: `of ${m(g.target, f, true)}`,
        tone: dueCount(d, 'goal', g.name) || g.status === 'Behind' || g.status === 'Overdue' ? 'bad' : 'good',
        pill: dueCount(d, 'goal', g.name) ? `${dueCount(d, 'goal', g.name)} due` : g.status,
      })),
  },
  accounts: {
    kind: 'accounts',
    table: 'accounts',
    title: 'Accounts',
    singular: 'account',
    empty: 'Add Cash, bKash, Nagad, Rocket and your bank accounts.',
    blank: () => ({ name: '', type: 'Bank', opening: 0 }),
    fields: [
      { key: 'name', label: 'Account name', kind: 'text', required: true },
      {
        key: 'type',
        label: 'Type',
        kind: 'select',
        options: () => ['Cash', 'Bank', 'Mobile Wallet'],
        required: true,
      },
      { key: 'opening', label: 'Opening balance', kind: 'number' },
    ],
    rows: (d, f) =>
      d.data.accounts.map((a) => ({
        icon: accountIcon(a.type, a.name),
        color: 'primary',
        row: a.row,
        item: a as never,
        title: a.name,
        subtitle: a.type,
        right: m(d.balances[a.name] ?? 0, f),
        rightSub: 'balance',
      })),
  },
  categories: {
    kind: 'categories',
    table: 'categories',
    title: 'Categories & budgets',
    singular: 'category',
    empty: 'Add categories with a monthly budget.',
    blank: () => ({ name: '', type: 'Expense', budget: 0 }),
    fields: [
      { key: 'name', label: 'Category', kind: 'text', required: true },
      { key: 'type', label: 'Type', kind: 'select', options: () => ['Expense', 'Income'], required: true },
      { key: 'budget', label: 'Monthly budget (0 = none)', kind: 'number' },
    ],
    rows: (d, f, cs) =>
      d.data.categories.map((c) => ({
        icon: cs.icon(c.name),
        color: cs.color(c.name),
        row: c.row,
        item: c as never,
        title: c.name,
        subtitle: c.type,
        right: c.type === 'Expense' ? m(c.budget, f) : undefined,
        rightSub: c.type === 'Expense' ? 'per month' : undefined,
      })),
  },
  payments: {
    kind: 'payments',
    table: 'payments',
    title: 'Payment methods',
    singular: 'payment method',
    empty: 'Add the ways you pay.',
    blank: () => ({ name: '' }),
    fields: [{ key: 'name', label: 'Name', kind: 'text', required: true }],
    rows: (d) =>
      d.data.payments.map((p) => ({
        icon: paymentIcon(p.name),
        color: 'info',
        row: p.row,
        item: p as never,
        title: p.name,
      })),
  },
  keywords: {
    kind: 'keywords',
    table: 'keywords',
    title: 'Auto-category keywords',
    singular: 'keyword',
    empty: 'A keyword found in a note picks the category automatically. The lowest rule in the list wins.',
    blank: () => ({ keyword: '', category: '' }),
    fields: [
      { key: 'keyword', label: 'Keyword (lowercase, part of a word is fine)', kind: 'text', required: true },
      { key: 'category', label: 'Category', kind: 'select', options: expenseCats, required: true },
    ],
    rows: (d) =>
      d.data.keywords.map((k) => ({
        icon: 'tag-outline',
        color: 'primary',
        row: k.row,
        item: k as never,
        title: k.keyword,
        subtitle: `Category: ${k.category}`,
      })),
  },
};
