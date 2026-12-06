import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { View } from 'react-native';
import { useOnline } from '@/hooks/useOnline';
import { useQueue } from '@/hooks/useQueue';
import { friendlyError } from '@/services/google/errors';
import { describeOp, flush, resolveConflict } from '@/services/sync/offlineQueue';
import { useRepo } from '@/state/data';
import { useTheme } from '@/theme/useTheme';
import { Banner, Button, Card, Divider, EmptyState, Row, Screen, SectionTitle, T } from '@/ui/primitives';
import { IconBadge } from '@/ui/Icon';
import { useToast } from '@/ui/toast';

export default function Sync() {
  const { c } = useTheme();
  const router = useRouter();
  const q = useQueue();
  const repo = useRepo();
  const qc = useQueryClient();
  const toast = useToast();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ['data', repo?.spreadsheetId] });
    } catch (e) {
      toast(friendlyError(e).message, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title="Sync status" subtitle={online ? 'Online' : 'Offline'} back={() => router.back()}>
      {!online ? (
        <Banner
          tone="info"
          title="You are offline"
          body="Changes are saved on this phone and will sync automatically when you reconnect."
        />
      ) : null}
      {q.pending.length === 0 && q.conflicts.length === 0 ? (
        <EmptyState
          icon="cloud-check-outline"
          title="All synced"
          body="Everything on this phone matches your Google Sheet."
        />
      ) : null}
      {q.pending.length ? (
        <>
          <SectionTitle
            icon="cloud-upload-outline"
            action={
              <Button
                title="Sync now"
                variant="soft"
                loading={busy}
                onPress={() =>
                  void run(async () => {
                    if (repo) await flush(repo);
                  })
                }
              />
            }
          >
            Waiting to sync
          </SectionTitle>
          <Card>
            {q.pending.map((o, i) => (
              <View key={o.opId}>
                {i ? <Divider /> : null}
                <Row
                  title={describeOp(o)}
                  subtitle={new Date(o.at).toLocaleString()}
                  left={<IconBadge name="clock-outline" color={c.info} size={36} />}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}
      {q.conflicts.length ? (
        <>
          <SectionTitle icon="alert-outline">Needs your decision</SectionTitle>
          {q.conflicts.map((o) => (
            <Card key={o.opId} accentEdge={c.accent} style={{ gap: 10 }}>
              <T v="headline">{describeOp(o)}</T>
              <T muted>This entry was also changed in the Sheet. Which version do you want to keep?</T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  title="Keep mine"
                  style={{ flex: 1 }}
                  loading={busy}
                  onPress={() =>
                    void run(async () => {
                      if (repo) await resolveConflict(repo, o.opId, 'mine');
                    })
                  }
                />
                <Button
                  title="Keep Sheet's"
                  variant="soft"
                  style={{ flex: 1 }}
                  loading={busy}
                  onPress={() =>
                    void run(async () => {
                      if (repo) await resolveConflict(repo, o.opId, 'sheet');
                    })
                  }
                />
              </View>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
