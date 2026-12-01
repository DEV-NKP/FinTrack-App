import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { signOut } from '@/services/google/auth';
import { CACHE_KEY, useConfigActions } from '@/state/data';
import { useDerived } from '@/state/derived';
import { ThemeMode, usePrefs } from '@/state/prefs';
import { useSession } from '@/state/session';
import { accents } from '@/theme/tokens';
import { ChipPicker, NumberField, SelectField, Segmented, SwitchRow, TextField } from '@/ui/fields';
import { Button, Card, Chip, Divider, Screen, SectionTitle, T } from '@/ui/primitives';
import { useToast } from '@/ui/toast';
import { SheetConfig } from '@/types';
import { Pressable } from 'react-native';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function Settings() {
  const router = useRouter(); const toast = useToast(); const p = usePrefs(); const { d } = useDerived(); const session = useSession(); const save = useConfigActions();
  const [cfg, setCfg] = useState<SheetConfig | null>(null); const [ef, setEf] = useState<number | null>(null); const [bio, setBio] = useState(true);
  useEffect(() => { if (d && !cfg) { setCfg(d.cfg); setEf(d.data.emergencyFundSaved); } }, [d, cfg]);
  useEffect(() => { void (async () => setBio((await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync())))(); }, []);
  const accounts = d?.data.accounts.map((a) => a.name) ?? [];
  const toggleLock = async (on: boolean) => {
    if (on) { const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm to enable app lock' }); if (!r.success) return; }
    p.set({ lockEnabled: on });
  };
  return (
    <Screen title="Settings" back={() => router.back()}>
      <SectionTitle>Appearance</SectionTitle>
      <Card style={{ gap: 12 }}>
        <Segmented<ThemeMode> options={['system', 'light', 'dark', 'amoled']} value={p.themeMode} onChange={(v) => p.set({ themeMode: v })} />
        <T v="caption" muted>Accent colour</T>
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>{accents.map((a) => (
          <Pressable key={a} accessibilityRole="button" accessibilityLabel={`Accent ${a}`} onPress={() => p.set({ accent: a })} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: a, borderWidth: p.accent === a ? 4 : 0, borderColor: '#FFFFFF88' }} />))}</View>
        <SwitchRow label="Compact density" value={p.compact} onChange={(v) => p.set({ compact: v })} />
      </Card>

      <SectionTitle>Numbers & region</SectionTitle>
      <Card style={{ gap: 8 }}>
        <TextField label="Currency symbol" value={p.currencySymbol} onChangeText={(v) => p.set({ currencySymbol: v.slice(0, 4) })} autoCapitalize="none" />
        <SwitchRow label="Lakh / crore grouping" hint="12,34,567 instead of 1,234,567" value={p.lakhCrore} onChange={(v) => p.set({ lakhCrore: v })} />
        <SwitchRow label="Bangla digits" hint="১২৩ instead of 123" value={p.bnDigits} onChange={(v) => p.set({ bnDigits: v })} />
        <SwitchRow label="Hide amounts" hint="Masks balances everywhere" value={p.hideAmounts} onChange={(v) => p.set({ hideAmounts: v })} />
        <SelectField label="Fiscal year starts in" value={MONTHS[p.fiscalStartMonth - 1]!} options={MONTHS} onChange={(v) => p.set({ fiscalStartMonth: MONTHS.indexOf(v) + 1 })} />
      </Card>

      <SectionTitle>Defaults</SectionTitle>
      <Card style={{ gap: 8 }}>
        <SelectField label="Default account for new entries" value={p.defaultAccount} options={accounts} onChange={(v) => p.set({ defaultAccount: v })} allowEmpty="First account" />
        <SelectField label="Default payment method" value={p.defaultPayment} options={d?.data.payments.map((x) => x.name) ?? []} onChange={(v) => p.set({ defaultPayment: v })} allowEmpty="None" />
        <T v="caption" muted>Safe-to-spend ignores these accounts (e.g. savings / emergency fund):</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{accounts.map((a) => <Chip key={a} label={a} selected={p.safeExclude.includes(a)} onPress={() => p.set({ safeExclude: p.safeExclude.includes(a) ? p.safeExclude.filter((x) => x !== a) : [...p.safeExclude, a] })} />)}</View>
      </Card>

      <SectionTitle>Sheet rules (saved in your Sheet)</SectionTitle>
      {cfg ? (
        <Card style={{ gap: 4 }}>
          <NumberField label="Budget warning at" percent suffix="%" value={cfg.warnThreshold} onChange={(n) => setCfg({ ...cfg, warnThreshold: n })} />
          <NumberField label="Emergency fund target" suffix="months of expenses" value={cfg.efMonths} onChange={(n) => setCfg({ ...cfg, efMonths: n })} />
          <NumberField label="Target savings rate" percent suffix="%" value={cfg.saveRate} onChange={(n) => setCfg({ ...cfg, saveRate: n })} />
          <NumberField label="Investment maturity alert" suffix="days before" value={cfg.investAlertDays} onChange={(n) => setCfg({ ...cfg, investAlertDays: Math.round(n) })} />
          <NumberField label="Bill / EMI due alert" suffix="days before" value={cfg.dueAlertDays} onChange={(n) => setCfg({ ...cfg, dueAlertDays: Math.round(n) })} />
          <NumberField label="Reconciliation tolerance" value={cfg.reconcileTolerance} onChange={(n) => setCfg({ ...cfg, reconcileTolerance: n })} />
          <Button title="Save to Sheet" onPress={() => save.mutate({ kind: 'config', v: cfg })} loading={save.isPending} />
          <View style={{ height: 8 }} />
          <NumberField label="Emergency fund saved so far" value={ef ?? 0} onChange={setEf} />
          <Button title="Save emergency fund" variant="soft" onPress={() => save.mutate({ kind: 'ef', v: ef ?? 0 })} />
        </Card>) : null}

      <SectionTitle>Security & privacy</SectionTitle>
      <Card style={{ gap: 8 }}>
        <SwitchRow label="App lock (biometric / device PIN)" hint={bio ? 'Locks when you leave the app' : 'Set up a fingerprint, face or PIN on this device first'} value={p.lockEnabled} onChange={(v) => void toggleLock(v)} />
        {p.lockEnabled ? <ChipPicker label="Lock after" value={String(p.lockAfterSec)} options={['0', '30', '300']} onChange={(v) => p.set({ lockAfterSec: Number(v) })} /> : null}
        <T v="caption" muted>0 = immediately · 30 = 30 seconds · 300 = 5 minutes. The app switcher preview is always hidden.</T>
        <Divider />
        <Button title="Clear offline cache on this phone" variant="soft" onPress={() => { void AsyncStorage.removeItem(CACHE_KEY); toast('Offline snapshot cleared'); }} />
      </Card>

      <SectionTitle>Your Sheet</SectionTitle>
      <Card style={{ gap: 8 }}>
        <T muted>Signed in as {session.email ?? 'Google account'}</T>
        <Button title="Open in Google Sheets" variant="soft" onPress={() => session.spreadsheetUrl && void Linking.openURL(session.spreadsheetUrl)} />
        <Button title="Sheet Doctor" variant="soft" onPress={() => router.push('/doctor' as never)} />
        <Button title="Switch sheet / sign out" variant="danger" onPress={() => { void signOut().finally(() => { session.disconnect(); }); }} />
        <T v="caption" muted>Signing out revokes this app's access at Google. Your data stays in your Sheet.</T>
      </Card>
      <Button title="Reset app preferences" variant="ghost" onPress={() => { p.reset(); toast('Preferences reset'); }} />
    </Screen>
  );
}
