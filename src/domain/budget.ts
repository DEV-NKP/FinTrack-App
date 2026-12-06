import { monthKey } from '@/lib/dates';
import { CategoryDef, Goal, KeywordRule, Transaction } from '@/types';
import { resolveCategory } from './aggregate';

export type BudgetStatus = 'OK' | 'Warning' | 'EXCEEDED' | 'No budget set' | '-';
export interface BudgetLine {
  category: string;
  budget: number;
  spent: number;
  remaining: number;
  used: number | null;
  status: BudgetStatus;
}

/** Mirrors the Budget sheet (columns B:F). */
export function budgetLines(
  cats: CategoryDef[],
  txs: Transaction[],
  ym: string,
  rules: KeywordRule[],
  warn: number,
): BudgetLine[] {
  const spent = new Map<string, number>();
  for (const t of txs)
    if (t.type === 'Expense' && monthKey(t.date) === ym) {
      const c = resolveCategory(t, rules);
      spent.set(c, (spent.get(c) ?? 0) + t.amount);
    }
  return cats
    .filter((c) => c.type === 'Expense')
    .map((c) => {
      const s = spent.get(c.name) ?? 0;
      const status: BudgetStatus =
        c.budget === 0
          ? s > 0
            ? 'No budget set'
            : '-'
          : s > c.budget
            ? 'EXCEEDED'
            : s >= c.budget * warn
              ? 'Warning'
              : 'OK';
      return {
        category: c.name,
        budget: c.budget,
        spent: s,
        remaining: c.budget - s,
        used: c.budget ? s / c.budget : null,
        status,
      };
    });
}

export interface GoalView extends Goal {
  remaining: number;
  progress: number;
  monthsLeft: number | null;
  requiredPerMonth: number;
  status: 'Achieved' | 'Overdue' | 'On track' | 'Behind';
}
export function viewGoal(g: Goal, today: string): GoalView {
  const remaining = Math.max(0, g.target - g.saved);
  const monthsLeft = g.targetDate
    ? Math.max(0, Math.ceil((Date.parse(g.targetDate) - Date.parse(today)) / 86_400_000 / 30.4375))
    : null;
  const requiredPerMonth = remaining === 0 ? 0 : monthsLeft ? remaining / monthsLeft : remaining;
  const status =
    remaining === 0
      ? 'Achieved'
      : g.targetDate && g.targetDate < today
        ? 'Overdue'
        : g.monthlyPlan >= requiredPerMonth
          ? 'On track'
          : 'Behind';
  return {
    ...g,
    remaining,
    progress: g.target ? Math.min(1, g.saved / g.target) : 0,
    monthsLeft,
    requiredPerMonth,
    status,
  };
}
