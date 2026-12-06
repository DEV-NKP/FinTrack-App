import { useRouter } from 'expo-router';
import React from 'react';
import { Linking } from 'react-native';
import { CONFIG } from '@/config';
import { Button, Card, Screen, SectionTitle, T } from '@/ui/primitives';

const P: [string, string][] = [
  ['Who we are', 'FinTrack is a personal finance app. It has no accounts, servers or database of its own.'],
  [
    'What we collect',
    'Nothing. FinTrack does not collect, receive or sell your personal data. We have no analytics, advertising or tracking.',
  ],
  [
    'Where your data lives',
    "All financial entries are stored in a Google Sheet in YOUR Google Drive. The app talks directly from your phone to Google. Sign-in tokens are kept in your phone's secure storage. A temporary copy of your data may be kept in the app's private storage so it works offline.",
  ],
  [
    'Google permissions',
    "FinTrack asks to see and edit Google Sheets (to read and write your tracker Sheet) and to create/open files it made in Drive (to create the Sheet). It uses this access only to show and update your own Sheet. FinTrack's use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
  ],
  [
    'Your control',
    'Open Settings and choose Delete data on this phone and sign out to remove local data and revoke access. Full instructions: getfintrack.pages.dev/delete-data. You can also revoke access at myaccount.google.com/permissions. Deleting the Sheet in Google Drive deletes your finance data.',
  ],
  ['Notifications', 'Alerts are created and shown on your phone. No notification content is sent to us.'],
  [
    'Children',
    'FinTrack does not knowingly collect any data from anyone. Children should use it with a parent or guardian who manages the Google account.',
  ],
  [
    'Not financial advice',
    'FinTrack helps you record and understand your money. It is not financial, tax or legal advice. Calculations are estimates.',
  ],
  [
    'Terms of use',
    'You use FinTrack at your own responsibility and keep control of your Google account and Sheet. The app is provided "as is" without warranty. We may update the app and these terms; continued use means you accept the changes.',
  ],
];
export default function Legal() {
  const router = useRouter();
  return (
    <Screen title="Privacy & terms" subtitle="Short version" back={() => router.back()}>
      {P.map(([h, b]) => (
        <Card key={h} style={{ gap: 6 }}>
          <SectionTitle>{h}</SectionTitle>
          <T muted>{b}</T>
        </Card>
      ))}
      <Button
        title="Read the full policy online"
        icon="open-in-new"
        variant="soft"
        onPress={() => void Linking.openURL(CONFIG.links.privacy)}
      />
      <Button
        title="Terms of service online"
        icon="open-in-new"
        variant="ghost"
        onPress={() => void Linking.openURL(CONFIG.links.terms)}
      />
      <Button
        title="Data deletion instructions"
        icon="delete-outline"
        variant="ghost"
        onPress={() => void Linking.openURL(CONFIG.links.deleteData)}
      />
    </Screen>
  );
}
