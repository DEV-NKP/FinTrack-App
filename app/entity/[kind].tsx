import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { COLOR_CHOICES, ICON_CHOICES } from '@/domain/categoryMeta';
import { RenameKind, usageCount } from '@/domain/rename';
import { useCatStyle } from '@/features/catstyle';
import { ENTITIES, EntityConfig, FieldDef } from '@/features/entities';
import { todayIso } from '@/lib/dates';
import { viewInvestment } from '@/domain/investments';
import { defaultLink, firstAutoDate, linkKey } from '@/domain/investmentLinks';
import { CloseInvestment, InvestmentLinkFields } from '@/features/InvestmentLinkFields';
import { byDateAmount, billKey, defaultGoalPlan, goalKey } from '@/domain/schedules';
import { newSourceId } from '@/domain/sources';
import { sourceOf } from '@/domain/investmentLinks';
import { hash } from '@/domain/sources';
import { AutoEntriesButton, BillPlanFields, GoalPlanFields } from '@/features/PlanFields';
import { Investment, InvestmentLink, SchedulePlan } from '@/types';
import { friendlyError } from '@/services/google/errors';
import { AppData, useRepo, useTable } from '@/state/data';
import { useDerived } from '@/state/derived';
import { useFormatPrefs, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { DateField, NumberField, SelectField, TextField } from '@/ui/fields';
import { Icon, IconBadge } from '@/ui/Icon';
import { Banner, Button, Card, Divider, EmptyState, Pill, Row, Screen, Skeleton, T } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';
import { useToast } from '@/ui/toast';

type Vals = Record<string, unknown>;
const RENAME_KIND: Record<string, RenameKind | undefined> = {
  accounts: 'account',
  categories: 'category',
  payments: 'payment',
};

function Form({
  cfg,
  data,
  initial,
  row,
  onClose,
}: {
  cfg: EntityConfig;
  data: AppData;
  initial: Vals;
  row: number | null;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const repo = useRepo();
  const qc = useQueryClient();
  const toast = useToast();
  const prefs = usePrefs();
  const cs = useCatStyle();
  const t = useTable(cfg.table as never) as {
    add: (i: never) => Promise<boolean>;
    update: (r: number, i: never) => Promise<boolean>;
    remove: (r: number) => Promise<boolean>;
  };
  const [v, setV] = useState<Vals>(initial);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [askRename, setAskRename] = useState(false);
  const oldName = String(initial.name ?? '');
  const rk = RENAME_KIND[cfg.kind];
  const isInvestment = cfg.kind === 'investments';
  const oldLinkKey = isInvestment && row ? linkKey(initial as unknown as Investment) : '';
  const [link, setLink] = useState<InvestmentLink>(
    () => (isInvestment ? data.links?.[oldLinkKey] : undefined) ?? defaultLink(),
  );
  const [closing, setClosing] = useState(false);

  // Goals and recurring items can have a payment plan (due payments, or automatic ones).
  const isGoal = cfg.kind === 'goals';
  const isBill = cfg.kind === 'recurring';
  const planKeyOf = (name: unknown) => (isGoal ? goalKey(String(name ?? '')) : billKey(String(name ?? '')));
  const oldPlanKey = (isGoal || isBill) && row ? planKeyOf(initial.name) : '';
  const [planOn, setPlanOn] = useState(!!(oldPlanKey && data.plans?.[oldPlanKey]));
  const [plan, setPlan] = useState<SchedulePlan>(
    () =>
      data.plans?.[oldPlanKey] ?? {
        ...defaultGoalPlan('', todayIso()),
        account: data.accounts[0]?.name ?? '',
      },
  );
  const sourceId = isInvestment
    ? sourceOf(data.links?.[oldLinkKey], oldLinkKey)
    : (data.plans?.[oldPlanKey]?.sourceId ?? '');
  const [icon, setIcon] = useState(cs.icon(oldName || 'x'));
  const [color, setColor] = useState(oldName ? cs.color(oldName) : COLOR_CHOICES[0]!);
  const set = (k: string, val: unknown) => setV((p) => ({ ...p, [k]: val }));
  const usage = rk && row ? usageCount(rk, oldName, data.transactions, data.recurring, data.keywords) : 0;

  /** Keeps the bank link in step with the investment (name or start date may have changed). */
  const saveInvestmentLink = async () => {
    if (!repo) return;
    const newKey = linkKey({ name: String(v.name ?? ''), start: String(v.start ?? '') });
    if (oldLinkKey && oldLinkKey !== newKey) await repo.saveInvestmentLink(oldLinkKey, null);
    await repo.saveInvestmentLink(
      newKey,
      link.bank
        ? {
            ...link,
            autoFrom: link.fromStart
              ? String(v.start)
              : link.autoFrom || firstAutoDate(String(v.start), todayIso()),
            // Older links have no source id: keep the one their automatic entries already use.
            sourceId: link.sourceId || (oldLinkKey ? hash(oldLinkKey) : newSourceId()),
          }
        : null,
    );
    await qc.invalidateQueries({ queryKey: ['data', repo.spreadsheetId] });
  };

  /** The plan as it will be saved: new source id, never starts in the past, "by date" amount worked out. */
  const finalPlan = (): SchedulePlan => {
    const existing = data.plans?.[oldPlanKey];
    const startFrom = existing
      ? plan.startFrom || existing.startFrom
      : plan.startFrom > todayIso()
        ? plan.startFrom
        : todayIso();
    const amount = isGoal
      ? plan.mode === 'byDate'
        ? byDateAmount(Number(v.target ?? 0), Number(v.saved ?? 0), startFrom, String(v.targetDate ?? ''))
        : plan.amount
      : 0;
    return {
      ...plan,
      sourceId: existing?.sourceId || newSourceId(),
      startFrom,
      amount,
      account: plan.account || data.accounts[0]?.name || '',
    };
  };

  /** Keeps the payment plan in step with the goal / recurring item (its name may have changed). */
  const savePaymentPlan = async () => {
    if (!repo) return;
    const newKey = planKeyOf(v.name);
    if (oldPlanKey && oldPlanKey !== newKey) await repo.savePlan(oldPlanKey, null);
    await repo.savePlan(newKey, planOn ? finalPlan() : null);
    await qc.invalidateQueries({ queryKey: ['data', repo.spreadsheetId] });
  };

  /** An account was renamed: bank links and goal plans that used the old name follow it. */
  const followAccountRename = async (from: string, to: string) => {
    if (!repo || from === to) return;
    for (const [key, l] of Object.entries(data.links ?? {}))
      if (l.bank === from) await repo.saveInvestmentLink(key, { ...l, bank: to });
    for (const [key, p] of Object.entries(data.plans ?? {}))
      if (p.account === from || p.toAccount === from)
        await repo.savePlan(key, {
          ...p,
          account: p.account === from ? to : p.account,
          toAccount: p.toAccount === from ? to : p.toAccount,
        });
  };

  const finish = async (cascade: boolean) => {
    setBusy(true);
    const { row: _r, ...item } = v as Vals & { row?: number };
    if (isGoal && planOn) item.monthlyPlan = finalPlan().amount;
    const ok = row ? await t.update(row, item as never) : await t.add(item as never);
    if (ok && isInvestment) await saveInvestmentLink();
    if (ok && (isGoal || isBill)) await savePaymentPlan();
    if (ok && cfg.kind === 'accounts' && row && oldName !== String(v.name))
      await followAccountRename(oldName, String(v.name));
    if (ok && cfg.kind === 'categories') {
      const nm = String(v.name);
      const meta = { ...prefs.categoryMeta };
      if (row && oldName && oldName !== nm) delete meta[oldName];
      meta[nm] = { icon, color };
      prefs.set({ categoryMeta: meta });
    }
    if (ok && cascade && rk && row && repo) {
      try {
        const n = await repo.cascadeRename(rk, oldName, String(v.name), {
          transactions: data.transactions,
          recurring: data.recurring,
          keywords: data.keywords,
        });
        toast(`Updated ${n} place${n === 1 ? '' : 's'}`);
        await qc.invalidateQueries({ queryKey: ['data', repo.spreadsheetId] });
      } catch (e) {
        toast(friendlyError(e).message, { tone: 'error' });
      }
    }
    setBusy(false);
    if (ok) onClose();
  };
  const save = () => {
    const e: Record<string, string> = {};
    for (const f of cfg.fields) {
      const x = v[f.key];
      if (
        f.required &&
        (x === '' || x === undefined || ((f.kind === 'number' || f.kind === 'integer') && !(Number(x) > 0)))
      )
        e[f.key] = 'Required';
    }
    if (cfg.kind === 'categories' || cfg.kind === 'accounts' || cfg.kind === 'payments') {
      const nm = String(v.name ?? '')
        .trim()
        .toLowerCase();
      const list =
        cfg.kind === 'categories' ? data.categories : cfg.kind === 'accounts' ? data.accounts : data.payments;
      if (nm && list.some((x) => x.row !== row && x.name.trim().toLowerCase() === nm))
        e.name = 'That name already exists';
    }
    let planProblem = '';
    if (isGoal && planOn) {
      if (plan.mode === 'monthly' && !(plan.amount > 0)) planProblem = 'Set the amount to save each month';
      if (plan.mode === 'byDate' && !v.targetDate)
        planProblem = 'Set a target date so the monthly amount can be worked out';
    }
    setErr(e);
    if (planProblem) toast(planProblem, { tone: 'error' });
    if (Object.keys(e).length || planProblem) return;
    if (rk && row && usage > 0 && String(v.name) !== oldName) {
      setAskRename(true);
      return;
    }
    void finish(false);
  };
  const remove = () => {
    setBusy(true);
    void t.remove(row!).then(async (ok) => {
      if (ok && isInvestment && repo) await repo.saveInvestmentLink(oldLinkKey, null);
      if (ok && oldPlanKey && repo) await repo.savePlan(oldPlanKey, null);
      setBusy(false);
      if (ok) onClose();
    });
  };

  if (closing && isInvestment && row) {
    const inv = { ...(initial as unknown as Investment), row };
    return (
      <CloseInvestment
        investment={inv}
        view={viewInvestment(inv, todayIso(), 0)}
        link={data.links?.[oldLinkKey]}
        accounts={data.accounts}
        categories={data.categories}
        today={todayIso()}
        onDone={onClose}
        onCancel={() => setClosing(false)}
      />
    );
  }

  if (askRename)
    return (
      <>
        <Banner
          tone="info"
          title={`"${oldName}" is used ${usage} time${usage === 1 ? '' : 's'}`}
          body={`Do you want to change the name everywhere it appears (transactions, bills, rules) to "${String(v.name)}"?`}
        />
        <Button title="Yes, update everywhere" onPress={() => void finish(true)} loading={busy} />
        <Button
          title="Only rename here (old entries keep the old name)"
          variant="soft"
          onPress={() => void finish(false)}
          loading={busy}
        />
        <Button title="Cancel" variant="ghost" onPress={() => setAskRename(false)} />
      </>
    );

  return (
    <>
      {cfg.fields.map((f: FieldDef) => {
        const val = v[f.key];
        if (f.kind === 'text')
          return (
            <TextField
              key={f.key}
              label={f.label}
              value={String(val ?? '')}
              onChangeText={(s) => set(f.key, s)}
              error={err[f.key]}
            />
          );
        if (f.kind === 'number' || f.kind === 'integer')
          return (
            <NumberField
              opsBar={f.kind === 'number' && !f.suffix}
              key={f.key}
              label={f.label}
              suffix={f.suffix}
              value={Number(val ?? 0)}
              onChange={(n) => set(f.key, f.kind === 'integer' ? Math.round(n) : n)}
              error={err[f.key]}
            />
          );
        if (f.kind === 'percent')
          return (
            <NumberField
              key={f.key}
              label={f.label}
              suffix={f.suffix}
              percent
              value={Number(val ?? 0)}
              onChange={(n) => set(f.key, n)}
              error={err[f.key]}
            />
          );
        if (f.kind === 'date')
          return (
            <DateField
              key={f.key}
              label={f.label}
              value={String(val ?? '')}
              onChange={(s) => set(f.key, s)}
              error={err[f.key]}
              optional={f.optionalDate}
            />
          );
        return (
          <SelectField
            key={f.key}
            label={f.label}
            value={String(val ?? '')}
            options={f.options!(data)}
            onChange={(s) => set(f.key, s)}
            allowEmpty={f.allowEmpty ? 'None' : undefined}
            error={err[f.key]}
          />
        );
      })}
      {isGoal ? (
        <GoalPlanFields
          on={planOn}
          onToggle={setPlanOn}
          plan={plan}
          onChange={setPlan}
          goal={{
            target: Number(v.target ?? 0),
            saved: Number(v.saved ?? 0),
            targetDate: String(v.targetDate ?? ''),
          }}
          accounts={data.accounts}
        />
      ) : null}
      {isBill ? (
        <BillPlanFields
          on={planOn}
          onToggle={setPlanOn}
          plan={plan}
          onChange={setPlan}
          isIncome={v.type === 'Income'}
        />
      ) : null}
      {row && sourceId && (isInvestment ? !!link.bank : planOn) ? (
        <AutoEntriesButton sourceId={sourceId} name={oldName} transactions={data.transactions} />
      ) : null}
      {isInvestment ? (
        <InvestmentLinkFields
          link={link}
          onChange={setLink}
          accounts={data.accounts}
          isDps={v.method === 'DPS' || v.type === 'DPS'}
        />
      ) : null}
      {cfg.kind === 'categories' ? (
        <>
          <T v="caption" muted>
            Icon
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {ICON_CHOICES.map((i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`Icon ${i}`}
                accessibilityState={{ selected: icon === i }}
                onPress={() => setIcon(i)}
                style={{ borderRadius: 14, borderWidth: icon === i ? 2 : 0, borderColor: color, padding: 2 }}
              >
                <IconBadge name={i} color={icon === i ? color : c.textMuted} size={40} round={false} />
              </Pressable>
            ))}
          </View>
          <T v="caption" muted>
            Colour
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {COLOR_CHOICES.map((col) => (
              <Pressable
                key={col}
                accessibilityRole="button"
                accessibilityLabel={`Colour ${col}`}
                onPress={() => setColor(col)}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: col,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {color === col ? <Icon name="check" size={20} color="#FFFFFF" /> : null}
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      <Button title={row ? 'Save changes' : `Add ${cfg.singular}`} onPress={save} loading={busy} />
      {isInvestment && row ? (
        <Button
          title="Close and receive in bank"
          icon="bank-transfer-in"
          variant="soft"
          onPress={() => setClosing(true)}
        />
      ) : null}
      {row ? (
        confirm ? (
          <>
            <Banner
              tone="warn"
              title="Delete this?"
              body={
                usage > 0
                  ? `It is used ${usage} time${usage === 1 ? '' : 's'}. Existing entries keep the old name but it will no longer be in your lists.`
                  : 'This cannot be undone.'
              }
            />
            <Button title="Yes, delete" variant="danger" onPress={remove} loading={busy} />
            <Button title="Keep it" variant="ghost" onPress={() => setConfirm(false)} />
          </>
        ) : (
          <Button title="Delete" icon="trash-can-outline" variant="ghost" onPress={() => setConfirm(true)} />
        )
      ) : null}
    </>
  );
}

function Reconcile({
  row,
  name,
  balance,
  onClose,
}: {
  row: number;
  name: string;
  balance: number;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const repo = useRepo();
  const qc = useQueryClient();
  const toast = useToast();
  const f = useFormatPrefs();
  const [actual, setActual] = useState(0);
  const [busy, setBusy] = useState(false);
  const diff = actual - balance;
  return (
    <>
      <T muted>
        FinTrack says {name} has{' '}
        <T v="headline">
          {Math.round(balance).toLocaleString()} {f.currencySymbol}
        </T>
        . Type what your bank or wallet app shows.
      </T>
      <NumberField label="Actual balance" value={actual} onChange={setActual} />
      <Banner
        tone={Math.abs(diff) < 1 ? 'good' : 'warn'}
        title={
          Math.abs(diff) < 1
            ? 'They match'
            : `Difference: ${Math.round(diff).toLocaleString()} ${f.currencySymbol}`
        }
        body={
          Math.abs(diff) < 1
            ? undefined
            : 'If something is missing, add that transaction so the Sheet agrees with reality.'
        }
      />
      <Button
        title="Save reconciliation"
        loading={busy}
        onPress={() => {
          setBusy(true);
          void repo!
            .reconcileAccount(row, actual, todayIso())
            .then(() => {
              void qc.invalidateQueries({ queryKey: ['data', repo!.spreadsheetId] });
              toast('Reconciliation saved to the Accounts sheet');
              onClose();
            })
            .catch((e: unknown) => toast(friendlyError(e).message, { tone: 'error' }))
            .finally(() => setBusy(false));
        }}
      />
    </>
  );
}

export default function EntityScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const router = useRouter();
  const f = useFormatPrefs();
  const { c } = useTheme();
  const cs = useCatStyle();
  const cfg = ENTITIES[kind ?? ''];
  const { d, isLoading } = useDerived();
  const [edit, setEdit] = useState<{ row: number | null; vals: Vals } | null>(null);
  const [rec, setRec] = useState<{ row: number; name: string } | null>(null);
  const rows = useMemo(() => (cfg && d ? cfg.rows(d, f, cs) : []), [cfg, d, f, cs]);
  const tone = (k?: string) =>
    !k ? c.primary : k.startsWith('#') ? k : ((c as Record<string, string>)[k] ?? c.primary);
  if (!cfg)
    return (
      <Screen title="Not found" back={() => router.back()}>
        <EmptyState title="Unknown section" />
      </Screen>
    );
  if (isLoading || !d)
    return (
      <Screen title={cfg.title} back={() => router.back()}>
        <Skeleton />
        <Skeleton />
      </Screen>
    );
  return (
    <Screen
      title={cfg.title}
      back={() => router.back()}
      action={<Button title="Add" icon="plus" onPress={() => setEdit({ row: null, vals: cfg.blank() })} />}
    >
      {rows.length === 0 ? (
        <EmptyState
          icon="plus-circle-outline"
          title={`No ${cfg.singular}s yet`}
          body={cfg.empty}
          action={
            <Button title={`Add ${cfg.singular}`} onPress={() => setEdit({ row: null, vals: cfg.blank() })} />
          }
        />
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {rows.map((r, i) => (
            <View key={r.row}>
              {i ? <Divider /> : null}
              <Row
                title={r.title}
                subtitle={r.subtitle}
                left={
                  <IconBadge
                    name={r.icon ?? 'circle-outline'}
                    color={tone(r.color)}
                    size={42}
                    round={false}
                  />
                }
                onPress={() => setEdit({ row: r.row, vals: { ...(r.item as Vals) } })}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    {r.right ? <T v="headline">{r.right}</T> : null}
                    {r.pill ? <Pill label={r.pill} tone={r.tone ?? 'info'} /> : null}
                  </View>
                }
                rightSub={r.rightSub}
              />
            </View>
          ))}
        </Card>
      )}
      <Sheet
        visible={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.row ? `Edit ${cfg.singular}` : `New ${cfg.singular}`}
        tall
      >
        {edit ? (
          <Form
            key={edit.row ?? 'new'}
            cfg={cfg}
            data={d.data}
            initial={edit.vals}
            row={edit.row}
            onClose={() => setEdit(null)}
          />
        ) : null}
        {edit?.row && cfg.kind === 'accounts' ? (
          <Button
            title="Reconcile balance"
            icon="scale-balance"
            variant="soft"
            onPress={() => {
              setRec({ row: edit.row!, name: String(edit.vals.name) });
              setEdit(null);
            }}
          />
        ) : null}
      </Sheet>
      <Sheet visible={!!rec} onClose={() => setRec(null)} title="Reconcile">
        {rec ? (
          <Reconcile
            row={rec.row}
            name={rec.name}
            balance={d.balances[rec.name] ?? 0}
            onClose={() => setRec(null)}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}
