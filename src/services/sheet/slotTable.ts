import { TableDef } from '@/schema/sheetSchema';
import { Cell, ConflictError, SheetsPort, TableFullError } from '../google/errors';

const colNum = (c: string): number => c.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const colName = (n: number): string => {
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

export interface Codec<T extends { row: number }> {
  /** `values` is the full read span, padded with ''. Return null for an empty slot. */
  decode(values: Cell[], row: number): T | null;
  /** Return the full read-span array; only the table's writeSegments are ever sent to Google. */
  encode(item: Omit<T, 'row'>): Cell[];
}

export { TableFullError };

/**
 * A fixed-capacity table inside the template (e.g. Recurring rows 9-38).
 * Rows are slots: add = first empty slot, remove = clear values, NEVER insert/delete sheet rows
 * (that would shift formulas and named ranges).
 */
export class SlotTable<T extends { row: number }> {
  private raw = new Map<number, Cell[]>();
  private first: number;
  private last: number;
  private width: number;

  constructor(
    private api: SheetsPort,
    private id: string,
    private def: TableDef,
    private codec: Codec<T>,
  ) {
    this.first = colNum(def.readCols[0]);
    this.last = colNum(def.readCols[1]);
    this.width = this.last - this.first + 1;
  }

  get range(): string {
    const d = this.def;
    return `${d.tab}!${d.readCols[0]}${d.firstRow}:${d.readCols[1]}${d.lastRow}`;
  }
  private rowRange = (row: number) =>
    `${this.def.tab}!${this.def.readCols[0]}${row}:${this.def.readCols[1]}${row}`;
  private segRanges = (row: number) =>
    this.def.writeSegments.map(
      ([s, e]) => `${this.def.tab}!${colName(this.first + s)}${row}:${colName(this.first + e)}${row}`,
    );
  private pad = (r: Cell[] = []): Cell[] => Array.from({ length: this.width }, (_, i) => r[i] ?? '');

  /** Turn a values.get result into entities and remember raw rows for conflict checks. */
  ingest(values: Cell[][]): T[] {
    this.raw.clear();
    const out: T[] = [];
    values.forEach((r, i) => {
      const row = this.def.firstRow + i;
      const padded = this.pad(r);
      const item = this.codec.decode(padded, row);
      if (item) {
        this.raw.set(row, padded);
        out.push(item);
      }
    });
    return out;
  }
  /**
   * Reads ONE column of the table (for example the Entry ID column) and returns value -> rows. Much lighter than reading
   * every column: used to check "does this entry already exist?" and to find duplicates on big Sheets.
   */
  async keyRows(colIndex: number): Promise<Map<string, number[]>> {
    const c = colName(this.first + colIndex);
    const [col] = await this.api.batchGet(this.id, [
      `${this.def.tab}!${c}${this.def.firstRow}:${c}${this.def.lastRow}`,
    ]);
    const out = new Map<string, number[]>();
    (col ?? []).forEach((r, i) => {
      const v = r?.[0];
      if (v === undefined || v === null || v === '') return;
      const key = String(v);
      out.set(key, [...(out.get(key) ?? []), this.def.firstRow + i]);
    });
    return out;
  }

  async list(): Promise<T[]> {
    const [values] = await this.api.batchGet(this.id, [this.range]);
    return this.ingest(values ?? []);
  }

  private async firstFreeRow(): Promise<number> {
    const [s0] = this.def.writeSegments[0]!;
    const c = colName(this.first + s0);
    const [col] = await this.api.batchGet(this.id, [
      `${this.def.tab}!${c}${this.def.firstRow}:${c}${this.def.lastRow}`,
    ]);
    const used = col ?? [];
    for (let i = 0; i < this.def.lastRow - this.def.firstRow + 1; i++) {
      const v = used[i]?.[0];
      if (v === undefined || v === '' || v === null) return this.def.firstRow + i;
    }
    throw new TableFullError(this.def.tab);
  }

  private async write(row: number, item: Omit<T, 'row'>): Promise<void> {
    const values = this.codec.encode(item);
    await this.api.batchUpdate(
      this.id,
      this.def.writeSegments.map(([s, e], i) => ({
        range: this.segRanges(row)[i]!,
        values: [values.slice(s, e + 1)],
      })),
    );
  }
  /** Throws ConflictError if someone changed the row since we last read it. */
  private async assertUnchanged(row: number): Promise<void> {
    const before = this.raw.get(row);
    if (!before) return;
    const [now] = await this.api.batchGet(this.id, [this.rowRange(row)]);
    const current = this.pad(now?.[0]);
    for (const [s, e] of this.def.writeSegments) {
      for (let i = s; i <= e; i++) if (String(current[i]) !== String(before[i])) throw new ConflictError();
    }
  }

  async add(item: Omit<T, 'row'>): Promise<number> {
    const row = await this.firstFreeRow();
    await this.write(row, item);
    this.raw.set(row, this.codec.encode(item));
    return row;
  }
  /** Adds several rows with ONE read and ONE write (instead of three requests per row): used when many entries are saved together. */
  async addMany(items: Omit<T, 'row'>[]): Promise<number[]> {
    if (!items.length) return [];
    const [s0] = this.def.writeSegments[0]!;
    const c = colName(this.first + s0);
    const [col] = await this.api.batchGet(this.id, [
      `${this.def.tab}!${c}${this.def.firstRow}:${c}${this.def.lastRow}`,
    ]);
    const used = col ?? [];
    const rows: number[] = [];
    for (let i = 0; i < this.def.lastRow - this.def.firstRow + 1 && rows.length < items.length; i++) {
      const v = used[i]?.[0];
      if (v === undefined || v === '' || v === null) rows.push(this.def.firstRow + i);
    }
    if (rows.length < items.length) throw new TableFullError(this.def.tab);
    const data = rows.flatMap((row, n) => {
      const values = this.codec.encode(items[n]!);
      const ranges = this.segRanges(row);
      return this.def.writeSegments.map(([s, e], i) => ({
        range: ranges[i]!,
        values: [values.slice(s, e + 1)],
      }));
    });
    await this.api.batchUpdate(this.id, data);
    rows.forEach((row, n) => this.raw.set(row, this.codec.encode(items[n]!)));
    return rows;
  }
  async update(row: number, item: Omit<T, 'row'>, opts: { force?: boolean } = {}): Promise<void> {
    if (!opts.force) await this.assertUnchanged(row);
    await this.write(row, item);
    this.raw.set(row, this.codec.encode(item));
  }
  async remove(row: number, opts: { force?: boolean } = {}): Promise<void> {
    if (!opts.force) await this.assertUnchanged(row);
    await this.api.batchClear(this.id, this.segRanges(row));
    this.raw.delete(row);
  }
}
