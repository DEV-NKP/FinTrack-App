import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { KeyboardAvoid, KScrollView, notifyInputFocus } from '@/lib/keyboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fmtDate } from '@/lib/format';
import {
  connectByUrl,
  continueWithGoogle,
  createNewSheet,
  FoundSheet,
  Pointer,
  recallProfiles,
  remember,
} from '@/services/connect';
import { signIn, signedInEmail } from '@/services/google/auth';
import { friendlyError } from '@/services/google/errors';
import { parseSpreadsheetId } from '@/services/google/sheetsApi';
import { DoctorIssue } from '@/services/sheet/repository';
import { useSession } from '@/state/session';
import { radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { IconBadge, Icon } from '@/ui/Icon';
import { Logo } from '@/ui/Logo';
import { Banner, Button, Card, Divider, Row, T } from '@/ui/primitives';

type Stage = 'start' | 'choose' | 'none';
const POINTS: [string, string][] = [
  ['google-spreadsheet', 'Your data lives in a Google Sheet in your own Drive'],
  ['lock-outline', 'No servers, no ads, no tracking'],
  ['wifi-off', 'Works offline and syncs when you are back'],
];

export default function Connect() {
  const { c } = useTheme();
  const connect = useSession((s) => s.connect);
  const [stage, setStage] = useState<Stage>('start');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ title: string; message: string } | null>(null);
  const [email, setEmail] = useState<string | undefined>();
  const [found, setFound] = useState<FoundSheet[]>([]);
  const [showUrl, setShowUrl] = useState(false);
  const [url, setUrl] = useState('');
  const [issues, setIssues] = useState<DoctorIssue[]>([]);

  const finish = async (p: Pointer, who?: string) => {
    await remember(who ?? email, p);
    useSession.getState().restoreProfiles(await recallProfiles(who ?? email)); // bring back every profile this account had here
    connect(p.id, p.url, who ?? email, p.version);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    setIssues([]);
    try {
      await fn();
    } catch (e) {
      const f = friendlyError(e);
      if (!/cancel/i.test(f.message)) setErr({ title: f.title, message: f.message });
    } finally {
      setBusy(false);
    }
  };

  const google = () =>
    run(async () => {
      const o = await continueWithGoogle();
      setEmail(o.email);
      if (o.kind === 'resume') return finish(o.pointer, o.email);
      if (o.kind === 'choose') {
        setFound(o.sheets);
        setStage('choose');
        return;
      }
      setStage('none');
    });
  const create = () =>
    run(async () => {
      if (!email) await signIn();
      const p = await createNewSheet();
      await finish(p, email ?? (await signedInEmail()));
    });
  const byUrl = () =>
    run(async () => {
      const id = parseSpreadsheetId(url);
      if (!id) throw new Error('That does not look like a Google Sheets link.');
      if (!email) {
        const r = await signIn();
        setEmail(r.email);
      }
      const { pointer, report } = await connectByUrl(id);
      setIssues(report.issues);
      if (!report.ok)
        throw new Error(
          'This Sheet does not match the FinTrack template, so it was not connected. Details are shown below.',
        );
      await finish(pointer, email ?? (await signedInEmail()));
    });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoid>
        <KScrollView
          contentContainerStyle={{ padding: space.xl, gap: space.lg, flexGrow: 1, justifyContent: 'center' }}
        >
          <View style={{ alignItems: 'center', gap: 10, marginBottom: space.md }}>
            <Logo size={96} />
            <T v="display">FinTrack</T>
            <T muted style={{ textAlign: 'center' }}>
              Your money. Your Google Sheet.
            </T>
          </View>

          {stage === 'start' ? (
            <>
              <Card style={{ gap: 12 }}>
                {POINTS.map(([i, t]) => (
                  <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <IconBadge name={i} color={c.primary} size={38} />
                    <T style={{ flex: 1 }}>{t}</T>
                  </View>
                ))}
              </Card>
              <Button
                big
                title="Continue with Google"
                icon="google"
                onPress={() => void google()}
                loading={busy}
              />
              <T v="caption" muted style={{ textAlign: 'center' }}>
                Already used FinTrack? We will find your existing Sheet. We only create a new one if none
                exists.
              </T>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowUrl(!showUrl)}
                style={{ alignItems: 'center', padding: 8 }}
              >
                <T color={c.primary}>
                  {showUrl ? 'Hide Sheet link option' : 'Have a Sheet link? Connect it'}
                </T>
              </Pressable>
              {showUrl ? (
                <Card style={{ gap: 10 }}>
                  <TextInput
                    value={url}
                    onChangeText={setUrl}
                    placeholder="Paste Google Sheet link"
                    placeholderTextColor={c.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    accessibilityLabel="Google Sheet link"
                    onFocus={notifyInputFocus}
                    style={{
                      backgroundColor: c.surfaceAlt,
                      borderRadius: radius.md,
                      padding: space.lg,
                      color: c.text,
                      fontSize: 16,
                    }}
                  />
                  <Button
                    title="Connect this Sheet"
                    variant="soft"
                    disabled={!url.trim()}
                    loading={busy}
                    onPress={() => void byUrl()}
                  />
                </Card>
              ) : null}
            </>
          ) : null}

          {stage === 'choose' ? (
            <>
              <T v="title">We found {found.length} Sheets</T>
              <T muted>Choose the one to continue with{email ? ` (${email})` : ''}.</T>
              <Card style={{ paddingVertical: 2 }}>
                {found.map((s, i) => (
                  <View key={s.id}>
                    {i ? <Divider /> : null}
                    <Row
                      title={s.name}
                      subtitle={
                        s.modifiedTime ? `Last changed ${fmtDate(s.modifiedTime.slice(0, 10))}` : undefined
                      }
                      left={<IconBadge name="google-spreadsheet" color={c.income} size={42} round={false} />}
                      chevron
                      onPress={() =>
                        void run(() =>
                          finish({
                            id: s.id,
                            url: s.webViewLink ?? `https://docs.google.com/spreadsheets/d/${s.id}/edit`,
                            version: s.version,
                          }),
                        )
                      }
                    />
                  </View>
                ))}
              </Card>
              <Button
                title="Create a new Sheet instead"
                variant="soft"
                onPress={() => void create()}
                loading={busy}
              />
            </>
          ) : null}

          {stage === 'none' ? (
            <>
              <Banner
                tone="info"
                title="No FinTrack Sheet found"
                body={`We looked in ${email ?? 'your Google Drive'} and did not find an existing FinTrack Sheet. Create a fresh one now, or go back and use a different Google account.`}
              />
              <Button
                big
                title="Create my Sheet"
                icon="plus-circle-outline"
                onPress={() => void create()}
                loading={busy}
              />
              <Button
                title="Use a different account"
                variant="ghost"
                onPress={() => {
                  setStage('start');
                  setEmail(undefined);
                  setErr(null);
                }}
              />
            </>
          ) : null}

          {err ? <Banner tone="bad" title={err.title} body={err.message} /> : null}
          {issues.map((i, k) => (
            <View key={k} style={{ flexDirection: 'row', gap: 8 }}>
              <Icon
                name={i.level === 'error' ? 'close-circle-outline' : 'information-outline'}
                size={18}
                color={i.level === 'error' ? c.expense : c.warn}
              />
              <T v="caption" style={{ flex: 1 }}>
                {i.message}
              </T>
            </View>
          ))}
          <T v="caption" muted style={{ textAlign: 'center', marginTop: space.md }}>
            If Google says the app is unverified, tap Advanced, then Continue. FinTrack only touches your own
            Sheet.
          </T>
        </KScrollView>
      </KeyboardAvoid>
    </SafeAreaView>
  );
}
