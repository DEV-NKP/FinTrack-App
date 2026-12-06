import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { DoctorReport, validateSheet } from '@/services/sheet/repository';
import { useDerived } from '@/state/derived';
import { useRepo } from '@/state/data';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import {
  Banner,
  Button,
  Card,
  Divider,
  ProgressBar,
  Pill,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';
import { CONFIG } from '@/config';

export default function Doctor() {
  const { c } = useTheme();
  const router = useRouter();
  const repo = useRepo();
  const { d } = useDerived();
  const [rep, setRep] = useState<DoctorReport | null>(null);
  const [err, setErr] = useState('');
  const run = () => {
    setRep(null);
    setErr('');
    validateSheet(repo!.spreadsheetId)
      .then(setRep)
      .catch((e: Error) => setErr(e.message));
  };
  useEffect(() => {
    if (repo) run(); /* eslint-disable-next-line */
  }, [repo]);
  const cap: [string, number, number][] = d
    ? [
        ['Transactions', d.data.transactions.length, 5000],
        ['Categories', d.data.categories.length, 35],
        ['Accounts', d.data.accounts.length, 12],
        ['Payment methods', d.data.payments.length, 12],
        ['Keywords', d.data.keywords.length, 100],
        ['Recurring', d.data.recurring.length, 30],
        ['Investments', d.data.investments.length, 20],
        ['Goals', d.data.goals.length, 15],
        ['Loans', d.data.loans.length, 10],
      ]
    : [];
  const bad = d?.txs.filter((t) => t.check && t.check !== 'OK') ?? [];
  return (
    <Screen
      title="Sheet Doctor"
      back={() => router.back()}
      action={<Button title="Re-check" variant="soft" onPress={run} />}
    >
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="headline">Template check</T>
          {rep ? <Pill label={rep.ok ? 'Matches' : 'Problems found'} tone={rep.ok ? 'good' : 'bad'} /> : null}
        </View>
        {!rep && !err ? <Skeleton h={40} /> : null}
        {err ? <Banner tone="bad" title="Could not check the Sheet" body={err} /> : null}
        {rep ? (
          <T muted>
            Template version {rep.templateVersion ?? 'unknown'} · app expects {CONFIG.template.version}
          </T>
        ) : null}
        {rep?.issues.map((i, k) => (
          <View key={k} style={{ flexDirection: 'row', gap: 8 }}>
            <Icon
              name={
                i.level === 'error'
                  ? 'close-circle-outline'
                  : i.level === 'warn'
                    ? 'alert-outline'
                    : 'information-outline'
              }
              size={18}
              color={i.level === 'error' ? c.expense : i.level === 'warn' ? c.warn : c.info}
            />
            <T style={{ flex: 1 }} muted={i.level === 'info'}>
              {i.message}
            </T>
          </View>
        ))}
        {rep?.ok && rep.issues.length === 0 ? (
          <T color={c.income}>Everything looks right. You can safely edit the Sheet by hand too.</T>
        ) : null}
      </Card>
      <SectionTitle>Capacity</SectionTitle>
      <Card style={{ gap: 10 }}>
        {cap.map(([n, used, max]) => (
          <View key={n} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T v="headline">{n}</T>
              <T muted>
                {used} / {max}
              </T>
            </View>
            <ProgressBar
              value={used / max}
              status={used / max > 0.9 ? 'bad' : used / max > 0.7 ? 'warn' : 'ok'}
            />
          </View>
        ))}
        <T v="caption" muted>
          Tables have fixed room in the Sheet so formulas stay intact. See docs/ONGOING_DEVELOPMENT.md to
          expand capacity.
        </T>
      </Card>
      <SectionTitle>Entries that need a look</SectionTitle>
      <Card>
        {bad.length === 0 ? (
          <T muted>No problems found in the Check column.</T>
        ) : (
          bad.map((t, i) => (
            <View key={t.row}>
              {i ? <Divider /> : null}
              <Row
                title={t.note || t.type}
                subtitle={`${t.date} · ${t.check}`}
                onPress={() => router.push(`/add?id=${t.id}` as never)}
                right={<T muted>›</T>}
              />
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}
