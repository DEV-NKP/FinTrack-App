import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { ENTITIES, EntityConfig, FieldDef } from '@/features/entities';
import { todayIso } from '@/lib/dates';
import { useFormatPrefs } from '@/state/prefs';
import { AppData, useRepo, useTable } from '@/state/data';
import { useDerived } from '@/state/derived';
import { DateField, NumberField, SelectField, TextField } from '@/ui/fields';
import { Button, Card, Divider, EmptyState, Pill, Row, Screen, Skeleton, T } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';
import { useToast } from '@/ui/toast';
import { useQueryClient } from '@tanstack/react-query';

type Vals = Record<string, unknown>;

function Form({ cfg, data, initial, row, onClose }: { cfg: EntityConfig; data: AppData; initial: Vals; row: number | null; onClose: () => void }) {
  const t = useTable(cfg.table as never) as { add: (i: never) => Promise<boolean>; update: (r: number, i: never) => Promise<boolean>; remove: (r: number) => Promise<boolean> };
  const [v, setV] = useState<Vals>(initial); const [err, setErr] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [confirm, setConfirm] = useState(false);
  const set = (k: string, val: unknown) => setV((p) => ({ ...p, [k]: val }));
  const save = async () => {
    const e: Record<string, string> = {};
    for (const f of cfg.fields) { const x = v[f.key]; if (f.required && (x === '' || x === undefined || ((f.kind === 'number' || f.kind === 'integer') && !(Number(x) > 0)))) e[f.key] = 'Required'; }
    setErr(e); if (Object.keys(e).length) return;
    setBusy(true); const { row: _r, ...item } = v as Vals & { row?: number };
    const ok = row ? await t.update(row, item as never) : await t.add(item as never);
    setBusy(false); if (ok) onClose();
  };
  return (<>
    {cfg.fields.map((f: FieldDef) => {
      const val = v[f.key];
      if (f.kind === 'text') return <TextField key={f.key} label={f.label} value={String(val ?? '')} onChangeText={(s) => set(f.key, s)} error={err[f.key]} />;
      if (f.kind === 'number' || f.kind === 'integer') return <NumberField key={f.key} label={f.label} suffix={f.suffix} value={Number(val ?? 0)} onChange={(n) => set(f.key, f.kind === 'integer' ? Math.round(n) : n)} error={err[f.key]} />;
      if (f.kind === 'percent') return <NumberField key={f.key} label={f.label} suffix={f.suffix} percent value={Number(val ?? 0)} onChange={(n) => set(f.key, n)} error={err[f.key]} />;
      if (f.kind === 'date') return <DateField key={f.key} label={f.label} value={String(val ?? '')} onChange={(s) => set(f.key, s)} error={err[f.key]} optional={f.optionalDate} />;
      return <SelectField key={f.key} label={f.label} value={String(val ?? '')} options={f.options!(data)} onChange={(s) => set(f.key, s)} allowEmpty={f.allowEmpty ? 'None' : undefined} error={err[f.key]} />;
    })}
    <Button title={row ? 'Save changes' : `Add ${cfg.singular}`} onPress={() => void save()} loading={busy} />
    {row ? (confirm ? <Button title="Tap again to confirm delete" variant="danger" onPress={() => void t.remove(row).then((ok) => ok && onClose())} /> : <Button title="Delete" variant="ghost" onPress={() => setConfirm(true)} />) : null}
  </>);
}

function Reconcile({ row, name, balance, onClose }: { row: number; name: string; balance: number; onClose: () => void }) {
  const repo = useRepo(); const qc = useQueryClient(); const toast = useToast(); const f = useFormatPrefs();
  const [actual, setActual] = useState(0);
  return (<>
    <T muted>Calculated balance for {name}: {Math.round(balance).toLocaleString()} {f.currencySymbol}</T>
    <NumberField label="Actual balance in your bank / app" value={actual} onChange={setActual} />
    <T color={Math.abs(actual - balance) < 1 ? '#12A150' : '#E5484D'}>Difference: {Math.round(actual - balance).toLocaleString()}</T>
    <Button title="Save reconciliation" onPress={() => { void repo!.reconcileAccount(row, actual, todayIso()).then(() => { void qc.invalidateQueries({ queryKey: ['data', repo!.spreadsheetId] }); toast('Reconciliation saved to the Accounts sheet'); onClose(); }).catch((e: Error) => toast(e.message, { tone: 'error' })); }} />
    <T v="caption" muted>If it does not match, add the missing transaction (or an adjustment) so the Sheet agrees with reality.</T>
  </>);
}

export default function EntityScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>(); const router = useRouter(); const f = useFormatPrefs();
  const cfg = ENTITIES[kind ?? '']; const { d, isLoading } = useDerived();
  const [edit, setEdit] = useState<{ row: number | null; vals: Vals } | null>(null); const [rec, setRec] = useState<{ row: number; name: string } | null>(null);
  const rows = useMemo(() => (cfg && d ? cfg.rows(d, f) : []), [cfg, d, f]);
  if (!cfg) return <Screen title="Not found" back={() => router.back()}><EmptyState title="Unknown section" /></Screen>;
  if (isLoading || !d) return <Screen title={cfg.title} back={() => router.back()}><Skeleton /><Skeleton /></Screen>;
  return (
    <Screen title={cfg.title} back={() => router.back()} action={<Button title="+ Add" onPress={() => setEdit({ row: null, vals: cfg.blank() })} />}>
      {rows.length === 0 ? <EmptyState title={`No ${cfg.singular}s yet`} body={cfg.empty} action={<Button title={`Add ${cfg.singular}`} onPress={() => setEdit({ row: null, vals: cfg.blank() })} />} /> : (
        <Card style={{ paddingVertical: 4 }}>{rows.map((r, i) => (
          <View key={r.row}>{i ? <Divider /> : null}
            <Row title={r.title} subtitle={r.subtitle} onPress={() => setEdit({ row: r.row, vals: { ...(r.item as Vals) } })}
              right={<View style={{ alignItems: 'flex-end', gap: 4 }}>{r.right ? <T v="headline">{r.right}</T> : null}{r.pill ? <Pill label={r.pill} tone={r.tone ?? 'info'} /> : null}</View>} rightSub={r.rightSub} /></View>))}</Card>)}
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.row ? `Edit ${cfg.singular}` : `New ${cfg.singular}`} tall>
        {edit ? <Form key={edit.row ?? 'new'} cfg={cfg} data={d.data} initial={edit.vals} row={edit.row} onClose={() => setEdit(null)} /> : null}
        {edit?.row && cfg.kind === 'accounts' ? <Button title="Reconcile balance" variant="soft" onPress={() => { setRec({ row: edit.row!, name: String(edit.vals.name) }); setEdit(null); }} /> : null}
      </Sheet>
      <Sheet visible={!!rec} onClose={() => setRec(null)} title="Reconcile">{rec ? <Reconcile row={rec.row} name={rec.name} balance={d.balances[rec.name] ?? 0} onClose={() => setRec(null)} /> : null}</Sheet>
    </Screen>
  );
}
