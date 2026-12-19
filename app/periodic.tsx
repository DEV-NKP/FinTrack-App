import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { fmtDate, money, relativeDays } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { useFormatPrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { IconBadge } from '@/ui/Icon';
import { useCatStyle } from '@/features/catstyle';
import {
  Amount,
  Button,
  Card,
  EmptyState,
  Pill,
  ProgressBar,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';

export default function Periodic() {
  const { c } = useTheme();
  const cs = useCatStyle();
  const router = useRouter();
  const f = useFormatPrefs();
  const { d, isLoading } = useDerived();
  const go = (p: string) => router.push(p as never);
  if (isLoading || !d)
    return (
      <Screen title="Periodic & regular costs" back={() => router.back()}>
        <Skeleton />
      </Screen>
    );
  const periodic = d.recurring
    .filter((r) => r.setAsideNow !== null && r.type === 'Expense')
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  const regular = d.recurring.filter((r) => r.setAsideNow === null && r.type === 'Expense');
  const savings = d.data.accounts.find((a) => /saving/i.test(a.name))?.name ?? '';
  const park = (name: string, amount: number, from: string) =>
    go(
      `/add?type=Transfer&amount=${Math.round(amount)}&note=${encodeURIComponent(`Set aside: ${name}`)}&account=${encodeURIComponent(from)}&toAccount=${encodeURIComponent(savings)}`,
    );
  const from = d.data.accounts.find((a) => a.name !== savings)?.name ?? '';
  return (
    <Screen
      title="Periodic & regular costs"
      subtitle="Bank charges, insurance, commute…"
      back={() => router.back()}
      action={<Button title="Add" icon="plus" onPress={() => go('/entity/recurring')} />}
    >
      <Card tint={undefined} style={{ gap: 4 }}>
        <T v="caption" muted>
          SHOULD ALREADY BE SET ASIDE TODAY
        </T>
        <Amount value={d.sinking} v="display" />
        <T v="caption" muted>
          If you save evenly toward each quarterly / half-yearly / yearly charge, this is what should be
          parked by now. Keep it in a separate savings account{savings ? ` (${savings})` : ''}.
        </T>
      </Card>
      <SectionTitle>Quarterly · half-yearly · yearly</SectionTitle>
      {periodic.length === 0 ? (
        <EmptyState
          title="Nothing periodic yet"
          body="Add e.g. 'Card annual fee' (Yearly) or 'Account maintenance fee' (Quarterly) with category Bank Charges & Fees."
        />
      ) : (
        periodic.map((r) => {
          const funded = r.amount ? Math.min(1, (r.setAsideNow ?? 0) / r.amount) : 0;
          return (
            <Card key={r.row} style={{ gap: 8 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <IconBadge
                  name={cs.icon(r.category || r.name)}
                  color={cs.color(r.category || r.name)}
                  size={42}
                  round={false}
                />
                <View style={{ flex: 1 }}>
                  <T v="headline">{r.name}</T>
                  <T v="caption" muted>
                    {r.frequency} · {r.category || 'No category'}
                  </T>
                </View>
                <Amount value={r.amount} v="headline" />
              </View>
              <ProgressBar value={funded} color={c.invest} />
              <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}
              >
                <T v="caption" muted>
                  Due {fmtDate(r.nextDue)} ({relativeDays(r.daysUntil)})
                </T>
                <T v="caption" muted>
                  Save {money(r.monthlyEq, f)} / month
                </T>
                <T v="caption">Hold {money(r.setAsideNow ?? 0, f)} now</T>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Button
                  title="Park money"
                  icon="bank-transfer"
                  variant="soft"
                  style={{ flexGrow: 1, flexBasis: 120 }}
                  disabled={!savings}
                  onPress={() => park(r.name, r.setAsideNow ?? r.monthlyEq, from)}
                />
                <Button
                  title="Log payment"
                  icon="cash-minus"
                  variant="soft"
                  style={{ flexGrow: 1, flexBasis: 120 }}
                  onPress={() =>
                    go(
                      `/add?type=Expense&amount=${r.amount}&note=${encodeURIComponent(r.name)}&account=${encodeURIComponent(r.account)}&category=${encodeURIComponent(r.category)}`,
                    )
                  }
                />
              </View>
              {r.status !== 'Upcoming' ? <Pill label={r.status} tone="warn" /> : null}
            </Card>
          );
        })
      )}
      <SectionTitle>Regular repeated costs</SectionTitle>
      {regular.length === 0 ? (
        <T muted>Weekly/monthly items (commute pass, subscriptions) appear here for one-tap logging.</T>
      ) : (
        regular.map((r) => (
          <Card key={r.row} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T v="headline">{r.name}</T>
              <T v="caption" muted>
                {r.frequency} · next {fmtDate(r.nextDue)} · ≈ {money(r.monthlyEq, f)}/month
              </T>
            </View>
            <Button
              title="Log"
              icon="plus"
              variant="soft"
              onPress={() =>
                go(
                  `/add?type=Expense&amount=${r.amount}&note=${encodeURIComponent(r.name)}&account=${encodeURIComponent(r.account)}&category=${encodeURIComponent(r.category)}`,
                )
              }
            />
          </Card>
        ))
      )}
      {!savings ? (
        <T v="caption" muted>
          Tip: name a savings account with the word "saving" (e.g. "Bank – Savings") to enable one-tap Park
          money.
        </T>
      ) : null}
    </Screen>
  );
}
