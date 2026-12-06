import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React from 'react';
import { Linking, View } from 'react-native';
import { CONFIG } from '@/config';
import { useTheme } from '@/theme/useTheme';
import { IconBadge } from '@/ui/Icon';
import { Logo } from '@/ui/Logo';
import { Button, Card, Divider, Row, Screen, SectionTitle, T } from '@/ui/primitives';

const FEATURES: [string, string, string][] = [
  [
    'google-spreadsheet',
    'Your Google Sheet is the database',
    'Open and edit your data anywhere. No lock-in.',
  ],
  ['wifi-off', 'Works offline', 'Add entries without internet; they sync later.'],
  ['bell-ring-outline', 'Smart alerts', 'Custom rules: low balance, budgets, bills, EMIs, goals.'],
  ['calendar-month-outline', 'Money calendar', 'Pay days, bills, EMIs and maturities in one place.'],
  ['calendar-clock', 'Periodic costs planner', 'Set money aside for yearly bank charges and insurance.'],
  ['chart-line', 'Reports & forecast', 'Monthly, yearly, fiscal-year views and 90-day cash forecast.'],
  ['shield-lock-outline', 'Private by design', 'No servers. App lock, hide amounts, secure sign-in.'],
  [
    'account-group-outline',
    'For every age',
    'Simple mode, large text, and money basics for kids to seniors.',
  ],
];
export default function About() {
  const { c } = useTheme();
  const router = useRouter();
  return (
    <Screen title="About FinTrack" back={() => router.back()}>
      <Card style={{ alignItems: 'center', gap: 8 }}>
        <Logo size={92} />
        <T v="title">FinTrack</T>
        <T muted>Your money. Your Google Sheet.</T>
        <T v="caption" muted>
          Version {Constants.expoConfig?.version ?? '1.0.0'} · Template {CONFIG.template.version}
        </T>
      </Card>
      <SectionTitle>What makes it different</SectionTitle>
      <Card>
        {FEATURES.map(([icon, t, b], i) => (
          <View key={t}>
            {i ? <Divider /> : null}
            <Row
              title={t}
              subtitle={b}
              left={<IconBadge name={icon} color={c.primary} size={40} round={false} />}
            />
          </View>
        ))}
      </Card>
      <SectionTitle>Links</SectionTitle>
      <Card style={{ paddingVertical: 2 }}>
        <Row
          title="Website"
          left={<IconBadge name="web" color={c.info} size={36} />}
          chevron
          onPress={() => void Linking.openURL(CONFIG.website)}
        />
        <Divider />
        <Row
          title="Privacy policy"
          left={<IconBadge name="shield-lock-outline" color={c.info} size={36} />}
          chevron
          onPress={() => void Linking.openURL(CONFIG.links.privacy)}
        />
        <Divider />
        <Row
          title="Terms of service"
          left={<IconBadge name="file-document-outline" color={c.info} size={36} />}
          chevron
          onPress={() => void Linking.openURL(CONFIG.links.terms)}
        />
        <Divider />
        <Row
          title="Delete my data"
          subtitle="How to remove your data and revoke access"
          left={<IconBadge name="delete-outline" color={c.expense} size={36} />}
          chevron
          onPress={() => void Linking.openURL(CONFIG.links.deleteData)}
        />
        <Divider />
        <Row
          title="Contact support"
          left={<IconBadge name="email-outline" color={c.info} size={36} />}
          chevron
          onPress={() => void Linking.openURL(`mailto:${CONFIG.supportEmail}`)}
        />
      </Card>
      <Button
        title="Privacy & terms (in app)"
        variant="soft"
        onPress={() => router.push('/legal' as never)}
      />
      <T v="caption" muted style={{ textAlign: 'center' }}>
        FinTrack is not affiliated with Google. Google Sheets and Google Drive are trademarks of Google LLC.
      </T>
      <Card
        onPress={() => void Linking.openURL(CONFIG.developer.url)}
        style={{ alignItems: 'center', gap: 4 }}
      >
        <T v="caption" muted>
          Developed by
        </T>
        <T v="title">{CONFIG.developer.name}</T>
        <T v="caption" color={c.primary}>
          {CONFIG.developer.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
        </T>
      </Card>
    </Screen>
  );
}
