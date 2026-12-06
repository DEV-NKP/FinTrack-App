import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { dpsMaturity, emiOf, fdMaturity, growth, monthlyToReach, monthsToReach } from '@/domain/calc';
import { useTheme } from '@/theme/useTheme';
import { AreaChart } from '@/ui/charts';
import { NumberField, Segmented } from '@/ui/fields';
import { Amount, Card, Chip, Divider, Row, Screen, T } from '@/ui/primitives';

type Tool = 'EMI' | 'Deposit' | 'DPS' | 'Goal' | 'Growth';
export default function Tools() {
  const { c } = useTheme();
  const router = useRouter();
  const [tool, setTool] = useState<Tool>('EMI');
  const [p, setP] = useState(500000);
  const [rate, setRate] = useState(0.11);
  const [months, setMonths] = useState(36);
  const [years, setYears] = useState(5);
  const [monthly, setMonthly] = useState(5000);
  const [target, setTarget] = useState(300000);
  const [comp, setComp] = useState<'Simple' | 'Yearly' | 'Quarterly'>('Simple');
  const [start, setStart] = useState(0);
  const emi = emiOf(p, rate, months);
  const cp = comp === 'Simple' ? 0 : comp === 'Yearly' ? 1 : 4;
  const fd = fdMaturity(p, rate, years, cp);
  const dps = dpsMaturity(monthly, months, rate);
  const need = monthlyToReach(target, months, rate);
  const when = monthsToReach(target, monthly, rate);
  const g = growth(start, monthly, rate, years);
  const res = (label: string, v: number, bold = false) => (
    <Row
      title={label}
      right={<Amount value={v} v={bold ? 'title' : 'headline'} color={bold ? c.primary : undefined} />}
    />
  );
  return (
    <Screen title="Calculators" subtitle="Quick what-if maths. Nothing is saved." back={() => router.back()}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['EMI', 'Deposit', 'DPS', 'Goal', 'Growth'] as Tool[]).map((t) => (
          <Chip
            key={t}
            label={
              {
                EMI: 'Loan EMI',
                Deposit: 'Fixed deposit',
                DPS: 'DPS',
                Goal: 'Savings goal',
                Growth: 'Growth',
              }[t]
            }
            selected={tool === t}
            onPress={() => setTool(t)}
          />
        ))}
      </View>
      <Card style={{ gap: 8 }}>
        {tool === 'EMI' ? (
          <>
            <NumberField label="Loan amount" value={p} onChange={setP} />
            <NumberField label="Yearly interest" percent suffix="%" value={rate} onChange={setRate} />
            <NumberField
              label="Tenure"
              suffix="months"
              value={months}
              onChange={(n) => setMonths(Math.max(1, Math.round(n)))}
            />
            <Divider />
            {res('Monthly EMI', emi, true)}
            {res('Total you will pay', emi * months)}
            {res('Total interest', emi * months - p)}
          </>
        ) : null}
        {tool === 'Deposit' ? (
          <>
            <NumberField label="Amount" value={p} onChange={setP} />
            <NumberField label="Yearly interest" percent suffix="%" value={rate} onChange={setRate} />
            <NumberField label="Duration" suffix="years" value={years} onChange={setYears} />
            <Segmented options={['Simple', 'Yearly', 'Quarterly'] as const} value={comp} onChange={setComp} />
            <Divider />
            {res('You will receive', fd, true)}
            {res('Interest earned', fd - p)}
          </>
        ) : null}
        {tool === 'DPS' ? (
          <>
            <NumberField label="Monthly instalment" value={monthly} onChange={setMonthly} />
            <NumberField label="Yearly interest" percent suffix="%" value={rate} onChange={setRate} />
            <NumberField
              label="Tenure"
              suffix="months"
              value={months}
              onChange={(n) => setMonths(Math.max(1, Math.round(n)))}
            />
            <Divider />
            {res('At maturity', dps, true)}
            {res('You deposit', monthly * months)}
            {res('Interest earned', dps - monthly * months)}
            <T v="caption" muted>
              Estimate with simple interest on instalments. Your bank may compound quarterly.
            </T>
          </>
        ) : null}
        {tool === 'Goal' ? (
          <>
            <NumberField label="Goal amount" value={target} onChange={setTarget} />
            <NumberField
              label="Interest on savings (optional)"
              percent
              suffix="%"
              value={rate}
              onChange={setRate}
            />
            <NumberField
              label="Time to reach it"
              suffix="months"
              value={months}
              onChange={(n) => setMonths(Math.max(1, Math.round(n)))}
            />
            <Divider />
            {res('Save each month', need, true)}
            <NumberField
              label="Or if you can save"
              suffix="per month"
              value={monthly}
              onChange={setMonthly}
            />
            <Row
              title="You would reach it in"
              right={
                <T v="title" color={c.primary}>
                  {when ? `${Math.floor(when / 12)}y ${when % 12}m` : '-'}
                </T>
              }
            />
          </>
        ) : null}
        {tool === 'Growth' ? (
          <>
            <NumberField label="Starting amount" value={start} onChange={setStart} />
            <NumberField label="Add every month" value={monthly} onChange={setMonthly} />
            <NumberField label="Yearly growth" percent suffix="%" value={rate} onChange={setRate} />
            <NumberField
              label="Years"
              value={years}
              onChange={(n) => setYears(Math.max(1, Math.min(50, Math.round(n))))}
            />
            <Divider />
            {res(`After ${years} years`, g[g.length - 1] ?? 0, true)}
            {res('You put in', start + monthly * years * 12)}
            <AreaChart values={g} color={c.primary} labels={g.map((_, i) => String(i))} />
          </>
        ) : null}
      </Card>
    </Screen>
  );
}
