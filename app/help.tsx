import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { CONFIG } from '@/config';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { Button, Card, Screen, SectionTitle, T } from '@/ui/primitives';

const FAQ: [string, string][] = [
  [
    'Where is my data stored?',
    'In a Google Sheet in your own Google Drive. FinTrack has no server and no database. You can open the Sheet any time, from More, then Open in Google Sheets.',
  ],
  [
    'What if I sign out or get signed out?',
    'Sign in again with the same Google account. FinTrack finds your existing Sheet and continues. It only offers to create a new one if it cannot find any.',
  ],
  [
    'Can I use it without internet?',
    'Yes. Transactions you add offline are saved on your phone and sent to the Sheet when you are online again. Other changes (like editing accounts) need a connection.',
  ],
  [
    'How do I add my salary?',
    'Go to More, then Income & salary, then Add / edit, and create a recurring item of type Income. It then appears on Home as "Next payday" and in the calendar.',
  ],
  [
    'What are yearly or quarterly bank charges?',
    'Add them under Bills & subscriptions with Frequency Yearly or Quarterly and category Bank Charges & Fees. Periodic & regular costs shows how much to set aside each month.',
  ],
  [
    'How do alerts work?',
    'More, then Alerts & reminders. Turn notifications on, then add rules such as "Cash goes below ৳500". Everything runs on your phone.',
  ],
  [
    'I renamed an account. What happens to old transactions?',
    'FinTrack offers to update every transaction, bill and rule that used the old name. Choose "Update all".',
  ],
  [
    'Why does it say "changed elsewhere"?',
    'Someone (you, in Google Sheets) edited the same entry. Open Sync status and choose to keep your phone version or the Sheet version.',
  ],
  [
    'The Sheet looks different from the app numbers.',
    'Pull down on Home to refresh. If it still differs, open Sheet Doctor to check for edited headers or full tables.',
  ],
  [
    'How do I make text bigger or switch to light mode?',
    'Settings, then Appearance and Text size. Simple mode in Settings makes everything bigger and shows only the basics.',
  ],
  [
    'How do I delete my data?',
    'Your data is your Sheet: delete or keep it in Google Drive. In Settings choose "Delete data on this phone and sign out" to wipe the app and revoke access. See Privacy & terms for details.',
  ],
  [
    'Is FinTrack financial advice?',
    'No. It is a tracking and planning tool. Interest and tax figures are estimates; your bank statement is the final word.',
  ],
];
export default function Help() {
  const { c } = useTheme();
  const router = useRouter();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Screen title="Help & FAQ" back={() => router.back()}>
      <SectionTitle icon="frequently-asked-questions">Common questions</SectionTitle>
      {FAQ.map(([q, a], i) => (
        <Card key={q} onPress={() => setOpen(open === i ? null : i)} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T v="headline" style={{ flex: 1 }}>
              {q}
            </T>
            <Icon name={open === i ? 'chevron-up' : 'chevron-down'} size={22} color={c.textMuted} />
          </View>
          {open === i ? <T muted>{a}</T> : null}
        </Card>
      ))}
      <Card style={{ gap: 8 }}>
        <T v="headline">Still stuck?</T>
        <T muted>Email us and describe what you expected to happen.</T>
        <Button
          title="Contact support"
          icon="email-outline"
          variant="soft"
          onPress={() => void Linking.openURL(`mailto:${CONFIG.supportEmail}?subject=FinTrack%20help`)}
        />
      </Card>
      <Pressable onPress={() => router.push('/learn' as never)}>
        <T color={c.primary} style={{ textAlign: 'center' }}>
          New to money tracking? Read Money basics
        </T>
      </Pressable>
    </Screen>
  );
}
