import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { ConflictError, NetworkError } from '../google/errors';
import { SheetRepository } from '../sheet/repository';
import { PendingOp } from '@/domain/pending';
import { belongsTo } from '@/domain/profiles';
import { NewTransaction } from '@/types';

/**
 * Offline-first write queue. Writes are saved on the phone first, then replayed to the Sheet.
 * Operations are idempotent because transactions are keyed by Entry ID, not by row number.
 */
export type QueueOp = PendingOp & {
  at: number;
  /** Which Sheet (profile) the change belongs to. Older saved changes have none and belong to the connected Sheet. */ sheetId?: string;
};
type Distributive<T> = T extends unknown ? Omit<T, 'opId' | 'at' | 'sheetId'> : never;
export interface QueueState {
  pending: QueueOp[];
  conflicts: QueueOp[];
}
const KEY = 'fintrack.queue.v1';
type Listener = (s: QueueState) => void;

let state: QueueState = { pending: [], conflicts: [] };
const listeners = new Set<Listener>();
let flushing = false;

const persist = async () => {
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l(state));
};
export const getQueueState = (): QueueState => state;
export const subscribe = (l: Listener) => {
  listeners.add(l);
  l(state);
  return () => {
    listeners.delete(l);
  };
};

export async function initQueue(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) state = JSON.parse(raw) as QueueState;
  } catch {
    state = { pending: [], conflicts: [] };
  }
  listeners.forEach((l) => l(state));
}
/** Forget queued changes for a Sheet that was removed from this phone. */
export async function dropQueueFor(sheetId: string): Promise<void> {
  state = {
    pending: state.pending.filter((o) => o.sheetId !== sheetId),
    conflicts: state.conflicts.filter((o) => o.sheetId !== sheetId),
  };
  await persist();
}
export async function clearQueue(): Promise<void> {
  state = { pending: [], conflicts: [] };
  await AsyncStorage.removeItem(KEY);
  listeners.forEach((l) => l(state));
}

/** Queued changes that belong to one Sheet (profile). */
export const pendingFor = (sheetId: string, s: QueueState = state): QueueState => ({
  pending: s.pending.filter((o) => belongsTo(o, sheetId)),
  conflicts: s.conflicts.filter((o) => belongsTo(o, sheetId)),
});
const isMine = (o: QueueOp, sheetId: string): boolean => belongsTo(o, sheetId);

export async function enqueue(op: Distributive<QueueOp>, sheetId?: string): Promise<void> {
  const full = {
    ...op,
    opId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(),
    ...(sheetId ? { sheetId } : null),
  } as QueueOp;
  state = { ...state, pending: [...state.pending, full] };
  await persist();
}

/** Several changes at once (for example 12 DPS instalments): saved to the phone in one go. */
export async function enqueueMany(ops: Distributive<QueueOp>[], sheetId?: string): Promise<void> {
  if (!ops.length) return;
  const at = Date.now();
  const full = ops.map(
    (op, i) =>
      ({
        ...op,
        opId: `${at}-${i}-${Math.random().toString(36).slice(2, 8)}`,
        at,
        ...(sheetId ? { sheetId } : null),
      }) as QueueOp,
  );
  state = { ...state, pending: [...state.pending, ...full] };
  await persist();
}

const opId = (op: QueueOp): string => ('txId' in op ? op.txId : op.tx.id);

/** Column index of the Entry ID inside the transactions range (A..L). */
const ENTRY_ID_COL = 11;
/** Most new entries written in one request. */
const MAX_BATCH = 100;

async function apply(repo: SheetRepository, op: QueueOp): Promise<void> {
  // Only the Entry ID column is read (not the whole table), so this stays fast on big Sheets.
  const rows = (await repo.transactions.keyRows(ENTRY_ID_COL)).get(opId(op));
  const existing = rows?.length ? { row: rows[0]! } : undefined;
  switch (op.kind) {
    case 'tx.add':
      if (existing) return; // already applied (replay after a dropped response)
      await repo.addTransaction(op.tx);
      return;
    case 'tx.update':
      if (!existing) throw new ConflictError('This transaction no longer exists in the Sheet.');
      await repo.transactions.update(existing.row, op.tx);
      return;
    case 'tx.delete':
      if (!existing) return;
      await repo.transactions.remove(existing.row);
      return;
  }
}

/** Replays this Sheet's pending ops in order (other profiles' changes wait for their own Sheet). Stops on network errors; parks conflicts for the user. */
export async function flush(repo: SheetRepository): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    for (;;) {
      const op = state.pending.find((o) => isMine(o, repo.spreadsheetId));
      if (!op) break;
      try {
        if (op.kind === 'tx.add') {
          // A run of new entries is written together: one read and one write, not three requests for each.
          const group: QueueOp[] = [];
          for (const o of state.pending) {
            if (!isMine(o, repo.spreadsheetId)) continue;
            if (o.kind !== 'tx.add' || group.length >= MAX_BATCH) break;
            group.push(o);
          }
          const known = await repo.transactions.keyRows(ENTRY_ID_COL);
          const seen = new Set<string>();
          const fresh: NewTransaction[] = [];
          for (const o of group) {
            if (o.kind !== 'tx.add' || known.has(o.tx.id) || seen.has(o.tx.id)) continue; // already in the Sheet: replay
            seen.add(o.tx.id);
            fresh.push(o.tx);
          }
          await repo.transactions.addMany(fresh);
          state = { ...state, pending: state.pending.filter((o) => !group.includes(o)) };
        } else {
          await apply(repo, op);
          state = { ...state, pending: state.pending.filter((o) => o !== op) };
        }
      } catch (e) {
        if (e instanceof ConflictError)
          state = { pending: state.pending.filter((o) => o !== op), conflicts: [...state.conflicts, op] };
        else if (e instanceof NetworkError) break;
        else throw e;
      }
      await persist();
    }
  } finally {
    flushing = false;
  }
}

/** "Keep mine" overwrites the Sheet with the phone's version; "Keep Sheet's" drops the phone's change. */
export async function resolveConflict(
  repo: SheetRepository,
  id: string,
  choice: 'mine' | 'sheet',
): Promise<void> {
  const op = state.conflicts.find((o) => o.opId === id);
  if (!op) return;
  if (choice === 'mine') {
    const existing = (await repo.transactions.list()).find((t) => t.id === opId(op));
    if (op.kind === 'tx.update') {
      if (existing) await repo.transactions.update(existing.row, op.tx, { force: true });
      else await repo.addTransaction(op.tx);
    } else if (op.kind === 'tx.delete') {
      if (existing) await repo.transactions.remove(existing.row, { force: true });
    } else if (!existing) await repo.addTransaction(op.tx);
  }
  state = { ...state, conflicts: state.conflicts.filter((o) => o.opId !== id) };
  await persist();
}
export const describeOp = (op: QueueOp): string =>
  op.kind === 'tx.delete'
    ? 'Delete a transaction'
    : `${op.kind === 'tx.add' ? 'Add' : 'Change'}: ${op.tx.note || op.tx.type} (${op.tx.amount})`;

/** Auto-flush whenever connectivity returns. Returns an unsubscribe function. */
export function autoFlush(repos: SheetRepository | SheetRepository[]): () => void {
  const list = Array.isArray(repos) ? repos : [repos];
  return NetInfo.addEventListener((s) => {
    if (!(s.isConnected && s.isInternetReachable !== false)) return;
    void (async () => {
      for (const r of list) {
        try {
          await flush(r);
        } catch {
          /* one profile failing must not block the others */
        }
      }
    })();
  });
}
export type { NewTransaction };
