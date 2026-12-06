import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { IconBadge } from '@/ui/Icon';
import { Card, Chip, Screen, T } from '@/ui/primitives';

type Tip = { icon: string; title: string; body: string };
const GROUPS: Record<string, Tip[]> = {
  Everyone: [
    {
      icon: 'numeric-1-circle-outline',
      title: 'Write it down, every time',
      body: 'Money you track is money you control. Add each purchase when you make it - it takes ten seconds with the + button.',
    },
    {
      icon: 'chart-donut',
      title: 'Give every taka a job',
      body: 'Set a monthly budget for food, transport and fun. When a bar turns orange you are close to the limit.',
    },
    {
      icon: 'shield-check-outline',
      title: 'Build an emergency fund first',
      body: 'Aim for 3 to 6 months of expenses in a separate account. It protects you when something unexpected happens.',
    },
    {
      icon: 'piggy-bank-outline',
      title: 'Pay yourself first',
      body: 'Move savings out on pay day, before spending. Even 10% adds up.',
    },
    {
      icon: 'calendar-clock',
      title: 'Plan for yearly costs',
      body: 'Bank fees, insurance and school fees come once a year. Save a little each month so they never surprise you.',
    },
    {
      icon: 'bank-outline',
      title: 'Borrow carefully',
      body: 'Keep all EMIs under about 20% of your income. Pay the highest-interest loan first.',
    },
  ],
  'Kids & teens': [
    {
      icon: 'piggy-bank-outline',
      title: 'Save, spend, share',
      body: 'Split pocket money into three: some to save, some to spend, some to share. Record each one as a transaction.',
    },
    {
      icon: 'flag-checkered',
      title: 'Pick a goal',
      body: 'Want a bicycle or a game? Create a goal and watch the bar fill up. Waiting makes the reward better.',
    },
    {
      icon: 'cash-plus',
      title: 'Money comes from work',
      body: 'Allowance, gifts and small jobs are all income. Record where it came from.',
    },
    {
      icon: 'help-circle-outline',
      title: 'Needs and wants',
      body: 'A need is food or school books. A want is a toy or a snack. Needs come first.',
    },
    {
      icon: 'account-supervisor-outline',
      title: 'Ask a grown-up',
      body: 'Switch on Simple mode in Settings for big buttons, and ask a parent to help set up the Google account.',
    },
  ],
  Seniors: [
    {
      icon: 'format-size',
      title: 'Make the text bigger',
      body: 'The Text size option in Settings lets you pick Large or Extra large. Simple mode shows only what you need.',
    },
    {
      icon: 'account-clock-outline',
      title: 'Track your pension',
      body: 'Add your pension under Income as a monthly item. FinTrack shows when it is due and when it arrives.',
    },
    {
      icon: 'heart-pulse',
      title: 'Plan for health costs',
      body: 'Add regular medicines and check-ups as bills. Set a reminder a few days before they are due.',
    },
    {
      icon: 'shield-lock-outline',
      title: 'Stay safe',
      body: 'Never share your PIN, OTP or password with anyone. FinTrack never asks for them. Turn on App lock in Settings.',
    },
    {
      icon: 'bell-ring-outline',
      title: 'Let reminders do the remembering',
      body: 'Turn on Alerts for bills and EMIs so nothing is missed.',
    },
  ],
};
export default function Learn() {
  const { c } = useTheme();
  const router = useRouter();
  const [g, setG] = useState('Everyone');
  return (
    <Screen title="Money basics" subtitle="Simple ideas for every age" back={() => router.back()}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {Object.keys(GROUPS).map((k) => (
          <Chip key={k} label={k} selected={g === k} onPress={() => setG(k)} />
        ))}
      </View>
      {GROUPS[g]!.map((t) => (
        <Card key={t.title} style={{ flexDirection: 'row', gap: 14 }}>
          <IconBadge name={t.icon} color={c.accent} size={46} round={false} />
          <View style={{ flex: 1, gap: 4 }}>
            <T v="headline">{t.title}</T>
            <T muted>{t.body}</T>
          </View>
        </Card>
      ))}
      <T v="caption" muted>
        General education only, not financial advice.
      </T>
    </Screen>
  );
}
