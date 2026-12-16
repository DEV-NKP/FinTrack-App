import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KScrollView } from '@/lib/keyboard';
import * as Crypto from 'expo-crypto';
import { resolveCategory } from '@/domain/aggregate';
import { accountIcon, paymentIcon } from '@/domain/categoryMeta';
import { useCatStyle } from '@/features/catstyle';
import { parseEntries } from '@/domain/nlEntry';
import { parseSms } from '@/domain/parse';
import { nlContextOf } from '@/state/nlContext';
import { todayIso } from '@/lib/dates';
import { useTxActions } from '@/state/data';
import { useDerived } from '@/state/derived';
import { usePrefs } from '@/state/prefs';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ChipPicker, DateField, NumberField, Segmented, TextField } from '@/ui/fields';
import { Button, Chip, Screen, SectionTitle, Skeleton, T } from '@/ui/primitives';
import { NewTransaction, TxType } from '@/types';
import { useToast } from '@/ui/toast';

const TYPES: TxType[] = ['Expense', 'Income', 'Transfer', 'Investment'];

export default function AddTransaction() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { d } = useDerived();
  const { add, update, remove } = useTxActions();
  const p = useLocalSearchParams<{
    id?: string;
    dup?: string;
    type?: string;
    amount?: string;
    date?: string;
    payment?: string;
    note?: string;
    account?: string;
    toAccount?: string;
    category?: string;
  }>();
  const prefs = usePrefs();
  const cs = useCatStyle();
  const source = useMemo(() => d?.txs.find((t) => t.id === (p.id ?? p.dup)), [d, p.id, p.dup]);
  const editing = !!p.id && !!source;
  const [f, setF] = useState<NewTransaction | null>(null);
  const [quick, setQuick] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [hint, setHint] = useState('');

  const form: NewTransaction | null =
    f ??
    (d
      ? {
          id: editing ? source!.id : Crypto.randomUUID(),
          date: source?.date ?? p.date ?? todayIso(),
          type: source?.type ?? (p.type as TxType | undefined) ?? 'Expense',
          account: source?.account ?? p.account ?? (prefs.defaultAccount || d.data.accounts[0]?.name || ''),
          toAccount: source?.toAccount ?? p.toAccount ?? '',
          category: source?.category ?? p.category ?? '',
          amount: source?.amount ?? (p.amount ? Number(p.amount) : 0),
          payment: source?.payment ?? p.payment ?? (prefs.defaultPayment || ''),
          note: source?.note ?? p.note ?? '',
        }
      : null);
  const templates = useMemo(() => {
    if (!d) return [];
    const reg = d.recurring
      .filter((r) => r.type === 'Expense')
      .map((r) => ({
        label: r.name,
        patch: {
          type: 'Expense' as TxType,
          amount: r.amount,
          account: r.account,
          category: r.category,
          note: r.name,
          payment: '',
        },
      }));
    const seen = new Set<string>();
    const rec: typeof reg = [];
    for (const t of d.txs) {
      if (t.type !== 'Expense' || !t.note || seen.has(t.note) || reg.some((r) => r.label === t.note))
        continue;
      seen.add(t.note);
      rec.push({
        label: t.note,
        patch: {
          type: 'Expense',
          amount: t.amount,
          account: t.account,
          category: t.category,
          note: t.note,
          payment: t.payment,
        },
      });
      if (rec.length >= 5) break;
    }
    return [...reg.slice(0, 5), ...rec];
  }, [d]);
  if (!d || !form)
    return (
      <Screen title="New transaction">
        <Skeleton />
      </Screen>
    );
  const set = (patch: Partial<NewTransaction>) => setF({ ...form, ...patch });
  const accounts = d.data.accounts.map((a) => a.name),
    methods = d.data.payments.map((m) => m.name);
  const cats = d.data.categories
    .filter((x) => x.type === (form.type === 'Income' ? 'Income' : 'Expense'))
    .map((x) => x.name);
  const auto = resolveCategory({ type: form.type, category: '', note: form.note }, d.data.keywords);

  /** Fills the form from the first entry found in the typed sentence. */
  const fillFromText = () => {
    const dr = parseEntries(quick, nlContextOf(d, prefs))[0];
    if (!dr) return;
    setF({
      ...form,
      type: dr.type,
      amount: dr.amount || form.amount,
      account: dr.account || form.account,
      toAccount: dr.toAccount || form.toAccount,
      category: dr.category || form.category,
      payment: dr.payment || form.payment,
      note: dr.note || form.note,
      date: dr.date,
    });
    setHint(dr.warnings[0] ?? 'Filled from your text - please check');
  };
  const apply = (dr: NonNullable<ReturnType<typeof parseSms>>) => {
    setF({
      ...form,
      type: dr.type,
      amount: dr.amount ?? form.amount,
      account: dr.account ?? form.account,
      toAccount: dr.toAccount ?? form.toAccount,
      payment: dr.payment ?? form.payment,
      note: dr.note || form.note,
      date: dr.date ?? form.date,
    });
    setHint(dr.hint ?? 'Filled from your text - please check');
  };
  const pasteSms = async () => {
    const text = await Clipboard.getStringAsync();
    const dr = text ? parseSms(text, d.data.accounts, todayIso()) : null;
    if (dr) apply(dr);
    else toast('No amount found in the clipboard text', { tone: 'error' });
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!(form.amount > 0) && form.type !== 'Investment') e.amount = 'Enter an amount greater than 0';
    if (form.type === 'Investment' && form.amount === 0) e.amount = 'Enter an amount (negative = cash-in)';
    if (!form.account) e.account = 'Choose an account';
    if (form.type === 'Transfer' && (!form.toAccount || form.toAccount === form.account))
      e.toAccount = 'Pick a different destination account';
    if (!form.date) e.date = 'Pick a date';
    setErrors(e);
    if (Object.keys(e).length) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setSaving(true);
    const out: NewTransaction = {
      ...form,
      toAccount: form.type === 'Transfer' ? form.toAccount : '',
      category: form.type === 'Expense' || form.type === 'Income' ? form.category : '',
    };
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
    if (editing) await update(out);
    else await add(out);
    toast(editing ? 'Updated' : 'Saved');
  };

  return (
    <Screen
      title={editing ? 'Edit transaction' : 'New transaction'}
      back={() => router.back()}
      scroll={false}
    >
      <KScrollView
        contentContainerStyle={{ padding: space.xl, gap: space.lg, paddingBottom: 40 + insets.bottom }}
      >
        <View style={{ gap: 8 }}>
          <TextField
            label="Quick entry (e.g. “bkash 450 pathao” or “salary 85k bank”)"
            value={quick}
            onChangeText={setQuick}
            autoCapitalize="none"
            placeholder="Type, then tap Fill"
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              title="Fill"
              icon="auto-fix"
              variant="soft"
              onPress={() => quick && fillFromText()}
              style={{ flex: 1 }}
            />
            <Button
              title="Voice / many"
              icon="microphone-outline"
              variant="soft"
              onPress={() => router.push('/quick' as never)}
              style={{ flex: 1 }}
            />
            <Button
              title="Paste SMS"
              icon="message-text-outline"
              variant="soft"
              onPress={() => void pasteSms()}
              style={{ flex: 1 }}
            />
          </View>
          {hint ? (
            <T v="caption" color={c.warn}>
              {hint}
            </T>
          ) : null}
        </View>
        {!editing && templates.length ? (
          <>
            <SectionTitle>Quick templates</SectionTitle>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {templates.map((t) => (
                <Chip key={t.label} label={`${t.label}`} onPress={() => set(t.patch)} />
              ))}
            </ScrollView>
          </>
        ) : null}
        <Segmented
          options={TYPES}
          value={form.type}
          onChange={(v) => set({ type: v, category: '' })}
          colors={{ Income: c.income, Expense: c.expense, Transfer: c.info, Investment: c.invest }}
        />
        <NumberField
          opsBar
          label="Amount (you can type 100+120)"
          value={form.amount}
          onChange={(n) => set({ amount: n })}
          error={errors.amount}
        />
        <DateField label="Date" value={form.date} onChange={(v) => set({ date: v })} error={errors.date} />
        <ChipPicker
          label={form.type === 'Transfer' ? 'From account' : 'Account'}
          value={form.account}
          options={accounts}
          onChange={(v) => set({ account: v })}
          iconFor={(n) => accountIcon(d.data.accounts.find((a) => a.name === n)?.type ?? 'Bank', n)}
        />
        {errors.account ? (
          <T v="caption" color={c.expense}>
            {errors.account}
          </T>
        ) : null}
        {form.type === 'Transfer' ? (
          <>
            <ChipPicker
              label="To account"
              value={form.toAccount}
              options={accounts.filter((a) => a !== form.account)}
              onChange={(v) => set({ toAccount: v })}
              iconFor={(n) => accountIcon(d.data.accounts.find((a) => a.name === n)?.type ?? 'Bank', n)}
            />
            {errors.toAccount ? (
              <T v="caption" color={c.expense}>
                {errors.toAccount}
              </T>
            ) : null}
          </>
        ) : null}
        {form.type === 'Expense' || form.type === 'Income' ? (
          <ChipPicker
            label={`Category (Auto picks: ${auto})`}
            value={form.category}
            options={cats}
            onChange={(v) => set({ category: v })}
            allowNone
            iconFor={cs.icon}
          />
        ) : null}
        <ChipPicker
          label="Payment method"
          value={form.payment}
          options={methods}
          onChange={(v) => set({ payment: v })}
          allowNone
          iconFor={paymentIcon}
        />
        <TextField
          label="Note"
          value={form.note}
          onChangeText={(v) => set({ note: v })}
          placeholder="e.g. Pathao ride to office"
        />
        {form.type === 'Investment' ? (
          <T v="caption" muted>
            Investment = money moved into DPS/FDR etc. Use a negative amount when you cash one in.
          </T>
        ) : null}
        <Button
          big
          title={editing ? 'Save changes' : 'Save transaction'}
          icon="check"
          onPress={() => void save()}
          loading={saving}
        />
        {editing ? (
          <Button
            title="Delete transaction"
            icon="trash-can-outline"
            variant="danger"
            onPress={() => {
              router.back();
              void remove(form);
            }}
          />
        ) : null}
      </KScrollView>
    </Screen>
  );
}
