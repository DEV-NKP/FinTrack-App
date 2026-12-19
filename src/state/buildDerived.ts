import { accountBalances, categoryBreakdown, monthTotals } from '@/domain/aggregate';
import { budgetLines, viewGoal } from '@/domain/budget';
import { anomalies, duplicates, healthScore, safeToSpend } from '@/domain/insights';
import { DueItem, planSchedules } from '@/domain/schedules';
import { viewInvestment } from '@/domain/investments';
import {
  PAYOUT_ID_PREFIX,
  PayoutDue,
  planInvestmentAutomation,
  upcomingPayouts,
} from '@/domain/investmentLinks';
import { viewLoan } from '@/domain/loans';
import { sinkingFundTotal, viewRecurring } from '@/domain/recurring';
import { addMonths, daysBetween } from '@/lib/dates';
import type { AppData } from './data';

const byDate = (a: DueItem, b: DueItem) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name);
export const shiftMonth = (ym: string, n: number) => addMonths(`${ym}-01`, n).slice(0, 7);

/** Pure: turns the raw Sheet data into everything the screens (and background alerts) need. */
export function buildDerived(
  data: AppData,
  o: { today: string; ym: string; safeExclude: string[]; defaultAccount?: string },
) {
  const { today, ym, safeExclude } = o;
  const txs = [...data.transactions].sort((a, b) =>
    a.date === b.date ? b.row - a.row : b.date.localeCompare(a.date),
  );
  const cfg = data.config;
  const balances = accountBalances(data.accounts, txs);
  const totalBalance = Object.values(balances).reduce((s, v) => s + v, 0);
  const recurring = data.recurring.map((r) => viewRecurring(r, today, cfg.dueAlertDays));
  const investments = data.investments.map((i) => viewInvestment(i, today, cfg.investAlertDays));
  const links = data.links ?? {};
  // Payouts due by the end of this month (or already due), and bank credits the app made in the last 14 days.
  const nextMonthStart = addMonths(`${today.slice(0, 7)}-01`, 1);
  const monthLast = new Date(Date.parse(nextMonthStart) - 86_400_000).toISOString().slice(0, 10);
  const payouts = upcomingPayouts(investments, links, monthLast);
  const received = txs.filter(
    (t) =>
      t.id.startsWith(PAYOUT_ID_PREFIX) &&
      daysBetween(t.date, today) >= 0 &&
      daysBetween(t.date, today) <= 14,
  );
  const fallbackAccount = o.defaultAccount || data.accounts[0]?.name || '';
  // Goal and bill payments: which are due (waiting for Paid), which the app records by itself, which are coming.
  const plans = data.plans ?? {};
  const planned = planSchedules({
    goals: data.goals,
    recurring: data.recurring,
    plans,
    txIds: new Set(txs.map((t) => t.id)),
    today,
    accounts: data.accounts.map((a) => a.name),
    fallbackAccount,
  });
  // Matured investments that wait for the user to type what the bank really paid.
  const payoutDues: PayoutDue[] = [];
  const instalmentDues: DueItem[] = [];
  const instalmentUpcoming: DueItem[] = [];
  planInvestmentAutomation({
    investments: data.investments,
    links,
    txs,
    today,
    accounts: data.accounts.map((a) => a.name),
    interestCategory: '',
    fmt: String,
    payoutDues,
    instalmentDues,
    instalmentUpcoming,
    fallbackAccount,
  });
  // DPS instalments that ask for confirmation join the other due payments (Home card, Due payments page, notification).
  const schedule = {
    ...planned,
    dues: [...planned.dues, ...instalmentDues].sort(byDate),
    upcoming: [...planned.upcoming, ...instalmentUpcoming].sort(byDate),
  };
  const loans = data.loans.map((l) => viewLoan(l, today, cfg.dueAlertDays));
  const goals = data.goals.map((g) => viewGoal(g, today));
  const budget = budgetLines(data.categories, txs, ym, data.keywords, cfg.warnThreshold);
  const investValue = investments
    .filter((i) => i.status === 'Active')
    .reduce((s, i) => s + i.currentValue, 0);
  const loanOut = loans.reduce((s, l) => s + l.outstanding, 0);
  const totals = monthTotals(txs, ym),
    prev = monthTotals(txs, shiftMonth(ym, -1));
  const inBudget = budget.filter((b) => b.budget > 0);
  const budgetUsed = inBudget.length
    ? inBudget.filter((b) => b.status === 'OK' || b.status === 'Warning').length / inBudget.length
    : 1;
  return {
    data,
    txs,
    cfg,
    today,
    ym,
    balances,
    links,
    plans,
    schedule,
    fallbackAccount,
    payoutDues,
    payouts,
    received,
    totalBalance,
    recurring,
    investments,
    loans,
    goals,
    budget,
    investValue,
    loanOut,
    netWorth: totalBalance + investValue - loanOut,
    totals,
    prev,
    breakdown: categoryBreakdown(txs, ym, data.keywords),
    sinking: sinkingFundTotal(recurring),
    safe: safeToSpend({ today, accounts: data.accounts, txs, recurring, loans, exclude: safeExclude }),
    health: healthScore({ today, txs, cfg, efSaved: data.emergencyFundSaved, loans, budgetUsed }),
    anomalies: anomalies(txs, data.keywords, today),
    dupes: duplicates(txs),
    alerts: {
      budgetsExceeded: budget.filter((b) => b.status === 'EXCEEDED').length,
      budgetsWarn: budget.filter((b) => b.status === 'Warning').length,
      investDue: investments.filter((i) => i.alert === 'Maturing soon' || i.alert === 'Matured').length,
      billsDue:
        recurring.filter((r) => r.status !== 'Upcoming').length +
        loans.filter((l) => l.status === 'EMI due soon').length,
      duePayments: schedule.dues.length + payoutDues.length,
      txIssues: txs.filter((t) => t.check && t.check !== 'OK').length,
    },
  };
}
export type Derived = ReturnType<typeof buildDerived>;
