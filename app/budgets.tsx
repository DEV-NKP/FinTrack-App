import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { MonthNav } from '@/features/common';
import { pct } from '@/lib/format';
import { useTable } from '@/state/data';
import { useDerived } from '@/state/derived';
import { NumberField } from '@/ui/fields';
import { Amount, Button, Card, EmptyState, Pill, ProgressBar, Screen, Skeleton, T } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';

export default function Budgets() {
  const router = useRouter(); const { d, isLoading } = useDerived(); const cats = useTable('categories');
  const [edit, setEdit] = useState<{ row: number; name: string; budget: number } | null>(null);
  if (isLoading || !d) return <Screen title="Budgets" back={() => router.back()}><Skeleton /></Screen>;
  const lines = d.budget.filter((b) => b.budget > 0 || b.spent > 0);
  const tb = d.budget.reduce((s, b) => s + b.budget, 0), ts = d.budget.reduce((s, b) => s + b.spent, 0);
  const tone = (s: string) => (s === 'EXCEEDED' ? 'bad' : s === 'Warning' || s === 'No budget set' ? 'warn' : 'good') as 'bad' | 'warn' | 'good';
  return (
    <Screen title="Budgets" back={() => router.back()}>
      <MonthNav />
      <Card style={{ gap: 8 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="headline">Total</T><T muted>{tb ? pct(ts / tb) : '-'}</T></View>
        <ProgressBar value={tb ? ts / tb : 0} status={ts > tb ? 'bad' : ts >= tb * d.cfg.warnThreshold ? 'warn' : 'ok'} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Amount value={ts} tone="expense" /><T muted>of</T><Amount value={tb} /></View></Card>
      {lines.length === 0 ? <EmptyState title="No budgets set" body="Set monthly budgets in Categories." /> : lines.map((b) => {
        const cat = d.data.categories.find((c) => c.name === b.category);
        return (
          <Card key={b.category} onPress={() => cat && setEdit({ row: cat.row, name: cat.name, budget: cat.budget })} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T v="headline">{b.category}</T><Pill label={b.status} tone={tone(b.status)} /></View>
            <ProgressBar value={b.used ?? (b.spent > 0 ? 1 : 0)} status={b.status === 'EXCEEDED' ? 'bad' : b.status === 'Warning' ? 'warn' : 'ok'} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Amount value={b.spent} v="body" /><T v="caption" muted>{b.budget ? `${b.remaining >= 0 ? 'left' : 'over'} ` : 'no budget'}</T>{b.budget ? <Amount value={Math.abs(b.remaining)} v="body" tone={b.remaining < 0 ? 'expense' : undefined} /> : <View />}</View>
          </Card>);
      })}
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit ? `${edit.name} budget` : ''}>
        {edit ? <><NumberField label="Monthly budget (0 = none)" value={edit.budget} onChange={(n) => setEdit({ ...edit, budget: n })} />
          <Button title="Save" onPress={() => { const c = d.data.categories.find((x) => x.row === edit.row)!; void cats.update(edit.row, { name: c.name, type: c.type, budget: edit.budget } as never).then((ok) => ok && setEdit(null)); }} /></> : null}
      </Sheet>
    </Screen>
  );
}
