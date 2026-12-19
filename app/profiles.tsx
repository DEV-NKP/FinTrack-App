import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { useAllQueue } from '@/hooks/useQueue';
import { fmtDate } from '@/lib/format';
import { connectByUrl, createNewSheet, FoundSheet } from '@/services/connect';
import { friendlyError } from '@/services/google/errors';
import { listVisibleSheets } from '@/services/google/driveFiles';
import { parseSpreadsheetId } from '@/services/google/sheetsApi';
import { activateProfile, addProfile } from '@/services/profiles';
import { validateSheet } from '@/services/sheet/repository';
import { dropQueueFor } from '@/services/sync/offlineQueue';
import { cacheKeyFor } from '@/state/data';
import { Profile, useSession } from '@/state/session';
import { useTheme } from '@/theme/useTheme';
import { TextField } from '@/ui/fields';
import { IconBadge } from '@/ui/Icon';
import { ProfileAvatar } from '@/ui/ProfileSwitcher';
import { Banner, Button, Card, Divider, Row, Screen, SectionTitle, T } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';
import { useToast } from '@/ui/toast';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Mode = 'menu' | 'drive' | 'url';

/** One profile = one Google Sheet in the same Google account (e.g. Niloy, Dipanwita). Switch any time; each keeps its own data. */
export default function Profiles() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const s = useSession();
  const q = useAllQueue();
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState<Mode>('menu');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [drive, setDrive] = useState<FoundSheet[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [rename, setRename] = useState<Profile | null>(null);
  const [newName, setNewName] = useState('');
  const [removing, setRemoving] = useState<Profile | null>(null);

  const close = () => {
    setAdding(false);
    setMode('menu');
    setName('');
    setUrl('');
    setDrive(null);
    setErr('');
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
    } catch (e) {
      const f = friendlyError(e);
      if (!/cancel/i.test(f.message)) setErr(f.message);
    } finally {
      setBusy(false);
    }
  };
  const need = (): string | null => {
    const n = name.trim();
    if (!n) {
      setErr('Give this profile a name first, for example the person it is for.');
      return null;
    }
    return n;
  };
  const finish = (n: string, p: { id: string; url: string; version?: string }, fresh: boolean) => {
    const existing = s.profiles.find((x) => x.spreadsheetId === p.id);
    if (existing) {
      activateProfile(existing.id);
      toast(`${existing.name} is already added - switched to it`);
    } else {
      addProfile(n, p, fresh);
      toast(`${n} added`);
    }
    close();
    router.replace('/');
  };

  const create = () => {
    const n = need();
    if (!n) return;
    void run(async () => {
      const p = await createNewSheet(n);
      finish(n, p, true);
    });
  };
  const loadDrive = () => {
    const n = need();
    if (!n) return;
    setMode('drive');
    void run(async () => {
      const known = new Set(s.profiles.map((p) => p.spreadsheetId));
      const cand = (await listVisibleSheets()).filter((x) => !known.has(x.id)).slice(0, 10);
      const checked = await Promise.all(
        cand.map(async (x): Promise<FoundSheet | null> => {
          try {
            const r = await validateSheet(x.id);
            return r.ok ? { ...x, version: r.templateVersion } : null;
          } catch {
            return null;
          }
        }),
      );
      setDrive(checked.filter((x): x is FoundSheet => !!x));
    });
  };
  const byUrl = () => {
    const n = need();
    if (!n) return;
    void run(async () => {
      const id = parseSpreadsheetId(url);
      if (!id) throw new Error('That does not look like a Google Sheets link.');
      const { pointer, report } = await connectByUrl(id);
      if (!report.ok)
        throw new Error('This Sheet does not match the FinTrack template, so it was not added.');
      finish(n, pointer, false);
    });
  };
  const doRename = () => {
    if (rename) {
      s.renameProfile(rename.id, newName);
      setRename(null);
    }
  };
  const doRemove = async () => {
    if (!removing) return;
    const gone = removing;
    setRemoving(null);
    if (gone.id === s.activeProfileId) {
      const other = s.profiles.find((p) => p.id !== gone.id);
      if (other) activateProfile(other.id);
    }
    s.removeProfile(gone.id);
    await dropQueueFor(gone.spreadsheetId);
    await AsyncStorage.removeItem(cacheKeyFor(gone.spreadsheetId));
    toast(`${gone.name} removed from this phone`);
  };
  const waiting = (p: Profile) => q.pending.filter((o) => o.sheetId === p.spreadsheetId).length;

  return (
    <Screen
      title="Profiles & Sheets"
      subtitle="One profile = one Google Sheet"
      back={() => router.back()}
      noSearch
    >
      <Banner
        tone="info"
        title="Track more than one person"
        body="Each profile has its own Google Sheet in your Drive, for example one for you and one for your spouse. Tap a profile to switch. Their data is never mixed."
      />
      <SectionTitle icon="account-multiple-outline">Your profiles</SectionTitle>
      <Card style={{ paddingVertical: 2 }}>
        {s.profiles.map((p, i) => (
          <View key={p.id}>
            {i ? <Divider /> : null}
            <Row
              title={p.name}
              subtitle={
                p.id === s.activeProfileId
                  ? 'Open now'
                  : waiting(p)
                    ? `${waiting(p)} change(s) waiting to sync`
                    : 'Tap to switch'
              }
              left={<ProfileAvatar name={p.name} />}
              right={
                p.id === s.activeProfileId ? <IconBadge name="check" color={c.income} size={30} /> : undefined
              }
              onPress={() => {
                activateProfile(p.id);
                router.replace('/');
              }}
              onLongPress={() => {
                setRename(p);
                setNewName(p.name);
              }}
            />
            <View
              style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 10, paddingLeft: 52 }}
            >
              <Button
                title="Rename"
                variant="soft"
                onPress={() => {
                  setRename(p);
                  setNewName(p.name);
                }}
                style={{ flexGrow: 1, flexBasis: 110, minHeight: 40 }}
              />
              <Button
                title="Open Sheet"
                variant="soft"
                onPress={() =>
                  void Linking.openURL(
                    p.url || `https://docs.google.com/spreadsheets/d/${p.spreadsheetId}/edit`,
                  )
                }
                style={{ flexGrow: 1, flexBasis: 110, minHeight: 40 }}
              />
              {s.profiles.length > 1 ? (
                <Button
                  title="Remove"
                  variant="ghost"
                  onPress={() => setRemoving(p)}
                  style={{ minHeight: 40 }}
                />
              ) : null}
            </View>
          </View>
        ))}
      </Card>
      <Button big title="Add another profile" icon="account-plus-outline" onPress={() => setAdding(true)} />
      <T v="caption" muted style={{ textAlign: 'center' }}>
        Removing a profile only forgets it on this phone. Its Sheet stays safe in Google Drive.
      </T>

      <Sheet visible={adding} onClose={close} title="Add a profile" tall>
        <TextField
          label="Profile name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Dipanwita"
          autoCapitalize="words"
        />
        {mode === 'menu' ? (
          <>
            <Button
              title="Create a new Sheet for this profile"
              icon="plus-circle-outline"
              onPress={create}
              loading={busy}
            />
            <Button
              title="Use a FinTrack Sheet from my Drive"
              icon="google-drive"
              variant="soft"
              onPress={loadDrive}
            />
            <Button
              title="Paste a Sheet link"
              icon="link-variant"
              variant="soft"
              onPress={() => {
                if (need()) setMode('url');
              }}
            />
          </>
        ) : null}
        {mode === 'drive' ? (
          <>
            {busy && !drive ? <T muted>Looking in your Drive…</T> : null}
            {drive && !drive.length ? (
              <Banner
                tone="info"
                title="No other FinTrack Sheets found"
                body="Create a new Sheet instead, or paste a link to an existing one."
              />
            ) : null}
            {drive?.map((x, i) => (
              <View key={x.id}>
                {i ? <Divider /> : null}
                <Row
                  title={x.name}
                  subtitle={
                    x.modifiedTime ? `Last changed ${fmtDate(x.modifiedTime.slice(0, 10))}` : undefined
                  }
                  left={<IconBadge name="google-spreadsheet" color={c.income} size={40} round={false} />}
                  chevron
                  onPress={() =>
                    finish(
                      name.trim(),
                      {
                        id: x.id,
                        url: x.webViewLink ?? `https://docs.google.com/spreadsheets/d/${x.id}/edit`,
                        version: x.version,
                      },
                      false,
                    )
                  }
                />
              </View>
            ))}
            <Button
              title="Back"
              variant="ghost"
              onPress={() => {
                setMode('menu');
                setDrive(null);
              }}
            />
          </>
        ) : null}
        {mode === 'url' ? (
          <>
            <TextField
              label="Google Sheet link"
              value={url}
              onChangeText={setUrl}
              placeholder="https://docs.google.com/spreadsheets/d/…"
              autoCapitalize="none"
            />
            <Button title="Add this Sheet" onPress={byUrl} loading={busy} disabled={!url.trim()} />
            <Button title="Back" variant="ghost" onPress={() => setMode('menu')} />
          </>
        ) : null}
        {err ? <Banner tone="bad" title="Could not add the profile" body={err} /> : null}
      </Sheet>

      <Sheet visible={!!rename} onClose={() => setRename(null)} title="Rename profile">
        <TextField label="Profile name" value={newName} onChangeText={setNewName} autoCapitalize="words" />
        <Button title="Save" onPress={doRename} disabled={!newName.trim()} />
      </Sheet>

      <Sheet visible={!!removing} onClose={() => setRemoving(null)} title={`Remove ${removing?.name ?? ''}?`}>
        <Banner
          tone="warn"
          title="Your Sheet is not deleted"
          body="This only removes the profile from this phone. You can add the same Sheet back any time from your Drive."
        />
        <Button title="Yes, remove from this phone" variant="danger" onPress={() => void doRemove()} />
        <Button title="Cancel" variant="ghost" onPress={() => setRemoving(null)} />
      </Sheet>
    </Screen>
  );
}
