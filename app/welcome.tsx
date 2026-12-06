import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAvoid, KScrollView } from '@/lib/keyboard';
import { todayIso } from '@/lib/dates';
import { useTable } from '@/state/data';
import { useDerived } from '@/state/derived';
import { AppMode, usePrefs } from '@/state/prefs';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { DateField, NumberField, SelectField, TextField } from '@/ui/fields';
import { IconBadge } from '@/ui/Icon';
import { Logo } from '@/ui/Logo';
import { Button, Card, Chip, ProgressBar, Skeleton, T } from '@/ui/primitives';

const MODES: { id: AppMode; title: string; body: string; icon: string }[] = [
  {
    id: 'simple',
    title: 'Simple',
    body: 'Big buttons and only the basics. Great for kids, seniors and first-timers.',
    icon: 'emoticon-happy-outline',
  },
  {
    id: 'standard',
    title: 'Standard',
    body: 'Everyday tracking, budgets, goals, reports and alerts.',
    icon: 'tune-variant',
  },
  {
    id: 'advanced',
    title: 'Advanced',
    body: 'Everything: investments, loans, forecasts, rules and more.',
    icon: 'rocket-launch-outline',
  },
];
const SIZES: [string, number][] = [
  ['Normal', 1],
  ['Large', 1.15],
  ['Extra large', 1.3],
];

export default function Welcome() {
  const { c } = useTheme();
  const router = useRouter();
  const p = usePrefs();
  const { d } = useDerived();
  const accounts = useTable('accounts');
  const recurring = useTable('recurring');
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Record<number, number>>({});
  const [sal, setSal] = useState({
    name: 'Salary',
    amount: 0,
    frequency: 'Monthly',
    date: todayIso(),
    account: '',
  });
  useEffect(() => {
    if (d && !sal.account)
      setSal((s) => ({
        ...s,
        account: d.data.accounts.find((a) => a.type === 'Bank')?.name ?? d.data.accounts[0]?.name ?? '',
      }));
  }, [d, sal.account]);
  const done = () => {
    p.set({ onboarded: true });
    router.replace('/' as never);
  };
  const saveBalances = async () => {
    if (!d) return;
    setBusy(true);
    for (const a of d.data.accounts)
      if (open[a.row] !== undefined && open[a.row] !== a.opening)
        await accounts.update(a.row, { name: a.name, type: a.type, opening: open[a.row]! } as never);
    setBusy(false);
    setStep(2);
  };
  const saveSalary = async () => {
    if (sal.amount > 0) {
      setBusy(true);
      const ok = await recurring.add({
        name: sal.name.trim() || 'Salary',
        type: 'Income',
        amount: sal.amount,
        frequency: sal.frequency,
        cycleDate: sal.date,
        account: sal.account,
        category: 'Salary',
      } as never);
      setBusy(false);
      if (!ok) return;
    }
    setStep(3);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoid>
        <KScrollView contentContainerStyle={{ padding: space.xl, gap: space.lg, paddingBottom: 60 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Logo size={40} />
            <View style={{ flex: 1 }}>
              <ProgressBar value={(step + 1) / 4} />
            </View>
            <T v="caption" muted>
              {step + 1}/4
            </T>
          </View>

          {step === 0 ? (
            <>
              <T v="title">How would you like to use FinTrack?</T>
              <T muted>You can change this any time in Settings.</T>
              {MODES.map((m) => (
                <Card
                  key={m.id}
                  onPress={() =>
                    p.set({
                      mode: m.id,
                      textScale: m.id === 'simple' && p.textScale < 1.15 ? 1.15 : p.textScale,
                    })
                  }
                  accentEdge={p.mode === m.id ? c.primary : undefined}
                  style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}
                >
                  <IconBadge
                    name={m.icon}
                    color={p.mode === m.id ? c.primary : c.textMuted}
                    size={48}
                    round={false}
                  />
                  <View style={{ flex: 1 }}>
                    <T v="headline">{m.title}</T>
                    <T muted>{m.body}</T>
                  </View>
                </Card>
              ))}
              <T v="headline">Text size</T>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {SIZES.map(([l, v]) => (
                  <Chip
                    key={l}
                    label={l}
                    selected={p.textScale === v}
                    onPress={() => p.set({ textScale: v })}
                  />
                ))}
              </View>
              <Button title="Continue" onPress={() => setStep(1)} />
            </>
          ) : null}

          {step === 1 ? (
            <>
              <T v="title">What do you have right now?</T>
              <T muted>Enter the money currently in each account. Leave zero for accounts you do not use.</T>
              {!d ? (
                <Skeleton h={200} />
              ) : (
                d.data.accounts.map((a) => (
                  <NumberField
                    opsBar
                    key={a.row}
                    label={a.name}
                    value={open[a.row] ?? a.opening}
                    onChange={(n) => setOpen((o) => ({ ...o, [a.row]: n }))}
                  />
                ))
              )}
              <Button title="Continue" onPress={() => void saveBalances()} loading={busy} />
              <Button title="Skip for now" variant="ghost" onPress={() => setStep(2)} />
            </>
          ) : null}

          {step === 2 ? (
            <>
              <T v="title">Do you have a regular income?</T>
              <T muted>
                Salary, pension, pocket money or rent. FinTrack will show your next payday and plan around it.
              </T>
              <TextField
                label="What is it called?"
                value={sal.name}
                onChangeText={(v) => setSal({ ...sal, name: v })}
              />
              <NumberField
                opsBar
                label="Amount each time"
                value={sal.amount}
                onChange={(n) => setSal({ ...sal, amount: n })}
              />
              <SelectField
                label="How often?"
                value={sal.frequency}
                options={['Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly']}
                onChange={(v) => setSal({ ...sal, frequency: v })}
              />
              <DateField
                label="Next pay date"
                value={sal.date}
                onChange={(v) => setSal({ ...sal, date: v })}
              />
              <SelectField
                label="Paid into"
                value={sal.account}
                options={d?.data.accounts.map((a) => a.name) ?? []}
                onChange={(v) => setSal({ ...sal, account: v })}
              />
              <Button
                title={sal.amount > 0 ? 'Save and continue' : 'Continue'}
                onPress={() => void saveSalary()}
                loading={busy}
              />
              <Button title="Skip for now" variant="ghost" onPress={() => setStep(3)} />
            </>
          ) : null}

          {step === 3 ? (
            <>
              <View style={{ alignItems: 'center', gap: 12, paddingVertical: space.xl }}>
                <IconBadge name="check-circle-outline" color={c.income} size={84} />
                <T v="title">You are all set</T>
              </View>
              <Card style={{ gap: 10 }}>
                <T muted>
                  Tap the orange + button to add what you spend or earn. Use the search icon on any page to
                  find any feature fast.
                </T>
                <T muted>Turn on Alerts under More to get reminders for bills and low balances.</T>
              </Card>
              <Button big title="Start using FinTrack" onPress={done} />
            </>
          ) : null}
        </KScrollView>
      </KeyboardAvoid>
    </SafeAreaView>
  );
}
