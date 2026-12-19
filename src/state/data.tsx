import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
import { NetworkError } from '@/services/google/sheetsApi';
import { SheetRepository } from '@/services/sheet/repository';
import { getRepo } from '@/services/sheet/repoCache';
import { applyPending } from '@/domain/pending';
import { friendlyError } from '@/services/google/errors';
import { loadSheetData } from '@/services/loadSheet';
import { readSnapshot } from '@/services/snapshotStore';
import { enqueue, enqueueMany, flush, pendingFor } from '@/services/sync/offlineQueue';
import { isAutoId } from '@/domain/sources';
import { markDirty } from '@/services/freshness';
import { suppressId } from '@/domain/suppress';
import { NewTransaction } from '@/types';
import { useToast } from '@/ui/toast';
import { useSession } from './session';

export type AppData = Awaited<ReturnType<SheetRepository['loadAll']>>;
export { getRepo };
/** Offline copy, kept separately for every profile so switching profiles never shows another person's numbers. */
export const CACHE_KEY = 'fintrack.cache.v1';
export const cacheKeyFor = (sheetId: string): string => `${CACHE_KEY}.${sheetId}`;
export const useRepo = (): SheetRepository | null => {
  const id = useSession((s) => s.spreadsheetId);
  const v = useSession((s) => s.templateVersion);
  return useMemo(() => (id ? getRepo(id, v) : null), [id, v]);
};

/** Loads everything in one request. Falls back to the last on-device snapshot when offline. */
/**
 * Loads the Sheet. Opens instantly from the copy saved on the phone, then asks Google (one tiny request) whether the Sheet
 * changed. Only when it did, or the copy is old, is the full data downloaded again - this is what keeps big Sheets fast.
 */
export function useData() {
  const repo = useRepo();
  const qc = useQueryClient();
  const id = repo?.spreadsheetId;

  // Show the saved copy right away while the real check runs in the background.
  useEffect(() => {
    if (!repo || !id) return;
    let cancelled = false;
    void (async () => {
      if (qc.getQueryData(['data', id])) return;
      const snap = await readSnapshot(id);
      if (!snap || cancelled || qc.getQueryData(['data', id])) return;
      const d = repo.decode(snap.raw);
      qc.setQueryData<AppData>(
        ['data', id],
        { ...d, transactions: applyPending(d.transactions, pendingFor(id).pending) },
        { updatedAt: 0 },
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [repo, id, qc]);

  return useQuery<AppData>({
    queryKey: ['data', id],
    enabled: !!repo,
    staleTime: 30_000,
    queryFn: async () => {
      const d = await loadSheetData(repo!);
      return { ...d, transactions: applyPending(d.transactions, pendingFor(repo!.spreadsheetId).pending) };
    },
  });
}

/**
 * After our own changes the lists reload from the Sheet shortly afterwards (a short pause, so adding several entries in a row
 * downloads the Sheet once). The reload always downloads for real: every write marks the Sheet dirty (see `freshness.ts`).
 */
let reloadTimer: ReturnType<typeof setTimeout> | undefined;
const scheduleReload = (qc: ReturnType<typeof useQueryClient>, key: unknown[]) => {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => void qc.invalidateQueries({ queryKey: key }), 1_200);
};

const msg = (e: unknown) => friendlyError(e).message;

export function useTxActions() {
  const repo = useRepo();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['data', repo?.spreadsheetId];
  const patch = useCallback(
    (fn: (d: AppData) => AppData) => qc.setQueryData<AppData>(key, (d) => (d ? fn(d) : d)),
    [qc, repo?.spreadsheetId],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const sync = useCallback(async () => {
    if (!repo) return;
    try {
      await flush(repo);
      scheduleReload(qc, key);
    } catch (e) {
      toast(msg(e), { tone: 'error' });
    }
  }, [repo, qc, toast]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = useCallback(
    async (tx: NewTransaction) => {
      patch((d) => ({ ...d, transactions: [...d.transactions, { ...tx, row: -Date.now() }] }));
      await enqueue({ kind: 'tx.add', tx }, repo?.spreadsheetId);
      await sync();
    },
    [patch, sync, repo?.spreadsheetId],
  );
  const update = useCallback(
    async (tx: NewTransaction) => {
      patch((d) => ({
        ...d,
        transactions: d.transactions.map((t) => (t.id === tx.id ? { ...t, ...tx } : t)),
      }));
      await enqueue({ kind: 'tx.update', txId: tx.id, tx }, repo?.spreadsheetId);
      await sync();
    },
    [patch, sync, repo?.spreadsheetId],
  );
  /** Several new entries at once: one change on screen, one save on the phone, one write to the Sheet. */
  const addMany = useCallback(
    async (txs: NewTransaction[]) => {
      if (!txs.length) return;
      let n = 0;
      patch((d) => {
        const have = new Set(d.transactions.map((t) => t.id));
        return {
          ...d,
          transactions: [
            ...d.transactions,
            ...txs.filter((t) => !have.has(t.id)).map((tx) => ({ ...tx, row: -(Date.now() + n++) })),
          ],
        };
      });
      await enqueueMany(
        txs.map((tx) => ({ kind: 'tx.add' as const, tx })),
        repo?.spreadsheetId,
      );
      await sync();
    },
    [patch, sync, repo?.spreadsheetId],
  );
  /**
   * Remember that automatic entries were deleted / skipped (or bring them back on Undo), so the investment / goal / bill that
   * created them does not create them again. The in-memory copy changes first, so nothing is re-created before the save
   * finishes. Each setting is saved once, however many entries changed.
   */
  const rememberMany = useCallback(
    async (txIds: string[], deleted: boolean) => {
      if (!repo) return;
      const current = qc.getQueryData<AppData>(key);
      if (!current) return;
      let owned = { links: current.links ?? {}, plans: current.plans ?? {} };
      const changes = new Map<string, NonNullable<ReturnType<typeof suppressId>['change']>>();
      for (const txId of txIds) {
        if (!isAutoId(txId)) continue;
        const r = suppressId(owned, txId, deleted, current.investments);
        if (!r.change) continue;
        owned = r.data;
        changes.set(`${r.change.kind}:${r.change.key}`, r.change);
      }
      if (!changes.size) return;
      patch((d) => ({ ...d, links: owned.links, plans: owned.plans }));
      for (const change of changes.values()) {
        try {
          if (change.kind === 'link') await repo.saveInvestmentLink(change.key, change.value);
          else await repo.savePlan(change.key, change.value);
        } catch {
          /* the phone copy is still updated; the Sheet copy is retried the next time the entry is changed */
        }
      }
    },
    [qc, repo, patch], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const remember = useCallback(
    (txId: string, deleted: boolean) => rememberMany([txId], deleted),
    [rememberMany],
  );
  const remove = useCallback(
    async (tx: NewTransaction, opts: { silent?: boolean } = {}) => {
      const remembered = remember(tx.id, true);
      patch((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== tx.id) }));
      await enqueue({ kind: 'tx.delete', txId: tx.id }, repo?.spreadsheetId);
      if (!opts.silent)
        toast('Transaction deleted', {
          actionLabel: 'Undo',
          onAction: () => {
            void remember(tx.id, false);
            void add(tx);
          },
        });
      await remembered;
      await sync();
    },
    [patch, sync, toast, add, remember, repo?.spreadsheetId],
  );
  return { add, addMany, update, remove, sync, rememberDeleted: remember, rememberDeletedMany: rememberMany };
}

export type TableKey =
  'recurring' | 'investments' | 'loans' | 'goals' | 'accounts' | 'categories' | 'payments' | 'keywords';
type Item<K extends TableKey> = AppData[K][number];

/**
 * Direct (online) CRUD for the small tables (recurring, investments, loans, goals, accounts ...).
 * The list on screen changes the moment the person taps Save (so nothing looks "lost" and nobody enters it twice); the Sheet
 * is written next, then the data is downloaded again so the list shows exactly what is stored. If the write fails the list
 * goes back to what the Sheet holds.
 */
export function useTable<K extends TableKey>(table: K) {
  const repo = useRepo();
  const qc = useQueryClient();
  const toast = useToast();
  const sheetId = repo?.spreadsheetId;
  const run = async (optimistic: (list: Item<K>[]) => Item<K>[], fn: () => Promise<unknown>, ok?: string) => {
    const key = ['data', sheetId];
    await qc.cancelQueries({ queryKey: key }); // an older download must not land on top of the new row
    qc.setQueryData<AppData>(key, (d) => (d ? { ...d, [table]: optimistic(d[table] as Item<K>[]) } : d));
    try {
      await fn();
      if (sheetId) markDirty(sheetId);
      await qc.invalidateQueries({ queryKey: key });
      if (ok) toast(ok);
      return true;
    } catch (e) {
      await qc.invalidateQueries({ queryKey: key }); // roll the list back to what the Sheet really holds
      toast(e instanceof NetworkError ? 'You are offline - this change needs a connection.' : msg(e), {
        tone: 'error',
      });
      return false;
    }
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = () =>
    (repo as any)[table] as {
      add(i: unknown): Promise<number>;
      update(r: number, i: unknown): Promise<void>;
      remove(r: number): Promise<void>;
    };
  return {
    add: (item: Omit<Item<K>, 'row'>) =>
      run(
        (l) => [...l, { ...item, row: -Date.now() } as Item<K>],
        () => t().add(item),
        'Added',
      ),
    update: (row: number, item: Omit<Item<K>, 'row'>) =>
      run(
        (l) => l.map((x) => (x.row === row ? ({ ...item, row } as Item<K>) : x)),
        () => t().update(row, item),
        'Saved',
      ),
    remove: (row: number) =>
      run(
        (l) => l.filter((x) => x.row !== row),
        () => t().remove(row),
        'Deleted',
      ),
  };
}

export function useConfigActions() {
  const repo = useRepo();
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async (a: { kind: 'config'; v: AppData['config'] } | { kind: 'ef'; v: number }) => {
      if (a.kind === 'config') await repo!.writeConfig(a.v);
      else await repo!.writeEmergencyFund(a.v);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['data', repo?.spreadsheetId] });
      toast('Saved');
    },
    onError: (e) => toast(msg(e), { tone: 'error' }),
  });
}
