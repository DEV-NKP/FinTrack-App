/**
 * SINGLE SOURCE OF TRUTH for the Google Sheet layout (template v1.1.0).
 * Mirrors docs/SHEET_SCHEMA.md. NEVER write to formula columns or rows outside these ranges.
 */
export const TAB = {
  Transactions: 'Transactions',
  Settings: 'Settings',
  Accounts: 'Accounts',
  Budget: 'Budget',
  Summary: 'Summary',
  Investments: 'Investments',
  Goals: 'Goals',
  Loans: 'Loans',
  Recurring: 'Recurring',
  Dashboard: 'Dashboard',
  Guide: 'Guide',
  App: '_App',
} as const;

export interface TableDef {
  tab: string;
  firstRow: number;
  lastRow: number;
  /** Column span that is READ (letters). */
  readCols: [string, string];
  /** Zero-based index ranges (within the read span) the app may WRITE. Everything else is formulas. */
  writeSegments: [number, number][];
}

const BASE = {
  // A:H input, I:K formulas, L entry id
  transactions: {
    tab: TAB.Transactions,
    firstRow: 2,
    lastRow: 5001,
    readCols: ['A', 'L'],
    writeSegments: [
      [0, 7],
      [11, 11],
    ],
  },
  categories: { tab: TAB.Settings, firstRow: 5, lastRow: 39, readCols: ['A', 'C'], writeSegments: [[0, 2]] },
  accounts: { tab: TAB.Settings, firstRow: 5, lastRow: 16, readCols: ['E', 'G'], writeSegments: [[0, 2]] },
  payments: { tab: TAB.Settings, firstRow: 5, lastRow: 16, readCols: ['I', 'I'], writeSegments: [[0, 0]] },
  keywords: { tab: TAB.Settings, firstRow: 5, lastRow: 104, readCols: ['K', 'L'], writeSegments: [[0, 1]] },
  investments: {
    tab: TAB.Investments,
    firstRow: 14,
    lastRow: 33,
    readCols: ['A', 'I'],
    writeSegments: [[0, 8]],
  },
  goals: { tab: TAB.Goals, firstRow: 18, lastRow: 32, readCols: ['A', 'E'], writeSegments: [[0, 4]] },
  loans: { tab: TAB.Loans, firstRow: 9, lastRow: 18, readCols: ['A', 'F'], writeSegments: [[0, 5]] },
  recurring: { tab: TAB.Recurring, firstRow: 9, lastRow: 38, readCols: ['A', 'G'], writeSegments: [[0, 6]] },
} as const satisfies Record<string, TableDef>;

export const LATEST_TEMPLATE = '1.2.0';
export type Tables = { -readonly [K in keyof typeof BASE]: TableDef };
const versionNum = (v?: string): number => {
  const [a = 1, b = 0] = (v ?? '1.1.0').split('.').map(Number);
  return a * 100 + b;
};
/** Capacity depends on the template version the Sheet was created from (v1.1: 35 categories, v1.2+: 60). */
export function tablesFor(version?: string): Tables {
  const t: Tables = JSON.parse(JSON.stringify(BASE)) as Tables;
  t.categories.lastRow = versionNum(version) >= 102 ? 64 : 39;
  return t;
}
export const isOlderTemplate = (v?: string): boolean => versionNum(v) < versionNum(LATEST_TEMPLATE);
export const TABLES: Tables = tablesFor(LATEST_TEMPLATE);

/** Single cells. */
export const CELLS = {
  emergencyFundSaved: `${TAB.Goals}!B8`,
  config: `${TAB.Settings}!O5:O10`, // warn, efMonths, saveRate, invDays, dueDays, tolerance
  templateVersion: `${TAB.App}!B3`,
  templateName: `${TAB.App}!B2`,
  accountActual: (row: number) => `${TAB.Accounts}!J${row}`, // Accounts rows 5..16 (reconciliation input)
  accountReconciledOn: (row: number) => `${TAB.Accounts}!M${row}`,
} as const;

/** Anchor cells used by Sheet Doctor to recognise the template. [range, expected normalised text] */
export const ANCHORS: [string, string][] = [
  [
    `${TAB.Transactions}!A1:L1`,
    'date|type|account (from)|to account (transfers only)|category (blank = auto)|amount (৳)|payment method|note / description|final category (auto)|month|check|entry id (app)',
  ],
  [`${TAB.Settings}!A4`, 'category'],
  [`${TAB.Settings}!E4`, 'account'],
  [`${TAB.Settings}!I4`, 'payment method'],
  [`${TAB.Settings}!K4`, 'keyword (in note)'],
  [`${TAB.Settings}!N4`, 'rule'],
  [`${TAB.Investments}!A13`, 'type'],
  [`${TAB.Goals}!A17`, 'goal'],
  [`${TAB.Loans}!A8`, 'loan name'],
  [`${TAB.Recurring}!A8`, 'name'],
  [`${TAB.Accounts}!A4`, 'account'],
];
export const normalise = (s: unknown): string =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
