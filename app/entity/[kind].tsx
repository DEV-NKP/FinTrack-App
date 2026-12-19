import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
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
import { AppData, useRepo, useTable, useTxActions } from '@/state/data';
import { useDerived } from '@/state/derived';
import { useFormatPrefs, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { DateField, NumberField, SelectField, TextField } from '@/ui/fields';
import { Icon, IconBadge } from '@/ui/Icon';
import {
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  Pill,
  Row,
  Screen,
  Skeleton,
  T,
} from '@/ui/primitives';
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
  const isDps = isInvestment && (v.method === 'DPS' || v.type === 'DPS');
  const [link, setLink] = useState<InvestmentLink>(
    // A new DPS starts with every month since its start date, so past instalments show up as due.
    () => (isInvestment ? data.links?.[oldLinkKey] : undefined) ?? { ...defaultLink(), fromStart: true },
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
  const set = (k: string, val: unknown) =>
    setV((p) => {
      const next = { ...p, [k]: val };
      // A DPS is paid monthly: choosing the type also picks the matching interest method (and back).
      if (isInvestment && k === 'type') {
        if (val === 'DPS') next.method = 'DPS';
        else if (p.method === 'DPS') next.method = 'Simple';
      }
      return next;
    });
  const usage = rk && row ? usageCount(rk, oldName, data.transactions, data.recurring, data.keywords) : 0;

  /**
   * Keeps the bank link in step with the investment (name or start date may have changed). It is saved BEFORE the row, so the
   * moment the new DPS shows up in the lists its instalment rules are already in place.
   */
  const saveInvestmentLink = async () => {
    if (!repo) return;
    const newKey = linkKey({ name: String(v.name ?? ''), start: String(v.start ?? '') });
    const start = String(v.start ?? '');
    const old = oldLinkKey ? data.links?.[oldLinkKey] : undefined;
    // "From the start date" only applies to a DPS. Switching it off again moves the first automatic day to today.
    const fromStart = isDps && (link.fromStart ?? !old);
    const autoFrom = fromStart
      ? start
      : old?.fromStart && !fromStart
        ? firstAutoDate(start, todayIso())
        : link.autoFrom || firstAutoDate(start, todayIso());
    if (oldLinkKey && oldLinkKey !== newKey) await repo.saveInvestmentLink(oldLinkKey, null);
    await repo.saveInvestmentLink(
      newKey,
      link.bank || isDps
        ? {
            ...link,
            fromStart,
            autoFrom,
            // Older links have no source id: keep the one their automatic entries already use.
            sourceId: link.sourceId || (oldLinkKey ? hash(oldLinkKey) : newSourceId()),
          }
        : null,
    );
  };
  /** The row could not be saved: put the link back the way it was. */
  const undoInvestmentLink = async () => {
    if (!repo) return;
    const newKey = linkKey({ name: String(v.name ?? ''), start: String(v.start ?? '') });
    const old = oldLinkKey ? data.links?.[oldLinkKey] : undefined;
    try {
      if (newKey !== oldLinkKey) await repo.saveInvestmentLink(newKey, null);
      if (oldLinkKey) await repo.saveInvestmentLink(oldLinkKey, old ?? null);
    } catch {
      /* nothing more to do: the stray setting is harmless and is replaced the next time it is saved */
    }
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
    if (isInvestment) await saveInvestmentLink().catch(() => undefined);
    const ok = row ? await t.update(row, item as never) : await t.add(item as never);
    if (!ok && isInvestment) await undoInvestmentLink();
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
      {row && sourceId && (isInvestment ? !!link.bank || isDps : planOn) ? (
        <AutoEntriesButton sourceId={sourceId} name={oldName} transactions={data.transactions} />
      ) : null}
      {isInvestment ? (
        <InvestmentLinkFields link={link} onChange={setLink} accounts={data.accounts} isDps={isDps} />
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

/**
 * Makes FinTrack agree with the real bank / wallet balance. The difference is settled in one of three ways, and the balance
 * on screen changes at once:
 *  - a correction entry (income when the real balance is higher, expense when lower), optionally with a category;
 *  - a change to the opening balance (for an old mistake, nothing shows up in reports);
 *  - a transfer to / from another account (the money simply sits somewhere else).
 */
type Settle = 'entry' | 'opening' | 'transfer';
function Reconcile({
  row,
  name,
  balance,
  data,
  onClose,
}: {
  row: number;
  name: string;
  balance: number;
  data: AppData;
  onClose: () => void;
}) {
  const repo = useRepo();
  const qc = useQueryClient();
  const toast = useToast();
  const f = useFormatPrefs();
  const { add } = useTxActions();
  const accountsTable = useTable('accounts');
  const [actual, setActual] = useState(Math.round(balance * 100) / 100);
  const [busy, setBusy] = useState(false);
  const [how, setHow] = useState<Settle>('entry');
  const [category, setCategory] = useState('Auto');
  const [other, setOther] = useState('');
  const [note, setNote] = useState('Balance adjustment (reconciled)');
  const diff = Math.round((actual - balance) * 100) / 100;
  const same = Math.abs(diff) < 0.005;
  const others = data.accounts.filter((a) => a.name !== name).map((a) => a.name);
  const cats = data.categories.filter((x) => x.type === (diff > 0 ? 'Income' : 'Expense')).map((x) => x.name);
  const money0 = (n: number) =>
    `${Math.round(Math.abs(n) * 100) / 100} ${f.currencySymbol}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const save = async () => {
    if (!repo) return;
    setBusy(true);
    try {
      if (!same) {
        if (how === 'entry') {
          await add({
            id: Crypto.randomUUID(),
            date: todayIso(),
            type: diff > 0 ? 'Income' : 'Expense',
            account: name,
            toAccount: '',
            category: category === 'Auto' ? '' : category,
            amount: Math.abs(diff),
            payment: '',
            note: note.trim() || 'Balance adjustment (reconciled)',
          });
        } else if (how === 'transfer') {
          if (!other) throw new Error('Choose the other account first.');
          await add({
            id: Crypto.randomUUID(),
            date: todayIso(),
            type: 'Transfer',
            // More money here = it came from the other account; less = it went there.
            account: diff > 0 ? other : name,
            toAccount: diff > 0 ? name : other,
            category: '',
            amount: Math.abs(diff),
            payment: '',
            note: note.trim() || 'Balance adjustment (reconciled)',
          });
        } else {
          const acc = data.accounts.find((a) => a.row === row);
          if (!acc) throw new Error('Account not found.');
          const ok = await accountsTable.update(row, {
            name: acc.name,
            type: acc.type,
            opening: Math.round((acc.opening + diff) * 100) / 100,
          });
          if (!ok) throw new Error('Could not change the opening balance.');
        }
      }
      // The reconciliation date and the real balance are also kept on the Accounts sheet.
      await repo.reconcileAccount(row, actual, todayIso());
      await qc.invalidateQueries({ queryKey: ['data', repo.spreadsheetId] });
      toast(same ? 'Balance confirmed' : `${name} now shows ${money0(actual)}`);
      onClose();
    } catch (e) {
      toast(friendlyError(e).message, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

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
        tone={same ? 'good' : 'warn'}
        title={
          same ? 'They match' : `${diff > 0 ? 'FinTrack is short by' : 'FinTrack is over by'} ${money0(diff)}`
        }
        body={
          same
            ? undefined
            : 'Choose how to settle the difference. The balance in FinTrack then becomes the real one.'
        }
      />
      {!same ? (
        <>
          <SelectField
            label="Settle the difference as"
            value={
              how === 'entry'
                ? diff > 0
                  ? 'Income entry'
                  : 'Expense entry'
                : how === 'transfer'
                  ? 'Transfer from / to another account'
                  : 'Change the opening balance'
            }
            options={[
              diff > 0 ? 'Income entry' : 'Expense entry',
              'Transfer from / to another account',
              'Change the opening balance',
            ]}
            onChange={(v) =>
              setHow(v.endsWith('entry') ? 'entry' : v.startsWith('Transfer') ? 'transfer' : 'opening')
            }
          />
          {how === 'entry' ? (
            <SelectField
              label="Category"
              value={category}
              options={['Auto', ...cats]}
              onChange={setCategory}
            />
          ) : null}
          {how === 'transfer' ? (
            <SelectField
              label={diff > 0 ? 'The money came from' : 'The money went to'}
              value={other || 'Choose account'}
              options={others}
              onChange={setOther}
            />
          ) : null}
          {how !== 'opening' ? <TextField label="Note" value={note} onChangeText={setNote} /> : null}
          <T v="caption" muted>
            {how === 'entry'
              ? `Adds a ${diff > 0 ? 'income' : 'expense'} of ${money0(diff)} dated today, so reports show it too.`
              : how === 'transfer'
                ? 'Moves the difference between the two accounts. Your total money stays the same.'
                : 'Use this for an old mistake. Nothing is added to reports or spending.'}
          </T>
        </>
      ) : null}
      <Button
        title={same ? 'Confirm balance' : 'Update balance'}
        loading={busy}
        onPress={() => void save()}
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
                    {cfg.kind === 'accounts' ? (
                      <Chip
                        label="Reconcile"
                        icon="scale-balance"
                        onPress={() => setRec({ row: r.row, name: String((r.item as Vals).name) })}
                      />
                    ) : null}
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
            data={d.data}
            onClose={() => setRec(null)}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}
