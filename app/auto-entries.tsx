import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { sourceOf, linkKey } from '@/domain/investmentLinks';
import { goalKey, billKey } from '@/domain/schedules';
import { parseAutoId } from '@/domain/sources';
import { TxRow } from '@/features/common';
import { useDerived } from '@/state/derived';
import { useTxActions } from '@/state/data';
import { useTheme } from '@/theme/useTheme';
import { Transaction } from '@/types';
import {
  Banner,
  Button,
  Card,
  Divider,
  EmptyState,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';

interface Group {
  sourceId: string;
  title: string;
  known: boolean;
  txs: Transaction[];
}

/**
 * Every transaction the app created by itself (DPS instalments, FDR payouts, goal savings, bills), grouped by the FDR / DPS /
 * goal / bill that made it. Open one to edit it, delete one, or clear a whole source. Deleted entries are never re-created.
 * With `?source=` it shows just one source (the "Automatic transactions" button on an FDR, goal or bill).
 */
export default function AutoEntries() {
  const { source, title } = useLocalSearchParams<{ source?: string; title?: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const { d, isLoading } = useDerived();
  const { remove } = useTxActions();
  const [confirm, setConfirm] = useState<Group | null>(null);
  const [busy, setBusy] = useState(false);

  const groups = useMemo<Group[]>(() => {
    if (!d) return [];
    // Which source id belongs to which investment, goal or bill.
    const names = new Map<string, string>();
    for (const inv of d.data.investments) {
      const key = linkKey(inv);
      const link = d.links[key];
      if (link) names.set(sourceOf(link, key), `${inv.type} ${inv.name}`);
    }
    for (const g of d.data.goals) {
      const p = d.plans[goalKey(g.name)];
      if (p) names.set(p.sourceId, `Goal: ${g.name}`);
    }
    for (const r of d.data.recurring) {
      const p = d.plans[billKey(r.name)];
      if (p) names.set(p.sourceId, r.name);
    }

    const bySource = new Map<string, Group>();
    for (const t of d.txs) {
      const parsed = parseAutoId(t.id);
      if (!parsed || (source && parsed.sourceId !== source)) continue;
      const known = names.has(parsed.sourceId);
      const g = bySource.get(parsed.sourceId) ?? {
        sourceId: parsed.sourceId,
        title:
          names.get(parsed.sourceId) ??
          (source && title ? title : 'Earlier automatic entries (source no longer linked)'),
        known: known || !!source,
        txs: [],
      };
      g.txs.push(t);
      bySource.set(parsed.sourceId, g);
    }
    return [...bySource.values()].sort(
      (a, b) => Number(b.known) - Number(a.known) || a.title.localeCompare(b.title),
    );
  }, [d, source, title]);

  if (isLoading || !d)
    return (
      <Screen title="Automatic transactions" back={() => router.back()}>
        <Skeleton />
      </Screen>
    );

  const clear = async (g: Group) => {
    setBusy(true);
    for (const t of g.txs) await remove(t, { silent: true });
    setBusy(false);
    setConfirm(null);
  };

  return (
    <Screen
      title={title ? String(title) : 'Automatic transactions'}
      subtitle={source ? 'Made automatically' : 'Grouped by where they came from'}
      back={() => router.back()}
    >
      <Banner
        tone="info"
        title="Edit or delete anything here"
        body="Tap an entry to change it. Entries you delete are never created again, so you stay in control."
      />
      {groups.length === 0 ? (
        <EmptyState
          icon="robot-outline"
          title="Nothing automatic yet"
          body="Entries made by linked FDR / DPS, goals and bills appear here."
        />
      ) : (
        groups.map((g) => (
          <View key={g.sourceId} style={{ gap: 8 }}>
            <SectionTitle icon={g.known ? 'link-variant' : 'help-circle-outline'}>
              {`${g.title} (${g.txs.length})`}
            </SectionTitle>
            <Card style={{ paddingVertical: 2 }}>
              {g.txs.map((t, i) => (
                <View key={t.id}>
                  {i ? <Divider /> : null}
                  <TxRow
                    t={t}
                    rules={d.data.keywords}
                    onPress={() => router.push({ pathname: '/add', params: { id: t.id } } as never)}
                  />
                </View>
              ))}
            </Card>
            <Button
              title={`Delete all ${g.txs.length} entries`}
              icon="trash-can-outline"
              variant="ghost"
              onPress={() => setConfirm(g)}
            />
          </View>
        ))
      )}

      <Sheet visible={!!confirm} onClose={() => setConfirm(null)} title="Delete these entries?">
        <Banner
          tone="warn"
          title={`${confirm?.txs.length ?? 0} transactions will be deleted`}
          body="Your bank balances change back. They will not be created again. To keep a record, edit them instead."
        />
        <Button
          title="Yes, delete them"
          variant="danger"
          loading={busy}
          onPress={() => confirm && void clear(confirm)}
        />
        <Button title="Keep them" variant="ghost" onPress={() => setConfirm(null)} />
        <T v="caption" color={c.textMuted}>
          You can still delete a single entry from its own screen.
        </T>
      </Sheet>
    </Screen>
  );
}
