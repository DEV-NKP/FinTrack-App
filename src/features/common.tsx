import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { resolveCategory } from '@/domain/aggregate';
import { typeIcon } from '@/domain/categoryMeta';
import { isAutoId } from '@/domain/sources';
import { useOnline } from '@/hooks/useOnline';
import { useQueue } from '@/hooks/useQueue';
import { fmtDate, monthLabel, pct } from '@/lib/format';
import { shiftMonth, useDerived, useUi } from '@/state/derived';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Icon, IconBadge } from '@/ui/Icon';
import { Amount, Banner, Card, IconButton, Row, T } from '@/ui/primitives';
import { KeywordRule, Transaction } from '@/types';
import { useCatStyle } from './catstyle';

export function MonthNav() {
  const ym = useUi((s) => s.ym);
  const setYm = useUi((s) => s.setYm);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <IconButton icon="chevron-left" label="Previous month" onPress={() => setYm(shiftMonth(ym, -1))} />
      <T v="headline">{monthLabel(ym)}</T>
      <IconButton icon="chevron-right" label="Next month" onPress={() => setYm(shiftMonth(ym, 1))} />
    </View>
  );
}

export function Kpi({
  label,
  value,
  tone,
  sub,
  icon,
}: {
  label: string;
  value: number;
  tone?: 'income' | 'expense';
  sub?: string;
  icon?: string;
}) {
  const { c } = useTheme();
  return (
    <Card style={{ flex: 1, minWidth: '47%', gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {icon ? (
          <Icon
            name={icon}
            size={16}
            color={tone === 'income' ? c.income : tone === 'expense' ? c.expense : c.textMuted}
          />
        ) : null}
        <T v="caption" muted>
          {label}
        </T>
      </View>
      <Amount value={value} v="title" tone={tone} opts={{ compact: Math.abs(value) >= 1e6 }} />
      {sub ? (
        <T v="caption" muted>
          {sub}
        </T>
      ) : null}
    </Card>
  );
}

export function TxRow({
  t,
  rules,
  onPress,
  onLongPress,
}: {
  t: Transaction;
  rules: KeywordRule[];
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const { c } = useTheme();
  const cs = useCatStyle();
  const cat = resolveCategory(t, rules);
  const color = t.type === 'Transfer' ? c.info : t.type === 'Investment' ? c.invest : cs.color(cat);
  const icon =
    t.type === 'Transfer' ? 'swap-horizontal' : t.type === 'Investment' ? 'sprout-outline' : cs.icon(cat);
  const sign = t.type === 'Income' ? 1 : t.type === 'Expense' ? -1 : 0;
  return (
    <Row
      onPress={onPress}
      onLongPress={onLongPress}
      left={<IconBadge name={icon} color={color} />}
      title={t.note || cat}
      subtitle={
        t.type === 'Transfer'
          ? `${t.account} to ${t.toAccount}`
          : `${cat} · ${t.account}${t.payment && t.payment !== t.account ? ` · ${t.payment}` : ''}`
      }
      right={
        <Amount
          value={sign * t.amount}
          opts={{ sign: sign > 0 }}
          tone={t.type === 'Income' ? 'income' : undefined}
          color={t.type === 'Investment' ? c.invest : t.type === 'Transfer' ? c.info : undefined}
        />
      }
      rightSub={`${t.date ? fmtDate(t.date).slice(0, -5) : ''}${isAutoId(t.id) ? ' · Auto' : ''}`}
    />
  );
}

export function useGo() {
  const r = useRouter();
  return (p: string) => r.push(p as never);
}

export function AlertChip({
  label,
  count,
  to,
  icon = 'bell-alert-outline',
}: {
  label: string;
  count: number;
  to: string;
  icon?: string;
}) {
  const { c } = useTheme();
  const go = useGo();
  if (!count) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${count} ${label}`}
      onPress={() => go(to)}
      style={{
        backgroundColor: c.accent + '26',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 9,
        flexDirection: 'row',
        gap: 6,
        alignItems: 'center',
      }}
    >
      <Icon name={icon} size={16} color={c.accent} />
      <T v="caption" color={c.accent}>
        {count}
      </T>
      <T v="caption">{label}</T>
    </Pressable>
  );
}

/** Shows offline state, waiting changes and conflicts wherever it matters. */
export function SyncBanner() {
  const online = useOnline();
  const q = useQueue();
  const go = useGo();
  if (q.conflicts.length)
    return (
      <Banner
        tone="warn"
        title={`${q.conflicts.length} change${q.conflicts.length > 1 ? 's' : ''} need your review`}
        body="Something was edited in the Sheet and on this phone at the same time."
        action={
          <Pressable onPress={() => go('/sync')}>
            <T v="headline" color="#FF7A2F">
              Review now
            </T>
          </Pressable>
        }
      />
    );
  if (!online)
    return (
      <Banner
        tone="info"
        title="You are offline"
        body={
          q.pending.length
            ? `${q.pending.length} change${q.pending.length > 1 ? 's' : ''} saved on this phone. They will sync automatically.`
            : 'You can keep adding transactions; they will sync when you are back online.'
        }
      />
    );
  if (q.pending.length)
    return (
      <Banner tone="info" title={`Syncing ${q.pending.length} change${q.pending.length > 1 ? 's' : ''}…`} />
    );
  return null;
}
export const SpaceY = ({ n = space.lg }: { n?: number }) => <View style={{ height: n }} />;
export { pct, useDerived, typeIcon };
