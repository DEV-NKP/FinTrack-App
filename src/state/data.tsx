import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
import { NetworkError } from '@/services/google/sheetsApi';
import { SheetRepository } from '@/services/sheet/repository';
import { applyPending } from '@/domain/pending';
import { friendlyError } from '@/services/google/errors';
import { loadSheetData } from '@/services/loadSheet';
import { readSnapshot } from '@/services/snapshotStore';
import { enqueue, flush, pendingFor } from '@/services/sync/offlineQueue';
import { isAutoId } from '@/domain/sources';
import { suppressId } from '@/domain/suppress';
import { NewTransaction } from '@/types';
import { useToast } from '@/ui/toast';
import { useSession } from './session';

export type AppData = Awaited<ReturnType<SheetRepository['loadAll']>>;
const repos = new Map<string, SheetRepository>();
export const getRepo = (id: string, version?: string | null): SheetRepository => {
  const k = `${id}@${version ?? ''}`;
  let r = repos.get(k);
  if (!r) {
    r = new SheetRepository(id, version ?? undefined);
    repos.set(k, r);
  }
  return r;
};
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
    staleTime: 60_000,
    queryFn: async () => {
      const d = await loadSheetData(repo!);
      return { ...d, transactions: applyPending(d.transactions, pendingFor(repo!.spreadsheetId).pending) };
    },
  });
}

/** After our own changes the full reload waits a little, so adding several entries in a row does not download the Sheet each time. */
let reloadTimer: ReturnType<typeof setTimeout> | undefined;
const scheduleReload = (qc: ReturnType<typeof useQueryClient>, key: unknown[]) => {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => void qc.invalidateQueries({ queryKey: key }), 12_000);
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
  /**
   * Remember that an automatic entry was deleted (or bring it back on Undo), so the investment / goal / bill that created it
   * does not create it again. The in-memory copy changes first, so nothing is re-created before the save finishes.
   */
  const remember = useCallback(
    async (txId: string, deleted: boolean) => {
      if (!repo || !isAutoId(txId)) return;
      const current = qc.getQueryData<AppData>(key);
      if (!current) return;
      const { data: next, change } = suppressId(
        { links: current.links ?? {}, plans: current.plans ?? {} },
        txId,
        deleted,
      );
      if (!change) return;
      patch((d) => ({ ...d, links: next.links, plans: next.plans }));
      try {
        if (change.kind === 'link') await repo.saveInvestmentLink(change.key, change.value);
        else await repo.savePlan(change.key, change.value);
      } catch {
        /* the phone copy is still updated; the Sheet copy is retried the next time the entry is changed */
      }
    },
    [qc, repo, patch], // eslint-disable-line react-hooks/exhaustive-deps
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
  return { add, update, remove, sync, rememberDeleted: remember };
}

export type TableKey =
  'recurring' | 'investments' | 'loans' | 'goals' | 'accounts' | 'categories' | 'payments' | 'keywords';
type Item<K extends TableKey> = AppData[K][number];

/** Direct (online) CRUD for the small tables, with refresh + friendly errors. */
export function useTable<K extends TableKey>(table: K) {
  const repo = useRepo();
  const qc = useQueryClient();
  const toast = useToast();
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ['data', repo?.spreadsheetId] });
      if (ok) toast(ok);
      return true;
    } catch (e) {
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
    add: (item: Omit<Item<K>, 'row'>) => run(() => t().add(item), 'Added'),
    update: (row: number, item: Omit<Item<K>, 'row'>) => run(() => t().update(row, item), 'Saved'),
    remove: (row: number) => run(() => t().remove(row), 'Deleted'),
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
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['data', repo?.spreadsheetId] });
      toast('Saved');
    },
    onError: (e) => toast(msg(e), { tone: 'error' }),
  });
}
