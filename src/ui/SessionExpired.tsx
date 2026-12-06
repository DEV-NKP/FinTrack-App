import { useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { forget } from '@/services/connect';
import { onAuthExpired, signIn, signOut } from '@/services/google/auth';
import { friendlyError } from '@/services/google/errors';
import { useSession } from '@/state/session';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Logo } from './Logo';
import { Banner, Button, T } from './primitives';

/**
 * Shown over the app when Google asks the user to sign in again (e.g. after about a week).
 * It keeps the connected Sheet: signing in again simply resumes - it never creates a new Sheet.
 */
export function SessionExpired() {
  const { c } = useTheme();
  const qc = useQueryClient();
  const s = useSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(
    () =>
      onAuthExpired(() => {
        if (useSession.getState().spreadsheetId) setOpen(true);
      }),
    [],
  );
  if (!open || !s.spreadsheetId) return null;
  const again = async () => {
    setBusy(true);
    setMsg('');
    try {
      const r = await signIn();
      if (s.email && r.email && s.email.toLowerCase() !== r.email.toLowerCase()) {
        setMsg(
          `You signed in as ${r.email}, but this Sheet belongs to ${s.email}. Sign in with ${s.email}, or switch account below.`,
        );
        await signOut();
        return;
      }
      setOpen(false);
      await qc.invalidateQueries();
    } catch (e) {
      const f = friendlyError(e);
      if (!/cancel/i.test(f.message)) setMsg(f.message);
    } finally {
      setBusy(false);
    }
  };
  const switchAccount = async () => {
    await signOut().catch(() => undefined);
    await forget(s.email ?? undefined);
    s.disconnect();
    setOpen(false);
  };
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: c.bg,
        alignItems: 'center',
        justifyContent: 'center',
        padding: space.xl,
        gap: space.lg,
      }}
    >
      <Logo size={88} />
      <T v="title">Welcome back</T>
      <T muted style={{ textAlign: 'center' }}>
        For your security Google asks you to sign in again from time to time. Your data is safe in your Sheet
        and nothing was lost.
      </T>
      {s.email ? (
        <T v="caption" muted>
          {s.email}
        </T>
      ) : null}
      <Button
        big
        title="Sign in with Google"
        icon="google"
        onPress={() => void again()}
        loading={busy}
        style={{ alignSelf: 'stretch' }}
      />
      {msg ? <Banner tone="warn" title="Check your account" body={msg} /> : null}
      <Button title="Use a different account" variant="ghost" onPress={() => void switchAccount()} />
    </View>
  );
}
