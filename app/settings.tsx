import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { CONFIG } from '@/config';
import { forget } from '@/services/connect';
import { signOut } from '@/services/google/auth';
import { wipeLocalAndSignOut } from '@/services/wipe';
import { CACHE_KEY, cacheKeyFor, useConfigActions } from '@/state/data';
import { deleteSnapshot } from '@/services/snapshotStore';
import { useDerived } from '@/state/derived';
import { AppMode, ThemeMode, usePrefs } from '@/state/prefs';
import { useSession } from '@/state/session';
import { accents } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { NumberField, Segmented, SelectField, SwitchRow, TextField } from '@/ui/fields';
import { Icon, IconBadge } from '@/ui/Icon';
import { Banner, Button, Card, Chip, Divider, Row, Screen, SectionTitle, T } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';
import { useToast } from '@/ui/toast';
import { SheetConfig } from '@/types';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HOUR_NAMES = Array.from(
  { length: 24 },
  (_, h) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? 'AM' : 'PM'}`,
);
const THEMES: [ThemeMode, string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
  ['system', 'Auto'],
  ['amoled', 'Black'],
];
const MODES: [AppMode, string, string][] = [
  ['simple', 'Simple', 'Big buttons, only the basics'],
  ['standard', 'Standard', 'Everyday tools'],
  ['advanced', 'Advanced', 'Every feature'],
];
const SIZES: [string, number][] = [
  ['Normal', 1],
  ['Large', 1.15],
  ['Extra large', 1.3],
];

export default function Settings() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const p = usePrefs();
  const { d } = useDerived();
  const session = useSession();
  const save = useConfigActions();
  const [cfg, setCfg] = useState<SheetConfig | null>(null);
  const [ef, setEf] = useState<number | null>(null);
  const [bio, setBio] = useState(true);
  const [confirmWipe, setConfirmWipe] = useState(false);
  useEffect(() => {
    if (d && !cfg) {
      setCfg(d.cfg);
      setEf(d.data.emergencyFundSaved);
    }
  }, [d, cfg]);
  useEffect(() => {
    void (async () =>
      setBio(
        (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync()),
      ))();
  }, []);
  const accounts = d?.data.accounts.map((a) => a.name) ?? [];
  const toggleLock = async (on: boolean) => {
    if (on) {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm to enable app lock' });
      if (!r.success) return;
    }
    p.set({ lockEnabled: on });
  };
  const signOutOnly = async () => {
    await signOut().catch(() => undefined);
    session.disconnect();
  };
  const switchSheet = async () => {
    await signOut().catch(() => undefined);
    await forget(session.email ?? undefined);
    session.disconnect();
  };
  return (
    <Screen title="Settings" back={() => router.back()}>
      <SectionTitle icon="account-group-outline">Who is it for?</SectionTitle>
      <Card style={{ gap: 12 }}>
        <Segmented<AppMode>
          options={MODES.map((m) => m[0])}
          value={p.mode}
          onChange={(v) => p.set({ mode: v })}
        />
        <T muted>
          {MODES.find((m) => m[0] === p.mode)![2]}.{' '}
          {p.mode === 'simple'
            ? 'Reports and advanced pages are tucked away; everything is still reachable with search.'
            : ''}
        </T>
      </Card>

      <SectionTitle icon="palette-outline">Appearance</SectionTitle>
      <Card style={{ gap: 12 }}>
        <Segmented<ThemeMode>
          options={THEMES.map((t) => t[0])}
          value={p.themeMode}
          onChange={(v) => p.set({ themeMode: v })}
        />
        <T v="caption" muted>
          {THEMES.map((t) => `${t[1]}`).join(' · ')}
        </T>
        <T v="caption" muted>
          Accent colour
        </T>
        <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
          {accents.map((a) => (
            <Pressable
              key={a.value}
              accessibilityRole="button"
              accessibilityLabel={`${a.name} accent${p.accent === a.value ? ', selected' : ''}`}
              onPress={() => p.set({ accent: a.value })}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: a.value,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: p.accent === a.value ? 3 : 0,
                borderColor: c.text,
              }}
            >
              {p.accent === a.value ? <Icon name="check" size={22} color="#FFFFFF" /> : null}
            </Pressable>
          ))}
        </View>
        <T v="caption" muted>
          Text size
        </T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {SIZES.map(([l, v]) => (
            <Chip key={l} label={l} selected={p.textScale === v} onPress={() => p.set({ textScale: v })} />
          ))}
        </View>
        <SwitchRow label="Compact spacing" value={p.compact} onChange={(v) => p.set({ compact: v })} />
        <SwitchRow
          label="Haptic feedback"
          hint="Small vibrations on buttons"
          value={p.haptics}
          onChange={(v) => p.set({ haptics: v })}
        />
      </Card>

      <SectionTitle icon="cash-multiple">Numbers & region</SectionTitle>
      <Card style={{ gap: 8 }}>
        <TextField
          label="Currency symbol"
          value={p.currencySymbol}
          onChangeText={(v) => p.set({ currencySymbol: v.slice(0, 4) })}
          autoCapitalize="none"
        />
        <SwitchRow
          label="Lakh / crore grouping"
          hint="12,34,567 instead of 1,234,567"
          value={p.lakhCrore}
          onChange={(v) => p.set({ lakhCrore: v })}
        />
        <SwitchRow
          label="Show paisa (decimals)"
          hint="৳1,250.50 instead of ৳1,251"
          value={p.decimals === 2}
          onChange={(v) => p.set({ decimals: v ? 2 : 0 })}
        />
        <SwitchRow
          label="Bangla digits"
          hint="১২৩ instead of 123"
          value={p.bnDigits}
          onChange={(v) => p.set({ bnDigits: v })}
        />
        <SwitchRow
          label="Hide amounts"
          hint="Masks balances everywhere"
          value={p.hideAmounts}
          onChange={(v) => p.set({ hideAmounts: v })}
        />
        <SelectField
          label="Fiscal year starts in"
          value={MONTHS[p.fiscalStartMonth - 1]!}
          options={MONTHS}
          onChange={(v) => p.set({ fiscalStartMonth: MONTHS.indexOf(v) + 1 })}
        />
      </Card>

      <SectionTitle icon="tune">Defaults</SectionTitle>
      <Card style={{ gap: 8 }}>
        <SelectField
          label="Default account for new entries"
          value={p.defaultAccount}
          options={accounts}
          onChange={(v) => p.set({ defaultAccount: v })}
          allowEmpty="First account"
        />
        <SelectField
          label="Default payment method"
          value={p.defaultPayment}
          options={d?.data.payments.map((x) => x.name) ?? []}
          onChange={(v) => p.set({ defaultPayment: v })}
          allowEmpty="None"
        />
        <T v="caption" muted>
          Safe-to-spend ignores these accounts (savings, emergency fund):
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {accounts.map((a) => (
            <Chip
              key={a}
              label={a}
              selected={p.safeExclude.includes(a)}
              onPress={() =>
                p.set({
                  safeExclude: p.safeExclude.includes(a)
                    ? p.safeExclude.filter((x) => x !== a)
                    : [...p.safeExclude, a],
                })
              }
            />
          ))}
        </View>
      </Card>

      <SectionTitle icon="bell-outline">Notifications</SectionTitle>
      <Card style={{ paddingVertical: 2 }}>
        <Row
          title="Alerts & reminders"
          subtitle="Low balance, bills due, budgets, goals and your own rules"
          left={<IconBadge name="bell-ring-outline" color={c.accent} size={40} round={false} />}
          chevron
          onPress={() => router.push('/alerts' as never)}
        />
      </Card>

      <SectionTitle icon="calendar-star">Recaps & forecast</SectionTitle>
      <Card style={{ gap: 8 }}>
        <SwitchRow
          label="Weekly recap"
          hint="A short summary of last week"
          value={p.recapWeekly}
          onChange={(v) => p.set({ recapWeekly: v })}
        />
        {p.recapWeekly ? (
          <SelectField
            label="Send it on"
            value={WEEKDAY_NAMES[p.recapWeekday]!}
            options={WEEKDAY_NAMES}
            onChange={(v) => p.set({ recapWeekday: WEEKDAY_NAMES.indexOf(v) })}
          />
        ) : null}
        <SwitchRow
          label="Monthly recap"
          hint="A summary of last month on the 1st"
          value={p.recapMonthly}
          onChange={(v) => p.set({ recapMonthly: v })}
        />
        {p.recapWeekly || p.recapMonthly ? (
          <SelectField
            label="Time of day"
            value={HOUR_NAMES[p.recapHour]!}
            options={HOUR_NAMES}
            onChange={(v) => p.set({ recapHour: HOUR_NAMES.indexOf(v) })}
          />
        ) : null}
        <SwitchRow
          label="Low-balance warning"
          hint="Tell me when the forecast shows my cash running low"
          value={p.forecastAlerts}
          onChange={(v) => p.set({ forecastAlerts: v })}
        />
        <SwitchRow
          label="Run in the background"
          hint="Record automatic payments and send reminders even when the app is closed (this phone only)"
          value={p.backgroundSync}
          onChange={(v) => p.set({ backgroundSync: v })}
        />
      </Card>

      <SectionTitle icon="toggle-switch-outline">Features</SectionTitle>
      <Card style={{ gap: 8 }}>
        <T v="caption" muted>
          Switch on only what you use. Each one adds its own page and report.
        </T>
        <SwitchRow
          label="Income tax estimate"
          hint="Tax-year report and estimate (Bangladesh NBR rules)"
          value={p.taxEnabled}
          onChange={(v) => p.set({ taxEnabled: v })}
        />
        <SwitchRow
          label="Zakat calculator"
          hint="Nisab and 2.5% from your balances, with a report"
          value={p.zakatEnabled}
          onChange={(v) => p.set({ zakatEnabled: v })}
        />
        {p.taxEnabled ? (
          <Button
            title="Open income tax"
            variant="soft"
            icon="file-document-edit-outline"
            onPress={() => router.push('/tax' as never)}
          />
        ) : null}
        {p.zakatEnabled ? (
          <Button
            title="Open Zakat"
            variant="soft"
            icon="hand-heart-outline"
            onPress={() => router.push('/zakat' as never)}
          />
        ) : null}
      </Card>

      <SectionTitle icon="google-spreadsheet">Sheet rules (saved in your Sheet)</SectionTitle>
      {cfg ? (
        <Card style={{ gap: 4 }}>
          <NumberField
            label="Budget warning at"
            percent
            suffix="%"
            value={cfg.warnThreshold}
            onChange={(n) => setCfg({ ...cfg, warnThreshold: n })}
          />
          <NumberField
            label="Emergency fund target"
            suffix="months of expenses"
            value={cfg.efMonths}
            onChange={(n) => setCfg({ ...cfg, efMonths: n })}
          />
          <NumberField
            label="Target savings rate"
            percent
            suffix="%"
            value={cfg.saveRate}
            onChange={(n) => setCfg({ ...cfg, saveRate: n })}
          />
          <NumberField
            label="Investment maturity alert"
            suffix="days before"
            value={cfg.investAlertDays}
            onChange={(n) => setCfg({ ...cfg, investAlertDays: Math.round(n) })}
          />
          <NumberField
            label="Bill / EMI due alert"
            suffix="days before"
            value={cfg.dueAlertDays}
            onChange={(n) => setCfg({ ...cfg, dueAlertDays: Math.round(n) })}
          />
          <NumberField
            label="Reconciliation tolerance"
            value={cfg.reconcileTolerance}
            onChange={(n) => setCfg({ ...cfg, reconcileTolerance: n })}
          />
          <Button
            title="Save to Sheet"
            onPress={() => save.mutate({ kind: 'config', v: cfg })}
            loading={save.isPending}
          />
          <View style={{ height: 8 }} />
          <NumberField label="Emergency fund saved so far" value={ef ?? 0} onChange={setEf} />
          <Button
            title="Save emergency fund"
            variant="soft"
            onPress={() => save.mutate({ kind: 'ef', v: ef ?? 0 })}
          />
        </Card>
      ) : (
        <T muted>Connect and load your Sheet to edit these.</T>
      )}

      <SectionTitle icon="shield-lock-outline">Security & privacy</SectionTitle>
      <Card style={{ gap: 8 }}>
        <SwitchRow
          label="App lock (fingerprint / face / PIN)"
          hint={bio ? 'Locks when you leave the app' : 'Set up a screen lock on this phone first'}
          value={p.lockEnabled}
          onChange={(v) => void toggleLock(v)}
        />
        {p.lockEnabled ? (
          <SelectField
            label="Lock after"
            value={p.lockAfterSec === 0 ? 'Immediately' : p.lockAfterSec === 30 ? '30 seconds' : '5 minutes'}
            options={['Immediately', '30 seconds', '5 minutes']}
            onChange={(v) => p.set({ lockAfterSec: v === 'Immediately' ? 0 : v === '30 seconds' ? 30 : 300 })}
          />
        ) : null}
        <SwitchRow
          label="Privacy screen"
          hint="Hides FinTrack in the recent-apps list and blocks screenshots"
          value={p.privacyScreen}
          onChange={(v) => p.set({ privacyScreen: v })}
        />
        <Divider />
        <Button
          title="Clear offline copy on this phone"
          icon="broom"
          variant="soft"
          onPress={() => {
            void AsyncStorage.multiRemove([
              CACHE_KEY,
              ...(session.spreadsheetId ? [cacheKeyFor(session.spreadsheetId)] : []),
            ]);
            if (session.spreadsheetId) deleteSnapshot(session.spreadsheetId);
            toast('Offline copy cleared');
          }}
        />
      </Card>

      <SectionTitle icon="account-circle-outline">Your Google account & Sheet</SectionTitle>
      <Card style={{ gap: 8 }}>
        <T muted>Signed in as {session.email ?? 'your Google account'}</T>
        <Button
          title="Open in Google Sheets"
          icon="google-spreadsheet"
          variant="soft"
          onPress={() => session.spreadsheetUrl && void Linking.openURL(session.spreadsheetUrl)}
        />
        <Button
          title="Sheet Doctor"
          icon="stethoscope"
          variant="soft"
          onPress={() => router.push('/doctor' as never)}
        />
        <Button
          title="Sign out (keep my Sheet)"
          icon="logout"
          variant="soft"
          onPress={() => void signOutOnly()}
        />
        <T v="caption" muted>
          Next time you sign in with this account, FinTrack finds the same Sheet.
        </T>
        <Button
          title="Profiles & Sheets (switch person / add Sheet)"
          icon="account-switch-outline"
          variant="soft"
          onPress={() => router.push('/profiles' as never)}
        />
        <Button title="Use a different Google account" variant="ghost" onPress={() => void switchSheet()} />
        <Divider />
        <Button
          title="Delete data on this phone and sign out"
          icon="delete-outline"
          variant="danger"
          onPress={() => setConfirmWipe(true)}
        />
        <Button
          title="Data deletion instructions (website)"
          icon="open-in-new"
          variant="ghost"
          onPress={() => void Linking.openURL(CONFIG.links.deleteData)}
        />
      </Card>
      <Button
        title="Reset appearance and options"
        variant="ghost"
        onPress={() => {
          p.reset();
          toast('Options reset');
        }}
      />
      <Sheet visible={confirmWipe} onClose={() => setConfirmWipe(false)} title="Delete data on this phone?">
        <Banner
          tone="warn"
          title="Your Sheet is not deleted"
          body="This removes saved options, the offline copy, alerts and sign-in from this phone and revokes FinTrack's access to your Google account. Your finance data stays in your Google Drive; delete the Sheet there if you want it gone."
        />
        <Button
          title="Yes, delete and sign out"
          variant="danger"
          onPress={() => {
            setConfirmWipe(false);
            void wipeLocalAndSignOut();
          }}
        />
        <Button title="Cancel" variant="ghost" onPress={() => setConfirmWipe(false)} />
      </Sheet>
    </Screen>
  );
}
