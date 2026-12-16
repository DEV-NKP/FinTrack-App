import { useRouter } from 'expo-router';
import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import Constants from 'expo-constants';
import { GROUPS, visibleIn } from '@/features/pages';
import { useSession } from '@/state/session';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { Icon, IconBadge } from '@/ui/Icon';
import { Card, Divider, Row, Screen, SectionTitle, T } from '@/ui/primitives';
import { radius, space } from '@/theme/tokens';

export default function More() {
  const { c } = useTheme();
  const router = useRouter();
  const url = useSession((s) => s.spreadsheetUrl);
  const mode = usePrefs((s) => s.mode);
  const prefs = { taxEnabled: usePrefs((s) => s.taxEnabled), zakatEnabled: usePrefs((s) => s.zakatEnabled) };
  const go = (p: string) => router.push(p as never);
  const pages = visibleIn(mode, { tax: prefs.taxEnabled, zakat: prefs.zakatEnabled });
  return (
    <Screen title="More" noSearch>
      <Pressable
        accessibilityRole="search"
        accessibilityLabel="Search every feature"
        onPress={() => go('/search')}
        style={{
          backgroundColor: c.surfaceAlt,
          borderRadius: radius.lg,
          paddingHorizontal: space.lg,
          minHeight: 52,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <Icon name="magnify" size={22} color={c.textMuted} />
        <T color={c.textMuted}>Search any feature, account or transaction…</T>
      </Pressable>
      {GROUPS.map((g) => {
        const items = pages.filter((p) => p.group === g);
        if (!items.length) return null;
        return (
          <View key={g} style={{ gap: space.sm }}>
            <SectionTitle>{g}</SectionTitle>
            <Card style={{ paddingVertical: 2 }}>
              {items.map((p, i) => (
                <React.Fragment key={p.id}>
                  {i ? <Divider /> : null}
                  <Row
                    title={p.title}
                    subtitle={p.desc}
                    left={<IconBadge name={p.icon} color={p.color} size={40} round={false} />}
                    chevron
                    onPress={() => go(p.route)}
                  />
                </React.Fragment>
              ))}
              {g === 'Money' ? (
                <>
                  <Divider />
                  <Row
                    title="Open in Google Sheets"
                    subtitle="Your data lives here and is always editable"
                    left={<IconBadge name="google-spreadsheet" color="#34D399" size={40} round={false} />}
                    chevron
                    onPress={() => url && void Linking.openURL(url)}
                  />
                </>
              ) : null}
            </Card>
          </View>
        );
      })}
      <T v="caption" muted style={{ textAlign: 'center' }}>
        FinTrack {Constants.expoConfig?.version ?? ''} · Mode: {mode}
      </T>
    </Screen>
  );
}
