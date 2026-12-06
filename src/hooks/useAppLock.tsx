import * as LocalAuthentication from 'expo-local-authentication';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { Button, T } from '@/ui/primitives';

/** Biometric/PIN lock + privacy cover (hides content in the app switcher). */
export function LockGate({ children }: { children: React.ReactNode }) {
  const { lockEnabled, lockAfterSec } = usePrefs();
  const { c } = useTheme();
  const [locked, setLocked] = useState(lockEnabled);
  const [covered, setCovered] = useState(false);
  const left = useRef<number | null>(null);
  const busy = useRef(false);

  const unlock = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock FinTrack',
        disableDeviceFallback: false,
      });
      if (r.success) setLocked(false);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (lockEnabled && locked) void unlock();
  }, [lockEnabled, locked, unlock]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      setCovered(s !== 'active');
      if (s === 'background') left.current = Date.now();
      if (s === 'active' && lockEnabled && left.current && Date.now() - left.current > lockAfterSec * 1000)
        setLocked(true);
      if (s === 'active') left.current = null;
    });
    return () => sub.remove();
  }, [lockEnabled, lockAfterSec]);

  const cover = locked && lockEnabled;
  return (
    <View style={{ flex: 1 }}>
      {children}
      {cover || covered ? (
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
            gap: 16,
          }}
        >
          <T v="display">FinTrack</T>
          {cover ? (
            <>
              <T muted>Locked</T>
              <Button title="Unlock" onPress={() => void unlock()} />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
