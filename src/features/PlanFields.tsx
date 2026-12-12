import { useRouter } from 'expo-router';
import React from 'react';
import { parseAutoId } from '@/domain/sources';
import { byDateAmount } from '@/domain/schedules';
import { fmtDate, money } from '@/lib/format';
import { useFormatPrefs } from '@/state/prefs';
import { AccountDef, SchedulePlan, Transaction } from '@/types';
import { DateField, NumberField, SelectField, SwitchRow } from '@/ui/fields';
import { Button, Card, T } from '@/ui/primitives';

const JUST_SET_ASIDE = 'Just set it aside';
const MODES: ['monthly' | 'byDate', string][] = [
  ['monthly', 'A fixed amount every month'],
  ['byDate', 'Reach the target by the target date'],
];

/** "Ask me first" and "Notify me" switches, shared by goals and bills. */
function ConfirmFields({
  plan,
  onChange,
  noun,
}: {
  plan: SchedulePlan;
  onChange: (p: SchedulePlan) => void;
  noun: string;
}) {
  return (
    <>
      <SwitchRow
        label="Ask me before recording each payment"
        hint={
          plan.confirm
            ? `Each ${noun} shows as due, with a Paid button, until you confirm. Missed months stay due.`
            : `Off: each ${noun} is recorded automatically on its date. No reminder or confirmation.`
        }
        value={plan.confirm}
        onChange={(v) => onChange({ ...plan, confirm: v })}
      />
      {plan.confirm ? (
        <SwitchRow
          label="Notify me when it is due"
          hint="A phone notification, and a reminder on the morning of the due date"
          value={plan.notify}
          onChange={(v) => onChange({ ...plan, notify: v })}
        />
      ) : null}
    </>
  );
}

/** Goal form section: how and when to save towards the goal. */
export function GoalPlanFields({
  on,
  onToggle,
  plan,
  onChange,
  goal,
  accounts,
}: {
  on: boolean;
  onToggle: (v: boolean) => void;
  plan: SchedulePlan;
  onChange: (p: SchedulePlan) => void;
  goal: { target: number; saved: number; targetDate: string };
  accounts: AccountDef[];
}) {
  const fmt = useFormatPrefs();
  const names = accounts.map((a) => a.name);
  const perMonth = byDateAmount(goal.target, goal.saved, plan.startFrom, goal.targetDate);
  return (
    <Card style={{ gap: 10 }}>
      <T v="headline">Payments for this goal</T>
      <SwitchRow
        label="Save towards this goal with payments"
        hint="You get a due payment each month, and the money is recorded as a transaction when you confirm"
        value={on}
        onChange={onToggle}
      />
      {on ? (
        <>
          <SelectField
            label="How do you want to save?"
            value={MODES.find((m) => m[0] === plan.mode)![1]}
            options={MODES.map((m) => m[1])}
            onChange={(v) => onChange({ ...plan, mode: MODES.find((m) => m[1] === v)?.[0] ?? 'monthly' })}
          />
          {plan.mode === 'monthly' ? (
            <NumberField
              opsBar
              label="Amount each month"
              value={plan.amount}
              onChange={(n) => onChange({ ...plan, amount: n })}
            />
          ) : goal.targetDate ? (
            <T muted>
              {money(perMonth, { ...fmt, hideAmounts: false, decimals: 0 })} each month until{' '}
              {fmtDate(goal.targetDate)}
            </T>
          ) : (
            <T color="#E5484D">Set a target date above, then the monthly amount is worked out for you.</T>
          )}
          <DateField
            label="First payment date"
            value={plan.startFrom}
            onChange={(s) => onChange({ ...plan, startFrom: s })}
          />
          <SelectField
            label="Pay from"
            value={plan.account}
            options={names}
            onChange={(v) => onChange({ ...plan, account: v })}
          />
          <SelectField
            label="Save into"
            value={plan.toAccount || JUST_SET_ASIDE}
            options={[JUST_SET_ASIDE, ...names.filter((n) => n !== plan.account)]}
            onChange={(v) => onChange({ ...plan, toAccount: v === JUST_SET_ASIDE ? '' : v })}
          />
          <T v="caption" muted>
            Pick a savings account so your net worth stays exact. "Just set it aside" records the money as an
            investment entry.
          </T>
          <ConfirmFields plan={plan} onChange={onChange} noun="payment" />
        </>
      ) : null}
    </Card>
  );
}

/** Recurring item form section: track payments of a bill, subscription or salary. */
export function BillPlanFields({
  on,
  onToggle,
  plan,
  onChange,
  isIncome,
}: {
  on: boolean;
  onToggle: (v: boolean) => void;
  plan: SchedulePlan;
  onChange: (p: SchedulePlan) => void;
  isIncome: boolean;
}) {
  return (
    <Card style={{ gap: 10 }}>
      <T v="headline">{isIncome ? 'Receiving this income' : 'Paying this bill'}</T>
      <SwitchRow
        label="Track payments"
        hint={`From today on, each date becomes a ${isIncome ? 'received' : 'paid'} transaction. Nothing is added for dates before today.`}
        value={on}
        onChange={onToggle}
      />
      {on ? (
        <>
          <ConfirmFields plan={plan} onChange={onChange} noun={isIncome ? 'income' : 'payment'} />
          {plan.confirm ? (
            <SwitchRow
              label="The amount is different each time"
              hint={`When you confirm, you type the real amount and the day ${isIncome ? 'you got it' : 'you paid'} (salary, interest, utility bills)`}
              value={plan.askAmount ?? isIncome}
              onChange={(v) => onChange({ ...plan, askAmount: v })}
            />
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

/** Button that opens the list of automatic transactions made by one source (FDR, goal, bill...). */
export function AutoEntriesButton({
  sourceId,
  name,
  transactions,
}: {
  sourceId: string;
  name: string;
  transactions: Transaction[];
}) {
  const router = useRouter();
  const count = transactions.filter((t) => parseAutoId(t.id)?.sourceId === sourceId).length;
  return (
    <Button
      title={`Automatic transactions (${count})`}
      icon="format-list-bulleted"
      variant="soft"
      onPress={() =>
        router.push({ pathname: '/auto-entries', params: { source: sourceId, title: name } } as never)
      }
    />
  );
}
