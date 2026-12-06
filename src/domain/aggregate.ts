import { monthKey } from '@/lib/dates';
import { AccountDef, KeywordRule, Transaction } from '@/types';

/**
 * Local report maths. MUST match the sheet formulas (Transactions I:K, Accounts, Summary).
 * Parity tests compare these against the recalculated template (run `npm run parity`).
 */
export function resolveCategory(
  t: Pick<Transaction, 'type' | 'category' | 'note'>,
  rules: KeywordRule[],
): string {
  if (t.type === 'Transfer') return 'Transfer';
  if (t.type === 'Investment') return 'Investment';
  if (t.category) return t.category;
  const note = t.note.toLowerCase();
  if (!note) return 'Uncategorized';
  let hit: KeywordRule | undefined;
  for (const r of rules) if (r.keyword && note.includes(r.keyword.toLowerCase())) hit = r; // lowest rule in the list wins
  return hit?.category ?? 'Uncategorized';
}

export interface MonthTotals {
  income: number;
  expense: number;
  invested: number;
  net: number;
  savingsRate: number;
}
export function monthTotals(txs: Transaction[], ym: string): MonthTotals {
  let income = 0,
    expense = 0,
    invested = 0;
  for (const t of txs) {
    if (monthKey(t.date) !== ym) continue;
    if (t.type === 'Income') income += t.amount;
    else if (t.type === 'Expense') expense += t.amount;
    else if (t.type === 'Investment') invested += t.amount;
  }
  const net = income - expense;
  return { income, expense, invested, net, savingsRate: income === 0 ? 0 : net / income };
}

export function categoryBreakdown(
  txs: Transaction[],
  ym: string,
  rules: KeywordRule[],
): { category: string; spent: number }[] {
  const m = new Map<string, number>();
  for (const t of txs) {
    if (t.type !== 'Expense' || monthKey(t.date) !== ym) continue;
    const c = resolveCategory(t, rules);
    m.set(c, (m.get(c) ?? 0) + t.amount);
  }
  return [...m.entries()].map(([category, spent]) => ({ category, spent })).sort((a, b) => b.spent - a.spent);
}

export function accountBalances(accounts: AccountDef[], txs: Transaction[]): Record<string, number> {
  const bal: Record<string, number> = Object.fromEntries(accounts.map((a) => [a.name, a.opening]));
  const add = (n: string, v: number) => {
    if (n in bal) bal[n] = (bal[n] ?? 0) + v;
  };
  for (const t of txs) {
    if (t.type === 'Income') add(t.account, t.amount);
    else if (t.type === 'Expense' || t.type === 'Investment') add(t.account, -t.amount);
    else if (t.type === 'Transfer') {
      add(t.account, -t.amount);
      add(t.toAccount, t.amount);
    }
  }
  return bal;
}

export function monthlySeries(txs: Transaction[], year: number): MonthTotals[] {
  return Array.from({ length: 12 }, (_, i) => monthTotals(txs, `${year}-${String(i + 1).padStart(2, '0')}`));
}
