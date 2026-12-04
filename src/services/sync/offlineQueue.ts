import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { ConflictError, NetworkError } from '../google/errors';
import { SheetRepository } from '../sheet/repository';
import { PendingOp } from '@/domain/pending';
import { NewTransaction } from '@/types';

/**
 * Offline-first write queue. Writes are saved on the phone first, then replayed to the Sheet.
 * Operations are idempotent because transactions are keyed by Entry ID, not by row number.
 */
export type QueueOp = PendingOp & { at: number };
type Distributive<T> = T extends unknown ? Omit<T, 'opId' | 'at'> : never;
export interface QueueState { pending: QueueOp[]; conflicts: QueueOp[] }
const KEY = 'fintrack.queue.v1';
type Listener = (s: QueueState) => void;

let state: QueueState = { pending: [], conflicts: [] };
const listeners = new Set<Listener>();
let flushing = false;

const persist = async () => { await AsyncStorage.setItem(KEY, JSON.stringify(state)); listeners.forEach((l) => l(state)); };
export const getQueueState = (): QueueState => state;
export const subscribe = (l: Listener) => { listeners.add(l); l(state); return () => { listeners.delete(l); }; };

export async function initQueue(): Promise<void> {
  try { const raw = await AsyncStorage.getItem(KEY); if (raw) state = JSON.parse(raw) as QueueState; } catch { state = { pending: [], conflicts: [] }; }
  listeners.forEach((l) => l(state));
}
export async function clearQueue(): Promise<void> { state = { pending: [], conflicts: [] }; await AsyncStorage.removeItem(KEY); listeners.forEach((l) => l(state)); }

export async function enqueue(op: Distributive<QueueOp>): Promise<void> {
  const full = { ...op, opId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now() } as QueueOp;
  state = { ...state, pending: [...state.pending, full] };
  await persist();
}

const opId = (op: QueueOp): string => ('txId' in op ? op.txId : op.tx.id);

async function apply(repo: SheetRepository, op: QueueOp): Promise<void> {
  const list = await repo.transactions.list();
  const existing = list.find((t) => t.id === opId(op));
  switch (op.kind) {
    case 'tx.add':
      if (existing) return;                     // already applied (replay after a dropped response)
      await repo.addTransaction(op.tx); return;
    case 'tx.update':
      if (!existing) throw new ConflictError('This transaction no longer exists in the Sheet.');
      await repo.transactions.update(existing.row, op.tx); return;
    case 'tx.delete':
      if (!existing) return;
      await repo.transactions.remove(existing.row); return;
  }
}

/** Replays pending ops in order. Stops on network errors; parks conflicts for the user to resolve. */
export async function flush(repo: SheetRepository): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    while (state.pending.length) {
      const op = state.pending[0]!;
      try {
        await apply(repo, op);
        state = { ...state, pending: state.pending.slice(1) };
      } catch (e) {
        if (e instanceof ConflictError) state = { pending: state.pending.slice(1), conflicts: [...state.conflicts, op] };
        else if (e instanceof NetworkError) break;
        else throw e;
      }
      await persist();
    }
  } finally { flushing = false; }
}

/** "Keep mine" overwrites the Sheet with the phone's version; "Keep Sheet's" drops the phone's change. */
export async function resolveConflict(repo: SheetRepository, id: string, choice: 'mine' | 'sheet'): Promise<void> {
  const op = state.conflicts.find((o) => o.opId === id);
  if (!op) return;
  if (choice === 'mine') {
    const existing = (await repo.transactions.list()).find((t) => t.id === opId(op));
    if (op.kind === 'tx.update') { if (existing) await repo.transactions.update(existing.row, op.tx, { force: true }); else await repo.addTransaction(op.tx); }
    else if (op.kind === 'tx.delete') { if (existing) await repo.transactions.remove(existing.row, { force: true }); }
    else if (!existing) await repo.addTransaction(op.tx);
  }
  state = { ...state, conflicts: state.conflicts.filter((o) => o.opId !== id) };
  await persist();
}
export const describeOp = (op: QueueOp): string => (op.kind === 'tx.delete' ? 'Delete a transaction' : `${op.kind === 'tx.add' ? 'Add' : 'Change'}: ${op.tx.note || op.tx.type} (${op.tx.amount})`);

/** Auto-flush whenever connectivity returns. Returns an unsubscribe function. */
export function autoFlush(repo: SheetRepository): () => void {
  return NetInfo.addEventListener((s) => { if (s.isConnected && s.isInternetReachable !== false) void flush(repo); });
}
export type { NewTransaction };
