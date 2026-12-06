import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AlertRule, describeTrigger, isScheduled, Trigger, TriggerKind } from '@/domain/alerts';
import { cancelAllAlerts, ensurePermission, runAlerts } from '@/services/alertRunner';
import { setBackgroundAlerts } from '@/services/backgroundAlerts';
import { useAlerts } from '@/state/alerts';
import { useDerived } from '@/state/derived';
import { useFormatPrefs } from '@/state/prefs';
import { money } from '@/lib/format';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { NumberField, Segmented, SelectField, SwitchRow, TextField } from '@/ui/fields';
import { Icon, IconBadge } from '@/ui/Icon';
import { Banner, Button, Card, Divider, Pill, Row, Screen, SectionTitle, T } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';
import { useToast } from '@/ui/toast';

const KINDS: { kind: TriggerKind; title: string; desc: string; icon: string; make: () => Trigger }[] = [
  {
    kind: 'balance_below',
    title: 'Balance goes below…',
    desc: 'Warn me before an account runs low',
    icon: 'wallet-outline',
    make: () => ({ kind: 'balance_below', account: '', amount: 1000 }),
  },
  {
    kind: 'balance_above',
    title: 'Balance goes above…',
    desc: 'Tell me when savings reach a level',
    icon: 'piggy-bank-outline',
    make: () => ({ kind: 'balance_above', account: '', amount: 100000 }),
  },
  {
    kind: 'budget_percent',
    title: 'Budget is almost used',
    desc: 'At a percentage of a category or overall budget',
    icon: 'chart-donut',
    make: () => ({ kind: 'budget_percent', category: '', percent: 0.8 }),
  },
  {
    kind: 'spend_over',
    title: 'Spending passes a limit',
    desc: 'In a day, week or month',
    icon: 'cash-minus',
    make: () => ({ kind: 'spend_over', category: '', amount: 5000, window: 'week' }),
  },
  {
    kind: 'large_transaction',
    title: 'Large expense recorded',
    desc: 'Any single expense above an amount',
    icon: 'alert-decagram-outline',
    make: () => ({ kind: 'large_transaction', amount: 10000 }),
  },
  {
    kind: 'savings_rate_below',
    title: 'Saving too little',
    desc: 'Savings rate below a target (after the 10th)',
    icon: 'percent-outline',
    make: () => ({ kind: 'savings_rate_below', percent: 0.1 }),
  },
  {
    kind: 'no_entry_days',
    title: 'Forgot to log',
    desc: 'No entries for some days',
    icon: 'pencil-off-outline',
    make: () => ({ kind: 'no_entry_days', days: 3 }),
  },
  {
    kind: 'goal_progress',
    title: 'Goal milestone',
    desc: 'When a savings goal reaches a percentage',
    icon: 'flag-checkered',
    make: () => ({ kind: 'goal_progress', percent: 0.5 }),
  },
  {
    kind: 'bill_due',
    title: 'Bill or subscription due',
    desc: 'Days before it is due',
    icon: 'calendar-alert',
    make: () => ({ kind: 'bill_due', daysBefore: 2 }),
  },
  {
    kind: 'loan_due',
    title: 'EMI due',
    desc: 'Days before the instalment',
    icon: 'bank-outline',
    make: () => ({ kind: 'loan_due', daysBefore: 3 }),
  },
  {
    kind: 'investment_maturity',
    title: 'Investment maturing',
    desc: 'Days before DPS / FDR matures',
    icon: 'sprout-outline',
    make: () => ({ kind: 'investment_maturity', daysBefore: 7 }),
  },
  {
    kind: 'daily_reminder',
    title: 'Daily reminder',
    desc: 'A nudge to record the day',
    icon: 'clock-outline',
    make: () => ({ kind: 'daily_reminder', hour: 20, minute: 0 }),
  },
  {
    kind: 'weekly_digest',
    title: 'Weekly summary',
    desc: 'A short recap once a week',
    icon: 'calendar-week',
    make: () => ({ kind: 'weekly_digest', weekday: 5, hour: 18 }),
  },
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const iconOf = (k: TriggerKind) => KINDS.find((x) => x.kind === k)!.icon;

function Editor({
  rule,
  onSave,
  onClose,
  onDelete,
}: {
  rule: AlertRule;
  onSave: (r: AlertRule) => void;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const { d } = useDerived();
  const f = useFormatPrefs();
  const [r, setR] = useState(rule);
  const t = r.trigger;
  const set = (patch: Partial<Trigger>) => setR({ ...r, trigger: { ...t, ...patch } as Trigger });
  const accs = ['All accounts (total)', ...(d?.data.accounts.map((a) => a.name) ?? [])];
  const cats = d?.data.categories.filter((c) => c.type === 'Expense').map((c) => c.name) ?? [];
  const fmt = (n: number) => money(n, { ...f, hideAmounts: false });
  const accVal = (v: string) => v || accs[0]!;
  return (
    <>
      <Card tint={undefined} style={{ gap: 6 }}>
        <T v="caption" muted>
          WHEN
        </T>
        <T v="headline">{describeTrigger(t, fmt)}</T>
        <T v="caption" muted>
          THEN
        </T>
        <T v="headline">Notify me</T>
      </Card>
      <TextField label="Name this alert" value={r.name} onChangeText={(v) => setR({ ...r, name: v })} />
      {t.kind === 'balance_below' || t.kind === 'balance_above' ? (
        <>
          <SelectField
            label="Account"
            value={accVal(t.account)}
            options={accs}
            onChange={(v) => set({ account: v === accs[0] ? '' : v })}
          />
          <NumberField label="Amount" value={t.amount} onChange={(n) => set({ amount: n })} />
        </>
      ) : null}
      {t.kind === 'budget_percent' ? (
        <>
          <SelectField
            label="Category"
            value={t.category || 'Overall budget'}
            options={['Overall budget', ...cats]}
            onChange={(v) => set({ category: v === 'Overall budget' ? '' : v })}
          />
          <NumberField
            label="Percent used"
            percent
            suffix="%"
            value={t.percent}
            onChange={(n) => set({ percent: n })}
          />
        </>
      ) : null}
      {t.kind === 'spend_over' ? (
        <>
          <SelectField
            label="Category"
            value={t.category || 'Any category'}
            options={['Any category', ...cats]}
            onChange={(v) => set({ category: v === 'Any category' ? '' : v })}
          />
          <NumberField label="Limit" value={t.amount} onChange={(n) => set({ amount: n })} />
          <Segmented
            options={['day', 'week', 'month'] as const}
            value={t.window}
            onChange={(v) => set({ window: v })}
          />
        </>
      ) : null}
      {t.kind === 'large_transaction' ? (
        <NumberField label="Amount or more" value={t.amount} onChange={(n) => set({ amount: n })} />
      ) : null}
      {t.kind === 'savings_rate_below' || t.kind === 'goal_progress' ? (
        <NumberField
          label={t.kind === 'goal_progress' ? 'Goal progress' : 'Savings rate'}
          percent
          suffix="%"
          value={t.percent}
          onChange={(n) => set({ percent: n })}
        />
      ) : null}
      {t.kind === 'no_entry_days' ? (
        <NumberField
          label="Days without an entry"
          value={t.days}
          onChange={(n) => set({ days: Math.max(1, Math.round(n)) })}
        />
      ) : null}
      {t.kind === 'bill_due' || t.kind === 'loan_due' || t.kind === 'investment_maturity' ? (
        <NumberField
          label="Days before (0 = on the day)"
          value={t.daysBefore}
          onChange={(n) => set({ daysBefore: Math.max(0, Math.round(n)) })}
        />
      ) : null}
      {t.kind === 'daily_reminder' ? (
        <>
          <SelectField
            label="Hour"
            value={String(t.hour)}
            options={Array.from({ length: 24 }, (_, i) => String(i))}
            onChange={(v) => set({ hour: Number(v) })}
          />
          <SelectField
            label="Minute"
            value={String(t.minute)}
            options={['0', '15', '30', '45']}
            onChange={(v) => set({ minute: Number(v) })}
          />
        </>
      ) : null}
      {t.kind === 'weekly_digest' ? (
        <>
          <SelectField
            label="Day"
            value={DAYS[t.weekday]!}
            options={DAYS}
            onChange={(v) => set({ weekday: DAYS.indexOf(v) })}
          />
          <SelectField
            label="Hour"
            value={String(t.hour)}
            options={Array.from({ length: 24 }, (_, i) => String(i))}
            onChange={(v) => set({ hour: Number(v) })}
          />
        </>
      ) : null}
      <Button
        title="Save alert"
        onPress={() => {
          onSave({ ...r, name: r.name.trim() || describeTrigger(t, fmt) });
          onClose();
        }}
      />
      {onDelete ? (
        <Button
          title="Delete alert"
          variant="ghost"
          onPress={() => {
            onDelete();
            onClose();
          }}
        />
      ) : null}
    </>
  );
}

export default function Alerts() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const a = useAlerts();
  const f = useFormatPrefs();
  const { d } = useDerived();
  const [edit, setEdit] = useState<{ rule: AlertRule; isNew: boolean } | null>(null);
  const [pick, setPick] = useState(false);
  const [denied, setDenied] = useState(false);
  const fmt = (n: number) => money(n, { ...f, hideAmounts: false });
  const toggleMaster = async (on: boolean) => {
    if (on) {
      const ok = await ensurePermission(true);
      if (!ok) {
        setDenied(true);
        return;
      }
      setDenied(false);
      a.seedStarters();
      a.setEnabled(true);
      await setBackgroundAlerts(true);
      if (d) void runAlerts(d, f);
    } else {
      a.setEnabled(false);
      await cancelAllAlerts();
      await setBackgroundAlerts(false);
    }
  };
  const test = async () => {
    if (await ensurePermission(true)) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'FinTrack alerts are working',
          body: 'You will see reminders like this on this phone.',
        },
        trigger: null,
      });
      toast('Test notification sent');
    } else setDenied(true);
  };
  const smart = a.rules.filter((r) => !isScheduled(r.trigger.kind));
  const timed = a.rules.filter((r) => isScheduled(r.trigger.kind));
  const list = (rules: AlertRule[]) => (
    <Card style={{ paddingVertical: 2 }}>
      {rules.map((r, i) => (
        <View key={r.id}>
          {i ? <Divider /> : null}
          <Row
            title={r.name}
            subtitle={describeTrigger(r.trigger, fmt)}
            left={
              <IconBadge name={iconOf(r.trigger.kind)} color={r.enabled ? c.accent : c.textMuted} size={40} />
            }
            onPress={() => setEdit({ rule: r, isNew: false })}
            right={
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: r.enabled }}
                accessibilityLabel={`${r.name} ${r.enabled ? 'on' : 'off'}`}
                onPress={() => a.toggle(r.id)}
                hitSlop={10}
              >
                <Pill label={r.enabled ? 'On' : 'Off'} tone={r.enabled ? 'good' : 'info'} />
              </Pressable>
            }
          />
        </View>
      ))}
    </Card>
  );
  return (
    <Screen
      title="Alerts & reminders"
      subtitle="Build your own rules"
      back={() => router.back()}
      action={<Button title="New" icon="plus" variant="soft" onPress={() => setPick(true)} />}
    >
      <Card>
        <SwitchRow
          label="Notifications"
          hint="Reminders and alerts on this phone. Nothing is sent to any server."
          value={a.enabled}
          onChange={(v) => void toggleMaster(v)}
        />
      </Card>
      {denied ? (
        <Banner
          tone="warn"
          title="Notifications are blocked"
          body="Allow notifications for FinTrack in your phone's Settings, Apps, FinTrack, Notifications, then switch this on again."
        />
      ) : null}
      {a.enabled ? (
        <Banner
          tone="info"
          title="How checking works"
          body="Rules are checked whenever data syncs, and about once an hour in the background when your phone allows it. Date-based reminders are scheduled ahead on your phone."
        />
      ) : null}
      {a.rules.length === 0 ? (
        <Card style={{ gap: 8 }}>
          <T v="headline">Start with the basics</T>
          <T muted>
            Turn notifications on to get ready-made reminders (bills, EMI, maturity, budget), then add your
            own rules like “tell me when Cash goes below ৳500”.
          </T>
        </Card>
      ) : null}
      {smart.length ? (
        <>
          <SectionTitle icon="bell-ring-outline">Smart alerts (when something happens)</SectionTitle>
          {list(smart)}
        </>
      ) : null}
      {timed.length ? (
        <>
          <SectionTitle icon="clock-outline">Reminders (on a date or time)</SectionTitle>
          {list(timed)}
        </>
      ) : null}
      {a.enabled ? (
        <Button
          title="Send a test notification"
          variant="soft"
          icon="bell-outline"
          onPress={() => void test()}
        />
      ) : null}
      <Sheet visible={pick} onClose={() => setPick(false)} title="What should trigger the alert?" tall>
        {KINDS.map((k) => (
          <Row
            key={k.kind}
            title={k.title}
            subtitle={k.desc}
            left={<IconBadge name={k.icon} color={c.accent} size={40} />}
            chevron
            onPress={() => {
              setPick(false);
              setEdit({
                rule: { id: `r-${Date.now()}`, name: '', enabled: true, trigger: k.make() },
                isNew: true,
              });
            }}
          />
        ))}
      </Sheet>
      <Sheet
        visible={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.isNew ? 'New alert' : 'Edit alert'}
        tall
      >
        {edit ? (
          <Editor
            key={edit.rule.id}
            rule={edit.rule}
            onClose={() => setEdit(null)}
            onSave={(r) => {
              a.upsert(r);
              if (d && a.enabled) void runAlerts(d, f);
            }}
            onDelete={edit.isNew ? undefined : () => a.remove(edit.rule.id)}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}
