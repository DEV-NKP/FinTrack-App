import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import type { PayoutDue } from '@/domain/investmentLinks';
import type { DueItem } from '@/domain/schedules';
import { useDueActions } from '@/hooks/useDueActions';
import { daysBetween, todayIso } from '@/lib/dates';
import { fmtDate, money, relativeDays } from '@/lib/format';
import type { Derived } from '@/state/buildDerived';
import { useFormatPrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { DateField, NumberField } from '@/ui/fields';
import { IconBadge } from '@/ui/Icon';
import { Amount, Button, Card, Divider, SectionTitle, T } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';

/** Button wording for each kind of payment. */
const DONE_LABEL: Record<DueItem['verb'], string> = { Pay: 'Paid', Receive: 'Received', Save: 'Saved' };
const QUESTION: Record<DueItem['verb'], string> = {
  Pay: 'How much did you pay?',
  Receive: 'How much did you receive?',
  Save: 'How much did you save?',
};

/** What the user types when confirming: the real amount and the day it happened. */
export interface Actual {
  amount: number;
  date: string;
}

/** Pop-up that asks for the real amount and date (salary, interest and bills are rarely the same every time). */
function AmountSheet({
  visible,
  title,
  label,
  expected,
  dateLabel,
  help,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  label: string;
  expected: number;
  dateLabel: string;
  help?: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (a: Actual) => void;
}) {
  const fmt = useFormatPrefs();
  const [amount, setAmount] = useState(expected);
  const [date, setDate] = useState(todayIso());
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <NumberField opsBar label={label} value={amount} onChange={setAmount} />
      <T v="caption" muted>
        Expected {money(expected, { ...fmt, hideAmounts: false, decimals: 2 })}. Change it if the real amount
        is different.
      </T>
      <DateField label={dateLabel} value={date} onChange={setDate} />
      {help ? (
        <T v="caption" muted>
          {help}
        </T>
      ) : null}
      <Button
        title="Confirm"
        icon="check"
        loading={busy}
        disabled={!(amount !== 0)}
        onPress={() => onConfirm({ amount, date })}
      />
      <Button title="Cancel" variant="ghost" onPress={onClose} />
    </Sheet>
  );
}

/** One due payment with its Paid / Skip buttons. Payments whose amount changes ask for the amount first. */
export function DueRow({
  item,
  today,
  onPay,
  onSkip,
  busy,
}: {
  item: DueItem;
  today: string;
  onPay: (actual?: Actual) => void;
  onSkip: () => void;
  busy: boolean;
}) {
  const { c } = useTheme();
  const [asking, setAsking] = useState(false);
  const days = daysBetween(today, item.date);
  const when = days === 0 ? 'Due today' : `Due ${relativeDays(days)}`;
  return (
    <View style={{ gap: 8, paddingVertical: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBadge
          name={
            item.kind === 'goal'
              ? 'flag-checkered'
              : item.verb === 'Receive'
                ? 'cash-plus'
                : 'calendar-sync-outline'
          }
          color={item.kind === 'goal' || item.verb === 'Receive' ? c.income : c.accent}
          size={40}
        />
        <View style={{ flex: 1 }}>
          <T v="headline" numberOfLines={1}>
            {item.name}
          </T>
          <T v="caption" muted numberOfLines={2}>
            {item.kind === 'goal'
              ? 'Goal saving'
              : item.kind === 'dps'
                ? 'DPS instalment'
                : item.verb === 'Receive'
                  ? 'Expected income'
                  : 'Bill'}{' '}
            · {when}, {fmtDate(item.date)}
          </T>
        </View>
        <Amount value={item.verb === 'Receive' ? item.amount : -item.amount} v="headline" />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 2 }}>
          <Button
            title={DONE_LABEL[item.verb]}
            icon="check"
            onPress={() => (item.askAmount ? setAsking(true) : onPay())}
            loading={busy && !asking}
            style={{ minHeight: 44 }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Skip" variant="ghost" onPress={onSkip} style={{ minHeight: 44 }} />
        </View>
      </View>
      {asking ? (
        <AmountSheet
          visible
          title={`${item.name}`}
          label={QUESTION[item.verb]}
          expected={item.amount}
          dateLabel={item.verb === 'Receive' ? 'Received on' : 'Paid on'}
          help={`It stays due until you confirm, so you can do it on any day. This was due on ${fmtDate(item.date)}.`}
          busy={busy}
          onClose={() => setAsking(false)}
          onConfirm={(a) => {
            setAsking(false);
            onPay(a);
          }}
        />
      ) : null}
    </View>
  );
}

/** A matured FDR / DPS waiting for "Received": type what the bank actually paid (tax and fees change it). */
export function PayoutDueRow({
  due,
  busy,
  onReceive,
}: {
  due: PayoutDue;
  busy: boolean;
  onReceive: (amount: number, date: string) => void;
}) {
  const { c } = useTheme();
  const [asking, setAsking] = useState(false);
  const expected = due.renews ? due.interestNet : due.expectedCash;
  return (
    <View style={{ gap: 8, paddingVertical: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBadge name="bank-transfer-in" color={c.income} size={40} />
        <View style={{ flex: 1 }}>
          <T v="headline" numberOfLines={1}>
            {due.label}
          </T>
          <T v="caption" muted numberOfLines={2}>
            Matured {fmtDate(due.maturity)} · {due.renews ? 'interest' : 'payout'} to {due.bank}
          </T>
        </View>
        <Amount value={expected} v="headline" tone="income" />
      </View>
      <Button
        title="Received"
        icon="check"
        onPress={() => setAsking(true)}
        loading={busy && !asking}
        style={{ minHeight: 44 }}
      />
      {asking ? (
        <AmountSheet
          visible
          title={due.label}
          label={due.renews ? 'Interest you received' : `Amount paid into ${due.bank}`}
          expected={expected}
          dateLabel="Received on"
          help={
            due.renews
              ? 'The investment renews after you confirm.'
              : due.principalBack > 0
                ? 'Include your principal. The part above your principal is recorded as interest, and the investment is then closed.'
                : 'The investment is closed after you confirm.'
          }
          busy={busy}
          onClose={() => setAsking(false)}
          onConfirm={(a) => {
            setAsking(false);
            onReceive(a.amount, a.date);
          }}
        />
      ) : null}
    </View>
  );
}

/** "Goal reached" message with a Great! button. */
export function GoalReached({ name, target, onDone }: { name: string; target: number; onDone: () => void }) {
  const { c } = useTheme();
  return (
    <Card style={{ gap: 10, borderColor: c.income }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBadge name="trophy-outline" color={c.income} size={44} />
        <View style={{ flex: 1 }}>
          <T v="headline">Goal reached!</T>
          <T muted>
            Congratulations, you saved <Amount value={target} v="body" /> for {name}.
          </T>
        </View>
      </View>
      <Button title="Great!" variant="soft" onPress={onDone} />
    </Card>
  );
}

/** Home card: payments waiting for you (goals, bills, subscriptions, matured investments) and goals you just finished. */
export function DuesCard({ d, limit = 3 }: { d: Derived; limit?: number }) {
  const router = useRouter();
  const { c } = useTheme();
  const { pay, skip, celebrated, receivePayout, busy } = useDueActions();
  const dues = d.schedule.dues;
  const payouts = d.payoutDues;
  const completed = d.schedule.completed;
  if (!dues.length && !payouts.length && !completed.length) return null;

  const total = dues.length + payouts.length;
  // "Mark all" only covers payments whose amount is fixed; the ones that ask for an amount are confirmed one by one.
  const bulk = dues.filter((x) => !x.askAmount);
  const outgoing = dues.filter((x) => x.verb !== 'Receive').reduce((s, x) => s + x.amount, 0);
  const shownPayouts = payouts.slice(0, limit);
  const shownDues = dues.slice(0, Math.max(0, limit - shownPayouts.length));
  return (
    <View style={{ gap: 8 }}>
      {completed.map(({ goal, planKey }) => (
        <GoalReached
          key={planKey}
          name={goal.name}
          target={goal.target}
          onDone={() => void celebrated(planKey)}
        />
      ))}
      {total ? (
        <>
          <SectionTitle icon="clipboard-alert-outline">Due now</SectionTitle>
          <Card style={{ paddingVertical: 2 }}>
            {shownPayouts.map((due, i) => (
              <View key={`${due.key}-${due.maturity}`}>
                {i ? <Divider /> : null}
                <PayoutDueRow
                  due={due}
                  busy={busy}
                  onReceive={(a, date) => void receivePayout(due, a, date)}
                />
              </View>
            ))}
            {shownDues.map((item, i) => (
              <View key={item.id}>
                {i || shownPayouts.length ? <Divider /> : null}
                <DueRow
                  item={item}
                  today={d.today}
                  busy={busy}
                  onPay={(a) => void pay([item], a)}
                  onSkip={() => void skip([item])}
                />
              </View>
            ))}
            <Divider />
            {/* Text on its own line, buttons wrap underneath: nothing can be squeezed or pushed out of the card. */}
            <View style={{ gap: 8, paddingVertical: 10 }}>
              <T v="caption" color={c.textMuted}>
                {total} due{outgoing > 0 ? ` · ${Math.round(outgoing).toLocaleString()} to pay` : ''}
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {total > limit ? (
                  <Button
                    title={`See all ${total}`}
                    variant="soft"
                    onPress={() => router.push('/dues' as never)}
                    style={{ minHeight: 40, paddingHorizontal: 16 }}
                  />
                ) : null}
                {bulk.length > 1 ? (
                  <Button
                    title="Mark fixed ones done"
                    variant="soft"
                    onPress={() => void pay(bulk)}
                    loading={busy}
                    style={{ minHeight: 40, paddingHorizontal: 16 }}
                  />
                ) : null}
              </View>
            </View>
          </Card>
        </>
      ) : null}
    </View>
  );
}
