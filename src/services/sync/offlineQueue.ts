import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { ConflictError, NetworkError } from '../google/errors';
import { SheetRepository } from '../sheet/repository';
import { NewTransaction } from '@/types';

/**
 * Offline-first write queue. Every write is stored on the phone first, then replayed to the Sheet.
 * Ops are idempotent because transactions are keyed by Entry ID, not by row number.
 * Phase 2 extends this to the other tables (see docs/OPENCODE.md).
 */
export type QueueOp =
  | { opId: string; at: number; kind: 'tx.add'; tx: NewTransaction }
  | { opId: string; at: number; kind: 'tx.update'; txId: string; tx: NewTransaction }
  | { opId: string; at: number; kind: 'tx.delete'; txId: string };

export interface QueueState { pending: QueueOp[]; conflicts: QueueOp[] }
const KEY = 'fintrack.queue.v1';
type Listener = (s: QueueState) => void;

let state: QueueState = { pending: [], conflicts: [] };
const listeners = new Set<Listener>();
let flushing = false;

const persist = async () => { await AsyncStorage.setItem(KEY, JSON.stringify(state)); listeners.forEach((l) => l(state)); };
export const subscribe = (l: Listener) => { listeners.add(l); l(state); return () => { listeners.delete(l); }; };

export async function initQueue(): Promise<void> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw) state = JSON.parse(raw) as QueueState;
  listeners.forEach((l) => l(state));
}

export async function enqueue(op: Omit<QueueOp, 'opId' | 'at'> & Record<string, unknown>): Promise<void> {
  const full = { ...op, opId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now() } as QueueOp;
  state = { ...state, pending: [...state.pending, full] };
  await persist();
}

export async function discardConflict(opId: string): Promise<void> {
  state = { ...state, conflicts: state.conflicts.filter((o) => o.opId !== opId) };
  await persist();
}

async function apply(repo: SheetRepository, op: QueueOp): Promise<void> {
  const list = await repo.transactions.list();
  const existing = list.find((t) => t.id === ('txId' in op ? op.txId : op.tx.id));
  switch (op.kind) {
    case 'tx.add':
      if (existing) return;                     // already applied (replay after a dropped response)
      await repo.addTransaction(op.tx); return;
    case 'tx.update':
      if (!existing) throw new ConflictError('The transaction no longer exists in the Sheet.');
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
        if (e instanceof ConflictError) {
          state = { pending: state.pending.slice(1), conflicts: [...state.conflicts, op] };
        } else if (e instanceof NetworkError) {
          break;
        } else { throw e; }
      }
      await persist();
    }
  } finally { flushing = false; }
}

/** Auto-flush whenever connectivity returns. Returns an unsubscribe function. */
export function autoFlush(repo: SheetRepository): () => void {
  return NetInfo.addEventListener((s) => { if (s.isConnected && s.isInternetReachable !== false) void flush(repo); });
}
