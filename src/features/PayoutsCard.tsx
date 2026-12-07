import React from 'react';
import { Pressable, View } from 'react-native';
import { fmtDate, relativeDays } from '@/lib/format';
import { daysBetween } from '@/lib/dates';
import type { Derived } from '@/state/buildDerived';
import { useTheme } from '@/theme/useTheme';
import { IconBadge } from '@/ui/Icon';
import { Amount, Card, Divider, SectionTitle, T } from '@/ui/primitives';
import { useGo } from './common';

/** Payout ids look like `auto:mat:<investment>:<date>:<part>`; the first four parts identify one payout. */
const payoutGroup = (id: string): string => id.split(':').slice(0, 4).join(':');

/**
 * Home card for investment money: what is due this month, and what the app already put into the bank.
 * Shows nothing when there is nothing to say.
 */
export function PayoutsCard({ d }: { d: Derived }) {
  const { c } = useTheme();
  const go = useGo();

  // Money the app already moved (principal + interest of each payout added together).
  const received = new Map<
    string,
    { title: string; date: string; bank: string; total: number; editId: string }
  >();
  for (const t of d.received) {
    if (t.type === 'Investment' && t.amount > 0) continue; // money re-invested, not received
    const key = payoutGroup(t.id);
    const row = received.get(key) ?? {
      title: t.note.split(' matured')[0]!.split(' closed')[0]!,
      date: t.date,
      bank: t.account,
      total: 0,
      editId: t.id,
    };
    row.total += t.type === 'Income' ? t.amount : -t.amount; // principal comes back as a negative Investment entry
    if (t.type === 'Income') row.editId = t.id;
    received.set(key, row);
  }
  const due = d.payouts.filter((p) => p.toBank > 0 || p.renews);
  const dueTotal = due.filter((p) => p.linked).reduce((s, p) => s + p.toBank, 0);
  if (!received.size && !due.length) return null;

  return (
    <View style={{ gap: 8 }}>
      <SectionTitle icon="bank-transfer-in">Investment payouts</SectionTitle>
      <Card style={{ gap: 4, paddingVertical: 8 }}>
        {[...received.values()].map((r, i) => (
          <View key={r.editId}>
            {i ? <Divider /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${r.title}, edit amount`}
              onPress={() => go(`/add?id=${r.editId}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}
            >
              <IconBadge name="check-decagram-outline" color={c.income} size={40} />
              <View style={{ flex: 1 }}>
                <T v="headline" numberOfLines={1}>
                  {r.title}
                </T>
                <T v="caption" muted>
                  Added to {r.bank} on {fmtDate(r.date)}. Estimate: tap to match your bank.
                </T>
              </View>
              <Amount value={r.total} v="headline" tone="income" />
            </Pressable>
          </View>
        ))}
        {received.size && due.length ? <Divider /> : null}
        {due.map((p, i) => {
          const days = daysBetween(d.today, p.date);
          return (
            <View key={`${p.name}-${p.date}`}>
              {i ? <Divider /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                <IconBadge name="sprout-outline" color={c.invest} size={40} />
                <View style={{ flex: 1 }}>
                  <T v="headline" numberOfLines={1}>
                    {p.type} {p.name}
                  </T>
                  <T v="caption" muted>
                    {days <= 0 ? 'Due now' : `Matures ${relativeDays(days)}, ${fmtDate(p.date)}`}
                    {p.linked
                      ? ` · ${p.renews ? 'renews automatically' : `to ${p.bank}`}`
                      : ' · link a bank to receive it automatically'}
                  </T>
                </View>
                <View style={{ flexShrink: 0 }}>
                  <Amount value={p.toBank} v="headline" tone="income" opts={{ compact: true }} />
                </View>
              </View>
            </View>
          );
        })}
        {dueTotal > 0 ? (
          <>
            <Divider />
            {/* The label may wrap onto two lines; the amount never leaves the card. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 6 }}>
              <T muted style={{ flex: 1, flexShrink: 1 }}>
                Coming to your bank this month (after tax, estimate)
              </T>
              <View style={{ flexShrink: 0 }}>
                <Amount value={dueTotal} v="headline" tone="income" opts={{ compact: true }} />
              </View>
            </View>
          </>
        ) : null}
      </Card>
    </View>
  );
}
