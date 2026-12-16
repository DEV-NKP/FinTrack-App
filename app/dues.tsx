import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { DueRow, GoalReached, PayoutDueRow } from '@/features/DuesCard';
import { fmtDate } from '@/lib/format';
import { useDueActions } from '@/hooks/useDueActions';
import { useDerived } from '@/state/derived';
import {
  Amount,
  Banner,
  Button,
  Card,
  Divider,
  EmptyState,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';

/** Everything waiting for you: due goal savings, bills, subscriptions and expected income, plus what is coming next. */
export default function Dues() {
  const router = useRouter();
  const { d, isLoading } = useDerived();
  const { pay, skip, celebrated, receivePayout, busy } = useDueActions();
  if (isLoading || !d)
    return (
      <Screen title="Due payments" back={() => router.back()}>
        <Skeleton />
      </Screen>
    );

  const { dues, upcoming, completed } = d.schedule;
  const soon = upcoming.filter(
    (x) => x.date <= new Date(Date.parse(d.today) + 30 * 86_400_000).toISOString().slice(0, 10),
  );
  const payTotal = dues.filter((x) => x.verb !== 'Receive').reduce((s, x) => s + x.amount, 0);

  return (
    <Screen title="Due payments" subtitle="Confirm when you have paid" back={() => router.back()}>
      {completed.map(({ goal, planKey }) => (
        <GoalReached
          key={planKey}
          name={goal.name}
          target={goal.target}
          onDone={() => void celebrated(planKey)}
        />
      ))}

      {dues.length || d.payoutDues.length ? (
        <>
          <SectionTitle icon="clipboard-alert-outline">Due now</SectionTitle>
          <Card style={{ paddingVertical: 2 }}>
            {d.payoutDues.map((due, i) => (
              <View key={`${due.key}-${due.maturity}`}>
                {i ? <Divider /> : null}
                <PayoutDueRow
                  due={due}
                  busy={busy}
                  onReceive={(a, date) => void receivePayout(due, a, date)}
                />
              </View>
            ))}
            {dues.map((item, i) => (
              <View key={item.id}>
                {i || d.payoutDues.length ? <Divider /> : null}
                <DueRow
                  item={item}
                  today={d.today}
                  busy={busy}
                  onPay={(a) => void pay([item], a)}
                  onSkip={() => void skip([item])}
                />
              </View>
            ))}
          </Card>
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T muted>To pay in total</T>
              <Amount value={payTotal} v="title" />
            </View>
            {dues.some((x) => !x.askAmount) ? (
              <Button
                title={`Mark the ${dues.filter((x) => !x.askAmount).length} fixed ones as done`}
                icon="check-all"
                onPress={() => void pay(dues.filter((x) => !x.askAmount))}
                loading={busy}
              />
            ) : null}
          </Card>
        </>
      ) : (
        <EmptyState
          icon="check-decagram-outline"
          title="Nothing is due"
          body="Goal savings, bills and subscriptions that need your confirmation show up here on their due date."
        />
      )}

      {soon.length ? (
        <>
          <SectionTitle icon="calendar-clock-outline">Coming in the next 30 days</SectionTitle>
          <Card style={{ paddingVertical: 4 }}>
            {soon.map((x, i) => (
              <View key={x.id}>
                {i ? <Divider /> : null}
                <Row
                  title={x.name}
                  subtitle={`${x.kind === 'goal' ? 'Goal saving' : x.kind === 'dps' ? 'DPS instalment' : 'Bill'} · ${fmtDate(x.date)}`}
                  right={<Amount value={x.verb === 'Receive' ? x.amount : -x.amount} v="headline" />}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Banner
        tone="info"
        title="Want a payment to appear here?"
        body="Open a goal or a recurring item and switch on Track payments. Turn off Ask me first to have them recorded automatically instead."
      />
    </Screen>
  );
}
