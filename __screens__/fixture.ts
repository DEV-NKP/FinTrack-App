import { buildDerived } from '../src/state/buildDerived';
import type { Transaction } from '../src/types';

export const TODAY = '2026-12-12';

const tx = (
  id: string,
  date: string,
  type: Transaction['type'],
  amount: number,
  category = '',
  note = '',
  account = 'City Bank',
): Transaction => ({
  row: Math.abs(Number(id.replace(/\D/g, '')) || 1),
  id,
  date,
  type,
  account,
  toAccount: '',
  category,
  amount,
  payment: 'Cash',
  note,
});

/** A small but realistic Sheet: salary, rent, food, a DPS, an FDR and a loan. */
export function sampleData() {
  const transactions: Transaction[] = [];
  for (let m = 6; m >= 1; m--) {
    const ym = new Date(Date.UTC(2026, 11 - m, 1)).toISOString().slice(0, 7);
    transactions.push(tx(`i${m}`, `${ym}-25`, 'Income', 60000, 'Salary', 'Salary'));
    transactions.push(tx(`r${m}`, `${ym}-05`, 'Expense', 15000, 'Housing / Rent', 'Rent'));
    for (let k = 1; k <= 8; k++)
      transactions.push(
        tx(`f${m}${k}`, `${ym}-${String(k * 3).padStart(2, '0')}`, 'Expense', 400, 'Food & Dining', 'Lunch'),
      );
  }
  return {
    transactions,
    categories: ['Food & Dining', 'Housing / Rent', 'Transport']
      .map((name, i) => ({ row: i + 1, name, type: 'Expense' as const, budget: 0 }))
      .concat([{ row: 9, name: 'Salary', type: 'Income' as never, budget: 0 }]),
    accounts: [
      { row: 1, name: 'City Bank', type: 'Bank', opening: 100000 },
      { row: 2, name: 'Cash', type: 'Cash', opening: 5000 },
    ] as never[],
    payments: ['Auto', 'Cash', 'bKash'].map((name, i) => ({ row: i + 1, name })),
    keywords: [],
    investments: [
      {
        row: 1,
        type: 'DPS',
        name: 'City DPS',
        amount: 5000,
        tenureMonths: 24,
        rate: 0.08,
        start: '2026-10-05',
        method: 'DPS',
        status: 'Active',
        taxRate: 0.1,
      },
      {
        row: 2,
        type: 'FDR',
        name: 'UCB FDR',
        amount: 100000,
        tenureMonths: 12,
        rate: 0.09,
        start: '2025-12-20',
        method: 'Simple',
        status: 'Active',
        taxRate: 0.1,
      },
    ],
    goals: [],
    loans: [
      {
        row: 1,
        name: 'Bike loan',
        lender: 'Bank',
        principal: 60000,
        rate: 0.1,
        tenureMonths: 12,
        start: '2026-08-20',
      },
    ],
    recurring: [
      {
        row: 1,
        name: 'Salary',
        type: 'Income',
        amount: 60000,
        frequency: 'Monthly',
        cycleDate: '2026-01-25',
        account: 'City Bank',
        category: 'Salary',
      },
      {
        row: 2,
        name: 'Rent',
        type: 'Expense',
        amount: 15000,
        frequency: 'Monthly',
        cycleDate: '2026-01-05',
        account: 'City Bank',
        category: 'Housing / Rent',
      },
    ],
    config: {
      warnThreshold: 0.8,
      efMonths: 6,
      saveRate: 0.2,
      investAlertDays: 30,
      dueAlertDays: 7,
      reconcileTolerance: 1,
    },
    emergencyFundSaved: 50000,
    links: {},
    plans: {},
  } as never;
}

export const sampleDerived = (): ReturnType<typeof buildDerived> =>
  buildDerived(sampleData(), {
    today: TODAY,
    ym: TODAY.slice(0, 7),
    safeExclude: [],
    defaultAccount: 'City Bank',
  });
