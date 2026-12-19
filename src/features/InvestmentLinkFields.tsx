import * as Crypto from 'expo-crypto';
import React, { useState } from 'react';
import { View } from 'react-native';
import { InvestmentView } from '@/domain/investments';
import { money } from '@/lib/format';
import { useRepo, useTable, useTxActions } from '@/state/data';
import { useFormatPrefs } from '@/state/prefs';
import { AccountDef, CategoryDef, Investment, InvestmentLink, RenewMode } from '@/types';
import { NumberField, SelectField, SwitchRow } from '@/ui/fields';
import { Banner, Button, Card, T } from '@/ui/primitives';

const NOT_LINKED = 'Not linked';
const DEFAULT_ACCOUNT = 'My default account';
const MATURITY_CHOICES: [RenewMode, string][] = [
  ['None', 'Pay into my bank and close it'],
  ['Principal', 'Renew the principal, interest goes to my bank'],
  ['Principal + interest', 'Renew with the interest added'],
];

/** The "Bank account" part of the investment form: choose where the money moves and what happens at maturity. */
export function InvestmentLinkFields({
  link,
  onChange,
  accounts,
  isDps,
}: {
  link: InvestmentLink;
  onChange: (l: InvestmentLink) => void;
  accounts: AccountDef[];
  isDps: boolean;
}) {
  const names = accounts.map((a) => a.name);
  const linked = !!link.bank;
  const choice = MATURITY_CHOICES.find((c) => c[0] === link.renew)?.[1] ?? MATURITY_CHOICES[0]![1];

  if (isDps)
    return (
      <Card style={{ gap: 10 }}>
        <T v="headline">Monthly instalments</T>
        <T v="caption" muted>
          A DPS works like a recurring payment: each month's instalment appears under Due payments on its
          date, with a reminder. Tap Paid and it is recorded, dated on the due date. Nothing to type by hand.
        </T>
        <SwitchRow
          label="Track every monthly instalment"
          hint="Turn off only if you want to record the instalments yourself."
          value={link.recordPayments}
          onChange={(v) => onChange({ ...link, recordPayments: v })}
        />
        {link.recordPayments ? (
          <>
            <SelectField
              label="Instalments are paid from"
              value={link.bank || DEFAULT_ACCOUNT}
              options={[DEFAULT_ACCOUNT, ...names]}
              onChange={(v) => onChange({ ...link, bank: v === DEFAULT_ACCOUNT ? '' : v })}
            />
            <SwitchRow
              label="Ask me before each instalment"
              hint="Each month shows as due, with a Paid button. Off: it is recorded by itself on the date."
              value={link.confirmInstalments ?? true}
              onChange={(v) => onChange({ ...link, confirmInstalments: v })}
            />
            <SwitchRow
              label="Include months since the start date"
              hint="On: every instalment from the start date shows as due (months you already typed by hand are recognised and skipped). Off: only from today."
              value={link.fromStart ?? true}
              onChange={(v) => onChange({ ...link, fromStart: v })}
            />
          </>
        ) : null}
        {linked ? (
          <>
            <SwitchRow
              label="Return the principal to the bank at maturity"
              hint="Turn off if the money never left your bank balance in this app"
              value={link.returnPrincipal}
              onChange={(v) => onChange({ ...link, returnPrincipal: v })}
            />
            <SwitchRow
              label="Ask me how much the bank paid at maturity"
              hint="Tax and fees change the amount. It shows as due until you type what you got. Off: an estimate is added automatically."
              value={link.confirmPayout ?? false}
              onChange={(v) => onChange({ ...link, confirmPayout: v })}
            />
          </>
        ) : (
          <T v="caption" muted>
            Choose the account above to also have the payout recorded when this DPS matures.
          </T>
        )}
      </Card>
    );

  return (
    <Card style={{ gap: 10 }}>
      <T v="headline">Bank account</T>
      <T v="caption" muted>
        Link a bank so FinTrack keeps its balance right: the amount leaves the bank on the start date, and the
        payout arrives when this matures.
      </T>
      <SelectField
        label="Bank / account"
        value={link.bank || NOT_LINKED}
        options={[NOT_LINKED, ...names]}
        onChange={(v) => onChange({ ...link, bank: v === NOT_LINKED ? '' : v })}
      />
      {linked ? (
        <>
          <SwitchRow
            label="Take the amount out of the bank"
            hint="Recorded on the start date"
            value={link.recordPayments}
            onChange={(v) => onChange({ ...link, recordPayments: v })}
          />
          <SwitchRow
            label="Return the principal to the bank at maturity"
            hint="Turn off if the money never left your bank balance in this app"
            value={link.returnPrincipal}
            onChange={(v) => onChange({ ...link, returnPrincipal: v })}
          />
          <SwitchRow
            label="Ask me how much the bank paid at maturity"
            hint="Tax and fees change the amount. It shows as due until you type what you got. Off: an estimate is added automatically."
            value={link.confirmPayout ?? false}
            onChange={(v) => onChange({ ...link, confirmPayout: v })}
          />
          <SelectField
            label="At maturity"
            value={choice}
            options={MATURITY_CHOICES.map((c) => c[1])}
            onChange={(v) =>
              onChange({ ...link, renew: MATURITY_CHOICES.find((c) => c[1] === v)?.[0] ?? 'None' })
            }
          />
        </>
      ) : null}
    </Card>
  );
}

/** Closes an investment early or on time: you type what the bank really paid, and it goes straight into the bank account. */
export function CloseInvestment({
  investment,
  view,
  link,
  accounts,
  categories,
  today,
  onDone,
  onCancel,
}: {
  investment: Investment;
  view: InvestmentView;
  link?: InvestmentLink;
  accounts: AccountDef[];
  categories: CategoryDef[];
  today: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const fmt = useFormatPrefs();
  const repo = useRepo();
  const { add } = useTxActions();
  const table = useTable('investments');
  const show = (n: number) => money(n, { ...fmt, hideAmounts: false, decimals: 2 });
  const matured = view.maturity <= today;
  const suggested = matured ? view.netMaturity : view.investedToDate + view.accrued * (1 - view.taxRate);
  const [bank, setBank] = useState(
    link?.bank || accounts.find((a) => a.type === 'Bank')?.name || accounts[0]?.name || '',
  );
  const [received, setReceived] = useState(Math.round(suggested * 100) / 100);
  const [busy, setBusy] = useState(false);

  const principal = (link?.returnPrincipal ?? true) ? view.investedToDate : 0;
  const interest = Math.round((received - principal) * 100) / 100;
  const hasCategory = (type: 'Income' | 'Expense', name: string) =>
    categories.some((c) => c.type === type && c.name === name);
  const label = `${investment.type} ${investment.name}`;

  const close = async () => {
    setBusy(true);
    const tx = { toAccount: '', payment: '', date: today, account: bank };
    if (principal > 0)
      await add({
        ...tx,
        id: Crypto.randomUUID(),
        type: 'Investment',
        category: '',
        amount: -principal,
        note: `${label} closed: principal back`,
      });
    if (interest > 0)
      await add({
        ...tx,
        id: Crypto.randomUUID(),
        type: 'Income',
        category: hasCategory('Income', 'Investment Returns') ? 'Investment Returns' : '',
        amount: interest,
        note: `${label} closed: interest after tax`,
      });
    if (interest < 0)
      await add({
        ...tx,
        id: Crypto.randomUUID(),
        type: 'Expense',
        category: hasCategory('Expense', 'Bank Charges & Fees') ? 'Bank Charges & Fees' : '',
        amount: -interest,
        note: `${label} closed: charges / lower payout`,
      });
    await repo?.saveInvestmentLink(`${investment.name.trim().toLowerCase()}|${investment.start}`, null);
    const ok = await table.remove(investment.row);
    setBusy(false);
    if (ok) onDone();
  };

  return (
    <View style={{ gap: 12 }}>
      <Banner
        tone="info"
        title={matured ? 'This has matured' : 'Closing before maturity'}
        body={`Type the amount your bank actually paid. FinTrack adds it to the account you choose and removes ${investment.name} from your investments.`}
      />
      <SelectField
        label="Money goes to"
        value={bank}
        options={accounts.map((a) => a.name)}
        onChange={setBank}
      />
      <NumberField opsBar label="Amount received" value={received} onChange={setReceived} />
      <T muted>Expected after tax: {show(suggested)}</T>
      <Card style={{ gap: 4 }}>
        <T>Principal back to bank: {show(principal)}</T>
        <T>
          {interest >= 0 ? 'Interest received' : 'Lower than your deposit'}: {show(Math.abs(interest))}
        </T>
      </Card>
      <Button
        title="Receive in bank and close"
        icon="bank-transfer-in"
        onPress={() => void close()}
        loading={busy}
        disabled={!bank || !(received > 0)}
      />
      <Button title="Cancel" variant="ghost" onPress={onCancel} />
    </View>
  );
}
