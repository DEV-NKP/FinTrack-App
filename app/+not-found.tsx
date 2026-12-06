import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { Logo } from '@/ui/Logo';
import { Button, T } from '@/ui/primitives';

/** Friendly fallback instead of the developer "Unmatched Route" page. */
export default function NotFound() {
  const { c } = useTheme();
  const router = useRouter();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.bg,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        padding: 24,
      }}
    >
      <Logo size={72} />
      <T v="title">That page is not available</T>
      <T muted style={{ textAlign: 'center' }}>
        The link may be old. Nothing is wrong with your data.
      </T>
      <Button title="Go to Home" icon="home-variant-outline" onPress={() => router.replace('/')} />
    </View>
  );
}
