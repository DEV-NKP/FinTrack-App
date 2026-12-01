import { useRouter } from 'expo-router';
import React from 'react';
import { Linking } from 'react-native';
import { useSession } from '@/state/session';
import { Card, Divider, Row, Screen, T } from '@/ui/primitives';

export default function More() {
  const router = useRouter(); const url = useSession((s) => s.spreadsheetUrl); const go = (p: string) => router.push(p as never);
  const items: [string, string, string][] = [
    ['Accounts & reconciliation', 'Balances, add/edit accounts, reconcile with your bank/app', '/entity/accounts'],
    ['Insights', 'Safe-to-spend, forecast, health score, anomalies, what-if', '/insights'],
    ['Categories & budgets', 'Edit categories and monthly budgets', '/entity/categories'],
    ['Payment methods', 'bKash, Nagad, cards…', '/entity/payments'],
    ['Auto-category keywords', 'Words in a note that pick the category', '/entity/keywords'],
    ['Settings', 'Theme, number format, security, Sheet rules', '/settings'],
    ['Sheet Doctor', 'Check the Sheet, capacity and data quality', '/doctor'],
  ];
  return (
    <Screen title="More">
      <Card>{items.map(([t, s, p], i) => (<React.Fragment key={t}>{i ? <Divider /> : null}<Row title={t} subtitle={s} onPress={() => go(p)} right={<T muted>›</T>} /></React.Fragment>))}
        <Divider /><Row title="Open in Google Sheets" subtitle="Your data lives here - always editable" onPress={() => url && void Linking.openURL(url)} right={<T muted>↗</T>} /></Card>
    </Screen>
  );
}
