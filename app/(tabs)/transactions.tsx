import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import { resolveCategory } from '@/domain/aggregate';
import { MonthNav, SyncBanner, TxRow } from '@/features/common';
import { typeIcon } from '@/domain/categoryMeta';
import { fmtDay } from '@/lib/format';
import { useTxActions } from '@/state/data';
import { useDerived, useUi } from '@/state/derived';
import { radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Amount, Button, Card, Chip, Divider, EmptyState, Screen, Skeleton, T } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';
import { Transaction, TxType } from '@/types';

const TYPES: (TxType | 'All')[] = ['All', 'Expense', 'Income', 'Transfer', 'Investment'];

/** How many days of transactions are drawn at a time. */
const PAGE_DAYS = 40;

export default function Transactions() {
  const { c } = useTheme();
  const router = useRouter();
  const { d, isLoading, refetch, isRefetching } = useDerived();
  const params = useLocalSearchParams<{ cat?: string; from?: string; to?: string }>();
  const ym = useUi((s) => s.ym);
  const { remove } = useTxActions();
  const [q, setQ] = useState('');
  const [type, setType] = useState<TxType | 'All'>('All');
  const [acc, setAcc] = useState('');
  const [sel, setSel] = useState<Transaction | null>(null);
  const ranged = !!params.from;

  const list = useMemo(() => {
    if (!d) return [] as Transaction[];
    const s = q.trim().toLowerCase();
    return d.txs.filter(
      (t) =>
        (ranged ? t.date >= params.from! && t.date <= (params.to ?? '9999') : t.date.startsWith(ym)) &&
        (type === 'All' || t.type === type) &&
        (!acc || t.account === acc || t.toAccount === acc) &&
        (!params.cat || resolveCategory(t, d.data.keywords) === params.cat) &&
        (!s ||
          `${t.note} ${t.account} ${t.category} ${resolveCategory(t, d.data.keywords)} ${t.amount}`
            .toLowerCase()
            .includes(s)),
    );
  }, [d, q, type, acc, ym, ranged, params.from, params.to, params.cat]);

  // Only a page of days is drawn at first, so a Sheet with thousands of entries stays smooth. "Show older" adds more.
  const [shownDays, setShownDays] = useState(PAGE_DAYS);
  const allGroups = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of list) (m.get(t.date) ?? m.set(t.date, []).get(t.date)!).push(t);
    return [...m.entries()];
  }, [list]);
  const groups = useMemo(() => allGroups.slice(0, shownDays), [allGroups, shownDays]);
  const dayTotal = (ts: Transaction[]) =>
    ts.reduce((s, t) => s + (t.type === 'Income' ? t.amount : t.type === 'Expense' ? -t.amount : 0), 0);
  if (isLoading || !d)
    return (
      <Screen title="Activity">
        <Skeleton />
        <Skeleton />
      </Screen>
    );
  const inc = list.filter((t) => t.type === 'Income').reduce((s, t) => s + t.amount, 0),
    exp = list.filter((t) => t.type === 'Expense').reduce((s, t) => s + t.amount, 0);

  return (
    <Screen
      title="Activity"
      subtitle={params.cat ? `Filtered: ${params.cat}` : undefined}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
      back={ranged ? () => router.setParams({ cat: undefined, from: undefined, to: undefined }) : undefined}
    >
      <SyncBanner />
      {!ranged ? <MonthNav /> : null}
      <TextInput
        accessibilityLabel="Search transactions"
        value={q}
        onChangeText={setQ}
        placeholder="Search notes, categories, amounts…"
        placeholderTextColor={c.textMuted}
        style={{
          backgroundColor: c.surfaceAlt,
          borderRadius: radius.lg,
          padding: space.lg,
          color: c.text,
          fontSize: 16,
        }}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TYPES.map((t) => (
          <Chip
            key={t}
            label={t}
            icon={t === 'All' ? 'filter-variant' : typeIcon(t)}
            selected={type === t}
            onPress={() => setType(t)}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="All accounts" selected={!acc} onPress={() => setAcc('')} />
        {d.data.accounts.map((a) => (
          <Chip
            key={a.row}
            label={a.name}
            selected={acc === a.name}
            onPress={() => setAcc(acc === a.name ? '' : a.name)}
          />
        ))}
      </View>
      <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <View>
          <T v="caption" muted>
            In
          </T>
          <Amount value={inc} tone="income" />
        </View>
        <View>
          <T v="caption" muted>
            Out
          </T>
          <Amount value={exp} tone="expense" />
        </View>
        <View>
          <T v="caption" muted>
            Count
          </T>
          <T v="headline">{list.length}</T>
        </View>
      </Card>
      {groups.length === 0 ? (
        <EmptyState icon="text-search" title="Nothing here" body="No transactions match these filters." />
      ) : (
        groups.map(([date, ts]) => (
          <View key={date} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
              <T v="caption" muted>
                {fmtDay(date)}
              </T>
              <Amount value={dayTotal(ts)} v="caption" tone="auto" opts={{ sign: true }} />
            </View>
            <Card style={{ paddingVertical: 4 }}>
              {ts.map((t, i) => (
                <View key={t.id || t.row}>
                  {i ? <Divider /> : null}
                  <TxRow
                    t={t}
                    rules={d.data.keywords}
                    onPress={() => router.push(`/add?id=${t.id}` as never)}
                    onLongPress={() => setSel(t)}
                  />
                </View>
              ))}
            </Card>
          </View>
        ))
      )}
      {allGroups.length > groups.length ? (
        <Button
          title={`Show older (${allGroups.length - groups.length} more days)`}
          variant="soft"
          icon="chevron-down"
          onPress={() => setShownDays((n) => n + PAGE_DAYS)}
        />
      ) : null}
      <Sheet visible={!!sel} onClose={() => setSel(null)} title={sel?.note || sel?.type}>
        <Button
          title="Edit"
          icon="pencil-outline"
          variant="soft"
          onPress={() => {
            const id = sel!.id;
            setSel(null);
            router.push(`/add?id=${id}` as never);
          }}
        />
        <Button
          title="Duplicate"
          icon="content-copy"
          variant="soft"
          onPress={() => {
            const id = sel!.id;
            setSel(null);
            router.push(`/add?dup=${id}` as never);
          }}
        />
        <Button
          title="Delete"
          icon="trash-can-outline"
          variant="danger"
          onPress={() => {
            const t = sel!;
            setSel(null);
            void remove({
              id: t.id,
              date: t.date,
              type: t.type,
              account: t.account,
              toAccount: t.toAccount,
              category: t.category,
              amount: t.amount,
              payment: t.payment,
              note: t.note,
            });
          }}
        />
      </Sheet>
    </Screen>
  );
}
