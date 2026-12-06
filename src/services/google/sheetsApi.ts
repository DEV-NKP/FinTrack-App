import { CONFIG } from '@/config';
import { getAccessToken } from './auth';

export { ConflictError, GoogleApiError, NetworkError } from './errors';
export type { Cell, SheetsPort } from './errors';
import { GoogleApiError, NetworkError, type Cell } from './errors';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** fetch + bearer token + exponential backoff for 429/5xx. */
export async function gfetch<T>(url: string, init: RequestInit = {}, attempt = 0): Promise<T> {
  const token = await getAccessToken();
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
    });
  } catch {
    throw new NetworkError();
  }
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {
    await sleep(500 * 2 ** attempt + Math.random() * 250);
    return gfetch<T>(url, init, attempt + 1);
  }
  if (!res.ok) {
    let msg = res.statusText;
    try {
      msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? msg;
    } catch {
      /* ignore */
    }
    throw new GoogleApiError(res.status, msg);
  }
  return (await res.json()) as T;
}

/** Accepts a full URL (…/spreadsheets/d/<id>/edit…) or a bare id. */
export function parseSpreadsheetId(input: string): string | null {
  const m = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m?.[1]) return m[1];
  return /^[a-zA-Z0-9-_]{20,}$/.test(input.trim()) ? input.trim() : null;
}

const base = (id: string) => `${CONFIG.api.sheets}/${id}`;
const enc = encodeURIComponent;

export const sheetsApi = {
  /** Read many ranges in one call. Numbers/dates come back raw (dates as serial numbers). */
  async batchGet(id: string, ranges: string[]): Promise<Cell[][][]> {
    const q = ranges.map((r) => `ranges=${enc(r)}`).join('&');
    const url = `${base(id)}/values:batchGet?${q}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&majorDimension=ROWS`;
    const data = await gfetch<{ valueRanges: { values?: Cell[][] }[] }>(url);
    return data.valueRanges.map((v) => v.values ?? []);
  },
  /** Write many ranges at once. RAW: no locale parsing; we send serial dates and plain numbers. */
  async batchUpdate(id: string, data: { range: string; values: Cell[][] }[]): Promise<void> {
    await gfetch(`${base(id)}/values:batchUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: data.map((d) => ({ ...d, majorDimension: 'ROWS' })),
      }),
    });
  },
  /** Clear values only (formatting, validation and formulas elsewhere stay untouched). */
  async batchClear(id: string, ranges: string[]): Promise<void> {
    await gfetch(`${base(id)}/values:batchClear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ranges }),
    });
  },
  async sheetTitles(id: string): Promise<string[]> {
    const m = await gfetch<{ sheets: { properties: { title: string } }[] }>(
      `${base(id)}?fields=sheets.properties.title`,
    );
    return m.sheets.map((s) => s.properties.title);
  },
};
