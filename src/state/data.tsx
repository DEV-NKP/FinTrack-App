import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { NetworkError } from '@/services/google/sheetsApi';
import { SheetRepository } from '@/services/sheet/repository';
import { applyPending } from '@/domain/pending';
import { friendlyError } from '@/services/google/errors';
import { enqueue, flush, getQueueState } from '@/services/sync/offlineQueue';
import { NewTransaction } from '@/types';
import { useToast } from '@/ui/toast';
import { useSession } from './session';

export type AppData = Awaited<ReturnType<SheetRepository['loadAll']>>;
const repos = new Map<string, SheetRepository>();
export const getRepo = (id: string, version?: string | null): SheetRepository => { const k = `${id}@${version ?? ''}`; let r = repos.get(k); if (!r) { r = new SheetRepository(id, version ?? undefined); repos.set(k, r); } return r; };
export const CACHE_KEY = 'fintrack.cache.v1';
export const useRepo = (): SheetRepository | null => { const id = useSession((s) => s.spreadsheetId); const v = useSession((s) => s.templateVersion); return useMemo(() => (id ? getRepo(id, v) : null), [id, v]); };

/** Loads everything in one request. Falls back to the last on-device snapshot when offline. */
export function useData() {
  const repo = useRepo();
  return useQuery<AppData>({
    queryKey: ['data', repo?.spreadsheetId], enabled: !!repo, staleTime: 60_000,
    queryFn: async () => {
      try {
        const d = await repo!.loadAll();
        d.transactions = await repo!.ensureEntryIds(d.transactions);
        void AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ id: repo!.spreadsheetId, d }));
        return { ...d, transactions: applyPending(d.transactions, getQueueState().pending) };
      } catch (e) {
        if (e instanceof NetworkError) {
          const raw = await AsyncStorage.getItem(CACHE_KEY);
          const c = raw ? (JSON.parse(raw) as { id: string; d: AppData }) : null;
          if (c && c.id === repo!.spreadsheetId) return { ...c.d, transactions: applyPending(c.d.transactions, getQueueState().pending) };
        }
        throw e;
      }
    },
  });
}

const msg = (e: unknown) => friendlyError(e).message;

export function useTxActions() {
  const repo = useRepo(); const qc = useQueryClient(); const toast = useToast();
  const key = ['data', repo?.spreadsheetId];
  const patch = useCallback((fn: (d: AppData) => AppData) => qc.setQueryData<AppData>(key, (d) => (d ? fn(d) : d)), [qc, repo?.spreadsheetId]); // eslint-disable-line react-hooks/exhaustive-deps
  const sync = useCallback(async () => {
    if (!repo) return;
    try { await flush(repo); await qc.invalidateQueries({ queryKey: key }); }
    catch (e) { toast(msg(e), { tone: 'error' }); }
  }, [repo, qc, toast]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = useCallback(async (tx: NewTransaction) => {
    patch((d) => ({ ...d, transactions: [...d.transactions, { ...tx, row: -Date.now() }] }));
    await enqueue({ kind: 'tx.add', tx }); await sync();
  }, [patch, sync]);
  const update = useCallback(async (tx: NewTransaction) => {
    patch((d) => ({ ...d, transactions: d.transactions.map((t) => (t.id === tx.id ? { ...t, ...tx } : t)) }));
    await enqueue({ kind: 'tx.update', txId: tx.id, tx }); await sync();
  }, [patch, sync]);
  const remove = useCallback(async (tx: NewTransaction) => {
    patch((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== tx.id) }));
    await enqueue({ kind: 'tx.delete', txId: tx.id });
    toast('Transaction deleted', { actionLabel: 'Undo', onAction: () => { void add(tx); } });
    await sync();
  }, [patch, sync, toast, add]);
  return { add, update, remove, sync };
}

export type TableKey = 'recurring' | 'investments' | 'loans' | 'goals' | 'accounts' | 'categories' | 'payments' | 'keywords';
type Item<K extends TableKey> = AppData[K][number];

/** Direct (online) CRUD for the small tables, with refresh + friendly errors. */
export function useTable<K extends TableKey>(table: K) {
  const repo = useRepo(); const qc = useQueryClient(); const toast = useToast();
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); await qc.invalidateQueries({ queryKey: ['data', repo?.spreadsheetId] }); if (ok) toast(ok); return true; }
    catch (e) { toast(e instanceof NetworkError ? 'You are offline - this change needs a connection.' : msg(e), { tone: 'error' }); return false; }
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = () => (repo as any)[table] as { add(i: unknown): Promise<number>; update(r: number, i: unknown): Promise<void>; remove(r: number): Promise<void> };
  return {
    add: (item: Omit<Item<K>, 'row'>) => run(() => t().add(item), 'Added'),
    update: (row: number, item: Omit<Item<K>, 'row'>) => run(() => t().update(row, item), 'Saved'),
    remove: (row: number) => run(() => t().remove(row), 'Deleted'),
  };
}

export function useConfigActions() {
  const repo = useRepo(); const qc = useQueryClient(); const toast = useToast();
  return useMutation({
    mutationFn: async (a: { kind: 'config'; v: AppData['config'] } | { kind: 'ef'; v: number }) => {
      if (a.kind === 'config') await repo!.writeConfig(a.v); else await repo!.writeEmergencyFund(a.v);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['data', repo?.spreadsheetId] }); toast('Saved'); },
    onError: (e) => toast(msg(e), { tone: 'error' }),
  });
}
