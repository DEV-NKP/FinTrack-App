import { Transaction, RecurringItem, KeywordRule } from '@/types';

export type RenameKind = 'account' | 'category' | 'payment';
export interface CellWrite {
  range: string;
  values: (string | number)[][];
}

/** How many existing entries reference a name (used to warn before rename/delete). */
export function usageCount(
  kind: RenameKind,
  name: string,
  txs: Transaction[],
  recurring: RecurringItem[],
  keywords: KeywordRule[],
): number {
  if (!name) return 0;
  let n = 0;
  for (const t of txs) {
    if (kind === 'account' && (t.account === name || t.toAccount === name)) n++;
    if (kind === 'category' && t.category === name) n++;
    if (kind === 'payment' && t.payment === name) n++;
  }
  for (const r of recurring) {
    if ((kind === 'account' && r.account === name) || (kind === 'category' && r.category === name)) n++;
  }
  if (kind === 'category') for (const k of keywords) if (k.category === name) n++;
  return n;
}

/** Cell-level writes that carry a rename through Transactions, Recurring and keyword rules. Only touches matching cells. */
export function buildRenameWrites(
  kind: RenameKind,
  oldName: string,
  newName: string,
  txs: Transaction[],
  recurring: RecurringItem[],
  keywords: KeywordRule[],
): CellWrite[] {
  const w: CellWrite[] = [];
  const put = (range: string) => w.push({ range, values: [[newName]] });
  for (const t of txs) {
    if (t.row < 2) continue;
    if (kind === 'account') {
      if (t.account === oldName) put(`Transactions!C${t.row}`);
      if (t.toAccount === oldName) put(`Transactions!D${t.row}`);
    }
    if (kind === 'category' && t.category === oldName) put(`Transactions!E${t.row}`);
    if (kind === 'payment' && t.payment === oldName) put(`Transactions!G${t.row}`);
  }
  for (const r of recurring) {
    if (kind === 'account' && r.account === oldName) put(`Recurring!F${r.row}`);
    if (kind === 'category' && r.category === oldName) put(`Recurring!G${r.row}`);
  }
  if (kind === 'category') for (const k of keywords) if (k.category === oldName) put(`Settings!L${k.row}`);
  return w;
}
