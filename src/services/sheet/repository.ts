import * as Crypto from 'expo-crypto';
import { CONFIG } from '@/config';
import { ANCHORS, CELLS, TABLES, TAB, normalise } from '@/schema/sheetSchema';
import { NewTransaction, SheetConfig, Transaction } from '@/types';
import { sheetsApi } from '../google/sheetsApi';
import * as C from './codecs';
import { SlotTable } from './slotTable';

export interface DoctorIssue { level: 'error' | 'warn'; code: string; message: string }
export interface DoctorReport { ok: boolean; issues: DoctorIssue[]; templateVersion?: string }

/** "Sheet Doctor": confirms a spreadsheet matches the template the app expects before we touch it. */
export async function validateSheet(id: string): Promise<DoctorReport> {
  const issues: DoctorIssue[] = [];
  const titles = await sheetsApi.sheetTitles(id);
  for (const t of Object.values(TAB)) {
    if (t === TAB.App || t === TAB.Guide) continue;
    if (!titles.includes(t)) issues.push({ level: 'error', code: 'MISSING_TAB', message: `Missing sheet tab "${t}".` });
  }
  if (issues.some((i) => i.level === 'error')) return { ok: false, issues };

  const [anchors, meta] = await Promise.all([
    sheetsApi.batchGet(id, ANCHORS.map(([r]) => r)),
    titles.includes(TAB.App) ? sheetsApi.batchGet(id, [`${TAB.App}!B2:B3`]) : Promise.resolve([[] as never[][]]),
  ]);
  ANCHORS.forEach(([range, expected], i) => {
    const flat = (anchors[i] ?? []).flat();
    const got = flat.map(normalise).join('|');
    if (got !== expected) issues.push({ level: 'error', code: 'HEADER_MISMATCH', message: `${range} should read "${expected}" but is "${got}".` });
  });
  const version = String(meta[0]?.[1]?.[0] ?? '');
  if (!titles.includes(TAB.App)) issues.push({ level: 'warn', code: 'NO_APP_SHEET', message: 'No _App sheet: this sheet predates the app. Sheet Doctor can add it.' });
  else if (version !== CONFIG.template.version) issues.push({ level: 'warn', code: 'VERSION', message: `Template version ${version || 'unknown'} differs from ${CONFIG.template.version}.` });
  return { ok: !issues.some((i) => i.level === 'error'), issues, templateVersion: version || undefined };
}

export class SheetRepository {
  readonly transactions: SlotTable<Transaction>;
  readonly categories; readonly accounts; readonly payments; readonly keywords;
  readonly investments; readonly goals; readonly loans; readonly recurring;

  constructor(public readonly spreadsheetId: string) {
    const id = spreadsheetId;
    this.transactions = new SlotTable(sheetsApi, id, TABLES.transactions, C.txCodec);
    this.categories = new SlotTable(sheetsApi, id, TABLES.categories, C.categoryCodec);
    this.accounts = new SlotTable(sheetsApi, id, TABLES.accounts, C.accountCodec);
    this.payments = new SlotTable(sheetsApi, id, TABLES.payments, C.paymentCodec);
    this.keywords = new SlotTable(sheetsApi, id, TABLES.keywords, C.keywordCodec);
    this.investments = new SlotTable(sheetsApi, id, TABLES.investments, C.investmentCodec);
    this.goals = new SlotTable(sheetsApi, id, TABLES.goals, C.goalCodec);
    this.loans = new SlotTable(sheetsApi, id, TABLES.loans, C.loanCodec);
    this.recurring = new SlotTable(sheetsApi, id, TABLES.recurring, C.recurringCodec);
  }

  /** One network round-trip for the whole data set. */
  async loadAll() {
    const tables = [this.transactions, this.categories, this.accounts, this.payments, this.keywords,
                    this.investments, this.goals, this.loans, this.recurring] as const;
    const res = await sheetsApi.batchGet(this.spreadsheetId, [...tables.map((t) => t.range), CELLS.config, CELLS.emergencyFundSaved]);
    const cfgCol = (res[9] ?? []).map((r) => Number(r[0] ?? 0));
    const config: SheetConfig = {
      warnThreshold: cfgCol[0] ?? 0.8, efMonths: cfgCol[1] ?? 6, saveRate: cfgCol[2] ?? 0.2,
      investAlertDays: cfgCol[3] ?? 30, dueAlertDays: cfgCol[4] ?? 7, reconcileTolerance: cfgCol[5] ?? 1,
    };
    return {
      transactions: this.transactions.ingest(res[0] ?? []),
      categories: this.categories.ingest(res[1] ?? []),
      accounts: this.accounts.ingest(res[2] ?? []),
      payments: this.payments.ingest(res[3] ?? []),
      keywords: this.keywords.ingest(res[4] ?? []),
      investments: this.investments.ingest(res[5] ?? []),
      goals: this.goals.ingest(res[6] ?? []),
      loans: this.loans.ingest(res[7] ?? []),
      recurring: this.recurring.ingest(res[8] ?? []),
      config,
      emergencyFundSaved: Number(res[10]?.[0]?.[0] ?? 0),
    };
  }

  async writeConfig(c: SheetConfig): Promise<void> {
    await sheetsApi.batchUpdate(this.spreadsheetId, [{
      range: CELLS.config,
      values: [[c.warnThreshold], [c.efMonths], [c.saveRate], [c.investAlertDays], [c.dueAlertDays], [c.reconcileTolerance]],
    }]);
  }
  async writeEmergencyFund(amount: number): Promise<void> {
    await sheetsApi.batchUpdate(this.spreadsheetId, [{ range: CELLS.emergencyFundSaved, values: [[amount]] }]);
  }

  /** New transactions get a stable Entry ID so edits/deletes survive row moves and offline replays. */
  newTransaction(input: Omit<NewTransaction, 'id'> & { id?: string }): NewTransaction {
    return { ...input, id: input.id ?? Crypto.randomUUID() };
  }
  addTransaction(t: NewTransaction): Promise<number> { return this.transactions.add(t); }

  /** Rows typed by hand in the Sheet have no Entry ID yet - give them one (column L only). */
  async ensureEntryIds(list: Transaction[]): Promise<Transaction[]> {
    const missing = list.filter((t) => !t.id);
    if (!missing.length) return list;
    const ids = new Map(missing.map((t) => [t.row, Crypto.randomUUID()] as const));
    await sheetsApi.batchUpdate(this.spreadsheetId, missing.map((t) => ({ range: `${TAB.Transactions}!L${t.row}`, values: [[ids.get(t.row)!]] })));
    return list.map((t) => (ids.has(t.row) ? { ...t, id: ids.get(t.row)! } : t));
  }

  /** Reconciliation inputs on the Accounts tab (rows 5-16 mirror Settings accounts rows 5-16). */
  async reconcileAccount(settingsRow: number, actualBalance: number, onIso: string): Promise<void> {
    const serial = Math.round((Date.parse(onIso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86_400_000);
    await sheetsApi.batchUpdate(this.spreadsheetId, [
      { range: CELLS.accountActual(settingsRow), values: [[actualBalance]] },
      { range: CELLS.accountReconciledOn(settingsRow), values: [[serial]] },
    ]);
  }
}
