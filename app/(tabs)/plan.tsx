import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { pct } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { Amount, Card, Pill, Screen, Skeleton, T } from '@/ui/primitives';

export default function Plan() {
  const router = useRouter(); const { d, isLoading } = useDerived(); const go = (p: string) => router.push(p as never);
  if (isLoading || !d) return <Screen title="Plan"><Skeleton /><Skeleton /></Screen>;
  const ok = d.budget.filter((b) => b.budget > 0 && (b.status === 'OK')).length, total = d.budget.filter((b) => b.budget > 0).length;
  const periodic = d.recurring.filter((r) => r.setAsideNow !== null && r.type === 'Expense');
  const sections: { title: string; to: string; line: React.ReactNode; pill?: React.ReactNode }[] = [
    { title: 'Budgets', to: '/budgets', line: <T muted>{ok} of {total} categories on track this month</T>, pill: d.alerts.budgetsExceeded ? <Pill label={`${d.alerts.budgetsExceeded} exceeded`} tone="bad" /> : <Pill label="On track" tone="good" /> },
    { title: 'Periodic & regular costs', to: '/periodic', line: <T muted>{periodic.length} periodic items · set aside today</T>, pill: <Amount value={d.sinking} v="headline" /> },
    { title: 'Recurring bills & income', to: '/entity/recurring', line: <T muted>{d.recurring.length} items</T>, pill: d.alerts.billsDue ? <Pill label={`${d.alerts.billsDue} due soon`} tone="warn" /> : undefined },
    { title: 'Investments (DPS / FDR / Sanchayapatra)', to: '/entity/investments', line: <T muted>{d.investments.filter((i) => i.status === 'Active').length} active</T>, pill: <Amount value={d.investValue} v="headline" opts={{ compact: true }} /> },
    { title: 'Loans & EMI', to: '/entity/loans', line: <T muted>{d.loans.length} loans</T>, pill: <Amount value={-d.loanOut} v="headline" opts={{ compact: true }} /> },
    { title: 'Goals & emergency fund', to: '/entity/goals', line: <T muted>Emergency fund {pct(Math.min(1, d.data.emergencyFundSaved / Math.max(1, d.cfg.efMonths * (d.totals.expense || 1))))} of target</T> },
    { title: 'Accounts & reconciliation', to: '/entity/accounts', line: <T muted>{d.data.accounts.length} accounts</T>, pill: <Amount value={d.totalBalance} v="headline" opts={{ compact: true }} /> },
    { title: 'Insights & forecast', to: '/insights', line: <T muted>Safe-to-spend, cash-flow forecast, health score</T> },
  ];
  return (
    <Screen title="Plan">
      {sections.map((s) => (
        <Card key={s.title} onPress={() => go(s.to)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}><T v="headline">{s.title}</T>{s.line}</View>{s.pill}
        </Card>
      ))}
    </Screen>
  );
}
