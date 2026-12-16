import * as Crypto from 'expo-crypto';
import { CONFIG } from '@/config';
import { ANCHORS, CELLS, TAB, isOlderTemplate, normalise, tablesFor } from '@/schema/sheetSchema';
import { buildRenameWrites, RenameKind } from '@/domain/rename';
import { NewTransaction, SheetConfig, Transaction } from '@/types';
import { sheetsApi } from '../google/sheetsApi';
import * as C from './codecs';
import * as meta from './metaStore';
import type { InvestmentLink, SchedulePlan } from '@/types';
import type { Cell } from '../google/errors';
import { SlotTable } from './slotTable';

export interface DoctorIssue {
  level: 'error' | 'warn' | 'info';
  code: string;
  message: string;
}
export interface DoctorReport {
  ok: boolean;
  issues: DoctorIssue[];
  templateVersion?: string;
}

/** "Sheet Doctor": confirms a spreadsheet matches the template the app expects before we touch it. */
export async function validateSheet(id: string): Promise<DoctorReport> {
  const issues: DoctorIssue[] = [];
  const titles = await sheetsApi.sheetTitles(id);
  for (const t of Object.values(TAB)) {
    if (t === TAB.App || t === TAB.Guide) continue;
    if (!titles.includes(t))
      issues.push({ level: 'error', code: 'MISSING_TAB', message: `Missing sheet tab "${t}".` });
  }
  if (issues.some((i) => i.level === 'error')) return { ok: false, issues };

  const [anchors, meta] = await Promise.all([
    sheetsApi.batchGet(
      id,
      ANCHORS.map(([r]) => r),
    ),
    titles.includes(TAB.App)
      ? sheetsApi.batchGet(id, [`${TAB.App}!B2:B3`])
      : Promise.resolve([[] as never[][]]),
  ]);
  ANCHORS.forEach(([range, expected], i) => {
    const flat = (anchors[i] ?? []).flat();
    const got = flat.map(normalise).join('|');
    if (got !== expected)
      issues.push({
        level: 'error',
        code: 'HEADER_MISMATCH',
        message: `${range} should read "${expected}" but is "${got}".`,
      });
  });
  const version = String(meta[0]?.[1]?.[0] ?? '');
  if (!titles.includes(TAB.App))
    issues.push({
      level: 'warn',
      code: 'NO_APP_SHEET',
      message: 'No _App sheet: this sheet predates the app, so some limits may be lower.',
    });
  else if (version && isOlderTemplate(version))
    issues.push({
      level: 'info',
      code: 'OLDER_TEMPLATE',
      message: `This sheet uses template ${version}. It works fine; template ${CONFIG.template.version} adds room for more categories.`,
    });
  else if (version && version !== CONFIG.template.version)
    issues.push({
      level: 'warn',
      code: 'NEWER_TEMPLATE',
      message: `This sheet uses template ${version}, newer than this app (${CONFIG.template.version}). Update the app.`,
    });
  return { ok: !issues.some((i) => i.level === 'error'), issues, templateVersion: version || undefined };
}

/** Reads every stored entry whose key starts with `prefix`. `keepPrefix` keeps it in the returned keys. */
function parseGroup<T>(
  stored: Record<string, string>,
  prefix: string,
  keepPrefix = false,
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(stored)) {
    if (!k.startsWith(prefix)) continue;
    try {
      out[keepPrefix ? k : k.slice(prefix.length)] = JSON.parse(v) as T;
    } catch {
      /* skip a damaged entry */
    }
  }
  return out;
}

/** What one full read of the Sheet returns, kept on the phone so the app can open instantly. */
export interface RawSnapshot {
  res: Cell[][][];
  stored: Record<string, string>;
}

export class SheetRepository {
  readonly transactions: SlotTable<Transaction>;
  readonly categories;
  readonly accounts;
  readonly payments;
  readonly keywords;
  readonly investments;
  readonly goals;
  readonly loans;
  readonly recurring;

  constructor(
    public readonly spreadsheetId: string,
    public readonly templateVersion?: string,
  ) {
    const id = spreadsheetId;
    const TABLES = tablesFor(templateVersion);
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
    return this.decode(await this.fetchRaw());
  }

  /** Reads everything from the Sheet without decoding (so it can be saved on the phone as it is). */
  async fetchRaw(): Promise<RawSnapshot> {
    const tables = [
      this.transactions,
      this.categories,
      this.accounts,
      this.payments,
      this.keywords,
      this.investments,
      this.goals,
      this.loans,
      this.recurring,
    ] as const;
    const [res, stored] = await Promise.all([
      sheetsApi.batchGet(this.spreadsheetId, [
        ...tables.map((t) => t.range),
        CELLS.config,
        CELLS.emergencyFundSaved,
      ]),
      meta.loadMeta(this.spreadsheetId),
    ]);
    return { res, stored };
  }

  /** Turns the raw Sheet values into app data. Also remembers each row, so edits can detect that someone else changed it. */
  decode(raw: RawSnapshot) {
    const { res, stored } = raw;
    const cfgCol = (res[9] ?? []).map((r) => Number(r[0] ?? 0));
    const config: SheetConfig = {
      warnThreshold: cfgCol[0] ?? 0.8,
      efMonths: cfgCol[1] ?? 6,
      saveRate: cfgCol[2] ?? 0.2,
      investAlertDays: cfgCol[3] ?? 30,
      dueAlertDays: cfgCol[4] ?? 7,
      reconcileTolerance: cfgCol[5] ?? 1,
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
      /** Investment <-> bank links, keyed by `linkKey()`. */
      links: parseGroup<InvestmentLink>(stored, 'invlink:'),
      /** Payment plans of goals (`goal:<name>`) and bills (`bill:<name>`). */
      plans: {
        ...parseGroup<SchedulePlan>(stored, 'goal:', true),
        ...parseGroup<SchedulePlan>(stored, 'bill:', true),
      },
    };
  }

  /** Connect an investment to a bank account (or pass null to disconnect). */
  saveInvestmentLink(key: string, link: InvestmentLink | null): Promise<void> {
    return meta.saveMeta(this.spreadsheetId, 'invlink:' + key, link ? JSON.stringify(link) : null);
  }
  /** Save one stored entry as it is (used for app settings). `key` includes its prefix, e.g. `settings:main`. */
  saveMetaEntry(key: string, json: string | null): Promise<void> {
    return meta.saveMeta(this.spreadsheetId, key, json);
  }
  /** Save (or remove) the payment plan of a goal or bill. `fullKey` is `goal:<name>` or `bill:<name>`. */
  savePlan(fullKey: string, plan: SchedulePlan | null): Promise<void> {
    return meta.saveMeta(this.spreadsheetId, fullKey, plan ? JSON.stringify(plan) : null);
  }

  async writeConfig(c: SheetConfig): Promise<void> {
    await sheetsApi.batchUpdate(this.spreadsheetId, [
      {
        range: CELLS.config,
        values: [
          [c.warnThreshold],
          [c.efMonths],
          [c.saveRate],
          [c.investAlertDays],
          [c.dueAlertDays],
          [c.reconcileTolerance],
        ],
      },
    ]);
  }
  async writeEmergencyFund(amount: number): Promise<void> {
    await sheetsApi.batchUpdate(this.spreadsheetId, [
      { range: CELLS.emergencyFundSaved, values: [[amount]] },
    ]);
  }

  /** New transactions get a stable Entry ID so edits/deletes survive row moves and offline replays. */
  newTransaction(input: Omit<NewTransaction, 'id'> & { id?: string }): NewTransaction {
    return { ...input, id: input.id ?? Crypto.randomUUID() };
  }
  addTransaction(t: NewTransaction): Promise<number> {
    return this.transactions.add(t);
  }

  /** Rows typed by hand in the Sheet have no Entry ID yet - give them one (column L only). */
  async ensureEntryIds(list: Transaction[]): Promise<Transaction[]> {
    const missing = list.filter((t) => !t.id);
    if (!missing.length) return list;
    const ids = new Map(missing.map((t) => [t.row, Crypto.randomUUID()] as const));
    try {
      for (let i = 0; i < missing.length; i += 400) {
        await sheetsApi.batchUpdate(
          this.spreadsheetId,
          missing
            .slice(i, i + 400)
            .map((t) => ({ range: `${TAB.Transactions}!L${t.row}`, values: [[ids.get(t.row)!]] })),
        );
      }
    } catch {
      return list; /* read-only or offline: try again on the next load */
    }
    return list.map((t) => (ids.has(t.row) ? { ...t, id: ids.get(t.row)! } : t));
  }

  /** Carry a rename through every transaction / recurring item / keyword that uses the old name. Returns how many cells changed. */
  async cascadeRename(
    kind: RenameKind,
    oldName: string,
    newName: string,
    data: {
      transactions: Transaction[];
      recurring: { row: number; account: string; category: string }[];
      keywords: { row: number; category: string }[];
    },
  ): Promise<number> {
    const writes = buildRenameWrites(
      kind,
      oldName,
      newName,
      data.transactions,
      data.recurring as never,
      data.keywords as never,
    );
    for (let i = 0; i < writes.length; i += 400)
      await sheetsApi.batchUpdate(this.spreadsheetId, writes.slice(i, i + 400));
    return writes.length;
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
