import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { T } from './primitives';

interface ToastOpts {
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'ok' | 'error';
  ms?: number;
}
const Ctx = createContext<(m: string, o?: ToastOpts) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  const [t, setT] = useState<{ m: string; o?: ToastOpts } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: string, o?: ToastOpts) => {
    if (timer.current) clearTimeout(timer.current);
    setT({ m, o });
    timer.current = setTimeout(() => setT(null), o?.ms ?? 4500);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {t ? (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', left: space.lg, right: space.lg, bottom: 96 }}
        >
          <View
            accessibilityLiveRegion="polite"
            style={{
              backgroundColor: t.o?.tone === 'error' ? c.expense : c.surfaceAlt,
              borderWidth: 1,
              borderColor: c.border,
              borderRadius: radius.md,
              padding: space.lg,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
            }}
          >
            <T color={t.o?.tone === 'error' ? '#FFFFFF' : c.text} style={{ flex: 1 }}>
              {t.m}
            </T>
            {t.o?.actionLabel ? (
              <Pressable
                onPress={() => {
                  t.o?.onAction?.();
                  setT(null);
                }}
              >
                <T v="headline" color={c.accent}>
                  {t.o.actionLabel}
                </T>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </Ctx.Provider>
  );
}
