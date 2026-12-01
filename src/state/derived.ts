import { useMemo } from 'react';
import { create } from 'zustand';
import { accountBalances, categoryBreakdown, monthTotals } from '@/domain/aggregate';
import { budgetLines, viewGoal } from '@/domain/budget';
import { anomalies, duplicates, healthScore, safeToSpend } from '@/domain/insights';
import { viewInvestment } from '@/domain/investments';
import { viewLoan } from '@/domain/loans';
import { sinkingFundTotal, viewRecurring } from '@/domain/recurring';
import { addMonths, todayIso } from '@/lib/dates';
import { useData } from './data';
import { usePrefs } from './prefs';

interface Ui { ym: string; setYm: (ym: string) => void }
export const useUi = create<Ui>((set) => ({ ym: todayIso().slice(0, 7), setYm: (ym) => set({ ym }) }));
export const shiftMonth = (ym: string, n: number) => addMonths(`${ym}-01`, n).slice(0, 7);

/** Everything the screens need, derived once from the sheet data. */
export function useDerived() {
  const q = useData(); const { safeExclude } = usePrefs(); const ym = useUi((s) => s.ym);
  const data = q.data; const today = todayIso();
  const d = useMemo(() => {
    if (!data) return null;
    const txs = [...data.transactions].sort((a, b) => (a.date === b.date ? b.row - a.row : b.date.localeCompare(a.date)));
    const cfg = data.config;
    const balances = accountBalances(data.accounts, txs);
    const totalBalance = Object.values(balances).reduce((s, v) => s + v, 0);
    const recurring = data.recurring.map((r) => viewRecurring(r, today, cfg.dueAlertDays));
    const investments = data.investments.map((i) => viewInvestment(i, today, cfg.investAlertDays));
    const loans = data.loans.map((l) => viewLoan(l, today, cfg.dueAlertDays));
    const goals = data.goals.map((g) => viewGoal(g, today));
    const budget = budgetLines(data.categories, txs, ym, data.keywords, cfg.warnThreshold);
    const activeInv = investments.filter((i) => i.status === 'Active');
    const investValue = activeInv.reduce((s, i) => s + i.currentValue, 0);
    const loanOut = loans.reduce((s, l) => s + l.outstanding, 0);
    const netWorth = totalBalance + investValue - loanOut;
    const totals = monthTotals(txs, ym), prev = monthTotals(txs, shiftMonth(ym, -1));
    const inBudget = budget.filter((b) => b.budget > 0);
    const budgetUsed = inBudget.length ? inBudget.filter((b) => b.status === 'OK' || b.status === 'Warning').length / inBudget.length : 1;
    return {
      data, txs, cfg, today, ym, balances, totalBalance, recurring, investments, loans, goals, budget, investValue, loanOut, netWorth, totals, prev,
      breakdown: categoryBreakdown(txs, ym, data.keywords), sinking: sinkingFundTotal(recurring),
      safe: safeToSpend({ today, accounts: data.accounts, txs, recurring, loans, exclude: safeExclude }),
      health: healthScore({ today, txs, cfg, efSaved: data.emergencyFundSaved, loans, budgetUsed }),
      anomalies: anomalies(txs, data.keywords, today), dupes: duplicates(txs),
      alerts: {
        budgetsExceeded: budget.filter((b) => b.status === 'EXCEEDED').length,
        budgetsWarn: budget.filter((b) => b.status === 'Warning').length,
        investDue: investments.filter((i) => i.alert === 'Maturing soon' || i.alert === 'Matured').length,
        billsDue: recurring.filter((r) => r.status !== 'Upcoming').length + loans.filter((l) => l.status === 'EMI due soon').length,
        txIssues: txs.filter((t) => t.check && t.check !== 'OK').length,
      },
    };
  }, [data, today, ym, safeExclude]);
  return { ...q, d };
}
