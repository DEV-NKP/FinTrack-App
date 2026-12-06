import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { T } from '@/ui/primitives';

/** Landing spot for Google's sign-in redirect. It shows a spinner for a moment and returns to the previous screen. */
export default function OAuthRedirect() {
  const { c } = useTheme();
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(() => {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }, 300);
    return () => clearTimeout(t);
  }, [router]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <ActivityIndicator color={c.primary} size="large" />
      <T muted>Finishing sign-in…</T>
    </View>
  );
}
