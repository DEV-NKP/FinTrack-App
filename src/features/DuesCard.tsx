import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import type { DueItem } from '@/domain/schedules';
import { useDueActions } from '@/hooks/useDueActions';
import { fmtDate, relativeDays } from '@/lib/format';
import { daysBetween } from '@/lib/dates';
import type { Derived } from '@/state/buildDerived';
import { useTheme } from '@/theme/useTheme';
import { IconBadge } from '@/ui/Icon';
import { Amount, Button, Card, Divider, SectionTitle, T } from '@/ui/primitives';

/** Button wording for each kind of payment. */
const DONE_LABEL: Record<DueItem['verb'], string> = { Pay: 'Paid', Receive: 'Received', Save: 'Saved' };

/** One due payment with its Paid / Skip buttons. */
export function DueRow({
  item,
  today,
  onPay,
  onSkip,
  busy,
}: {
  item: DueItem;
  today: string;
  onPay: () => void;
  onSkip: () => void;
  busy: boolean;
}) {
  const { c } = useTheme();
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
          color={item.kind === 'goal' ? c.income : item.verb === 'Receive' ? c.income : c.accent}
          size={40}
        />
        <View style={{ flex: 1 }}>
          <T v="headline" numberOfLines={1}>
            {item.name}
          </T>
          <T v="caption" muted numberOfLines={1}>
            {item.kind === 'goal' ? 'Goal saving' : item.verb === 'Receive' ? 'Expected income' : 'Bill'} ·{' '}
            {when}, {fmtDate(item.date)}
          </T>
        </View>
        <Amount value={item.verb === 'Receive' ? item.amount : -item.amount} v="headline" />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 2 }}>
          <Button
            title={DONE_LABEL[item.verb]}
            icon="check"
            onPress={onPay}
            loading={busy}
            style={{ minHeight: 44 }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Skip" variant="ghost" onPress={onSkip} style={{ minHeight: 44 }} />
        </View>
      </View>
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

/** Home card: payments waiting for you (goals, bills, subscriptions) and goals you just finished. */
export function DuesCard({ d, limit = 3 }: { d: Derived; limit?: number }) {
  const router = useRouter();
  const { c } = useTheme();
  const { pay, skip, celebrated, busy } = useDueActions();
  const dues = d.schedule.dues;
  const completed = d.schedule.completed;
  if (!dues.length && !completed.length) return null;

  const outgoing = dues.filter((x) => x.verb !== 'Receive').reduce((s, x) => s + x.amount, 0);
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
      {dues.length ? (
        <>
          <SectionTitle icon="clipboard-alert-outline">Due now</SectionTitle>
          <Card style={{ paddingVertical: 2 }}>
            {dues.slice(0, limit).map((item, i) => (
              <View key={item.id}>
                {i ? <Divider /> : null}
                <DueRow
                  item={item}
                  today={d.today}
                  busy={busy}
                  onPay={() => void pay([item])}
                  onSkip={() => void skip([item])}
                />
              </View>
            ))}
            <Divider />
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 10,
                gap: 8,
              }}
            >
              <T v="caption" color={c.textMuted} style={{ flex: 1 }}>
                {dues.length} due{outgoing > 0 ? ` · ${Math.round(outgoing).toLocaleString()} to pay` : ''}
              </T>
              {dues.length > limit ? (
                <Button
                  title={`See all ${dues.length}`}
                  variant="soft"
                  onPress={() => router.push('/dues' as never)}
                  style={{ minHeight: 40 }}
                />
              ) : null}
              {dues.length > 1 ? (
                <Button
                  title="Pay all"
                  variant="soft"
                  onPress={() => void pay(dues)}
                  loading={busy}
                  style={{ minHeight: 40 }}
                />
              ) : null}
            </View>
          </Card>
        </>
      ) : null}
    </View>
  );
}
