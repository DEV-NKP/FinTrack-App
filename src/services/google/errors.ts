export class GoogleApiError extends Error {
  constructor(public status: number, message: string) { super(message); this.name = 'GoogleApiError'; }
}
export class ConflictError extends Error {
  constructor(message = 'This row was changed in the Sheet since you opened it.') { super(message); this.name = 'ConflictError'; }
}
export class NetworkError extends Error {
  constructor(message = 'No connection to Google.') { super(message); this.name = 'NetworkError'; }
}
export type Cell = string | number | boolean | null;
/** The subset of the Sheets API the repository needs (lets tests use an in-memory fake). */
export interface SheetsPort {
  batchGet(id: string, ranges: string[]): Promise<Cell[][][]>;
  batchUpdate(id: string, data: { range: string; values: Cell[][] }[]): Promise<void>;
  batchClear(id: string, ranges: string[]): Promise<void>;
}
