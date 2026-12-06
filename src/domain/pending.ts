import { NewTransaction, Transaction } from '@/types';

export type PendingOp =
  | { opId: string; kind: 'tx.add'; tx: NewTransaction }
  | { opId: string; kind: 'tx.update'; txId: string; tx: NewTransaction }
  | { opId: string; kind: 'tx.delete'; txId: string };

/** Shows queued-but-not-yet-synced edits on top of a (possibly stale/offline) snapshot, so nothing "disappears" after a restart. */
export function applyPending(list: Transaction[], pending: PendingOp[]): Transaction[] {
  let out = [...list];
  let temp = -1;
  for (const op of pending) {
    if (op.kind === 'tx.add') {
      if (!out.some((t) => t.id === op.tx.id)) out.push({ ...op.tx, row: temp-- });
    } else if (op.kind === 'tx.update')
      out = out.map((t) => (t.id === op.txId ? { ...t, ...op.tx, row: t.row } : t));
    else out = out.filter((t) => t.id !== op.txId);
  }
  return out;
}
