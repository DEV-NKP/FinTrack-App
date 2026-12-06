import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { categoryGroup, GROUP_ORDER } from '@/domain/categoryMeta';
import { useCatStyle } from '@/features/catstyle';
import { MonthNav } from '@/features/common';
import { pct } from '@/lib/format';
import { useTable } from '@/state/data';
import { useDerived } from '@/state/derived';
import { useTheme } from '@/theme/useTheme';
import { NumberField } from '@/ui/fields';
import { IconBadge } from '@/ui/Icon';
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
import { Sheet } from '@/ui/sheet';

export default function Budgets() {
  const { c } = useTheme();
  const router = useRouter();
  const cs = useCatStyle();
  const { d, isLoading } = useDerived();
  const cats = useTable('categories');
  const [edit, setEdit] = useState<{ row: number; name: string; budget: number } | null>(null);
  const [busy, setBusy] = useState(false);
  if (isLoading || !d)
    return (
      <Screen title="Budgets" back={() => router.back()}>
        <Skeleton />
      </Screen>
    );
  const lines = d.budget.filter((b) => b.budget > 0 || b.spent > 0);
  const tb = d.budget.reduce((s, b) => s + b.budget, 0),
    ts = d.budget.reduce((s, b) => s + b.spent, 0);
  const tone = (s: string) =>
    (s === 'EXCEEDED' ? 'bad' : s === 'Warning' || s === 'No budget set' ? 'warn' : 'good') as
      'bad' | 'warn' | 'good';
  const label = (s: string) =>
    s === 'EXCEEDED'
      ? 'Over budget'
      : s === 'Warning'
        ? 'Almost there'
        : s === 'No budget set'
          ? 'No budget'
          : 'On track';
  return (
    <Screen
      title="Budgets"
      subtitle="Monthly limits"
      back={() => router.back()}
      action={
        <Button
          title="Edit"
          icon="shape-outline"
          variant="soft"
          onPress={() => router.push('/entity/categories' as never)}
        />
      }
    >
      <MonthNav />
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="headline">All budgets</T>
          <T muted>{tb ? pct(ts / tb) : '-'}</T>
        </View>
        <ProgressBar
          value={tb ? ts / tb : 0}
          status={ts > tb ? 'bad' : ts >= tb * d.cfg.warnThreshold ? 'warn' : 'ok'}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View>
            <T v="caption" muted>
              Spent
            </T>
            <Amount value={ts} tone="expense" />
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T v="caption" muted>
              Budget
            </T>
            <Amount value={tb} />
          </View>
        </View>
      </Card>
      {lines.length === 0 ? (
        <EmptyState
          icon="chart-donut"
          title="No budgets set"
          body="Set a monthly budget per category to see how you are doing."
          action={<Button title="Set budgets" onPress={() => router.push('/entity/categories' as never)} />}
        />
      ) : (
        GROUP_ORDER.map((g) => {
          const gl = lines.filter((b) => categoryGroup(b.category) === g);
          if (!gl.length) return null;
          return (
            <View key={g} style={{ gap: 10 }}>
              <SectionTitle>{g}</SectionTitle>
              {gl.map((b) => {
                const cat = d.data.categories.find((x) => x.name === b.category);
                return (
                  <Card
                    key={b.category}
                    onPress={() => cat && setEdit({ row: cat.row, name: cat.name, budget: cat.budget })}
                    style={{ gap: 10 }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <IconBadge
                        name={cs.icon(b.category)}
                        color={cs.color(b.category)}
                        size={42}
                        round={false}
                      />
                      <View style={{ flex: 1 }}>
                        <T v="headline">{b.category}</T>
                        <T v="caption" muted>
                          {b.budget ? `${pct(b.used ?? 0)} used` : 'No budget set'}
                        </T>
                      </View>
                      <Pill label={label(b.status)} tone={tone(b.status)} />
                    </View>
                    <ProgressBar
                      value={b.used ?? (b.spent > 0 ? 1 : 0)}
                      status={b.status === 'EXCEEDED' ? 'bad' : b.status === 'Warning' ? 'warn' : 'ok'}
                      color={b.status === 'OK' ? cs.color(b.category) : undefined}
                    />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Amount value={b.spent} v="body" />
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {b.budget ? (
                          <>
                            <T v="caption" muted>
                              {b.remaining >= 0 ? 'left' : 'over by'}
                            </T>
                            <Amount
                              value={Math.abs(b.remaining)}
                              v="body"
                              color={b.remaining < 0 ? c.expense : c.income}
                            />
                          </>
                        ) : null}
                      </View>
                    </View>
                  </Card>
                );
              })}
            </View>
          );
        })
      )}
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit ? `${edit.name} budget` : ''}>
        {edit ? (
          <>
            <NumberField
              opsBar
              label="Monthly budget (0 = none)"
              value={edit.budget}
              onChange={(n) => setEdit({ ...edit, budget: n })}
            />
            <Button
              title="Save"
              loading={busy}
              onPress={() => {
                const cat = d.data.categories.find((x) => x.row === edit.row)!;
                setBusy(true);
                void cats
                  .update(edit.row, { name: cat.name, type: cat.type, budget: edit.budget } as never)
                  .then((ok) => {
                    setBusy(false);
                    if (ok) setEdit(null);
                  });
              }}
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
