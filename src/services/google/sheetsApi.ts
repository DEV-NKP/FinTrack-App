import { CONFIG } from '@/config';
import { markDirty } from '../freshness';
import { getAccessToken } from './auth';

export { ConflictError, GoogleApiError, NetworkError } from './errors';
export type { Cell, SheetsPort } from './errors';
import { GoogleApiError, NetworkError, type Cell } from './errors';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** At most this many requests to Google at once: a burst (many saves, a big refresh) queues instead of hitting rate limits. */
const MAX_PARALLEL = 4;
/** A request that gets no answer in this time is given up (and treated as "offline") instead of hanging the screen. */
const TIMEOUT_MS = 30_000;
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((go) => waiting.push(go));
  running++;
  try {
    return await job();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

/** fetch + bearer token + timeout + exponential backoff (with jitter, honouring Retry-After) for 429/5xx. */
export async function gfetch<T>(url: string, init: RequestInit = {}, attempt = 0): Promise<T> {
  const token = await getAccessToken();
  let res: Response;
  const ctrl = typeof AbortController === 'undefined' ? null : new AbortController();
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
  try {
    res = await slot(() =>
      fetch(url, {
        ...init,
        ...(ctrl ? { signal: ctrl.signal } : null),
        headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
      }),
    );
  } catch {
    throw new NetworkError();
  } finally {
    if (timer) clearTimeout(timer);
  }
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {
    const asked = Number(res.headers?.get?.('Retry-After'));
    const wait = Number.isFinite(asked) && asked > 0 ? Math.min(asked, 20) * 1000 : 500 * 2 ** attempt;
    await sleep(wait + Math.random() * 400);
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
  async batchUpdate(
    id: string,
    data: { range: string; values: Cell[][] }[],
    /** `quiet`: the write does not touch any data the lists show (app settings, the automation lock). */
    opts: { quiet?: boolean } = {},
  ): Promise<void> {
    if (!opts.quiet) markDirty(id); // even a failed/unknown write may have reached Google: the next load must not trust the saved copy
    await gfetch(`${base(id)}/values:batchUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: data.map((d) => ({ ...d, majorDimension: 'ROWS' })),
      }),
    });
    if (!opts.quiet) markDirty(id); // again after the response, so a load that began during the write is not mistaken for fresh
  },
  /** Clear values only (formatting, validation and formulas elsewhere stay untouched). */
  async batchClear(id: string, ranges: string[], opts: { quiet?: boolean } = {}): Promise<void> {
    if (!opts.quiet) markDirty(id);
    await gfetch(`${base(id)}/values:batchClear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ranges }),
    });
    if (!opts.quiet) markDirty(id);
  },
  async sheetTitles(id: string): Promise<string[]> {
    const m = await gfetch<{ sheets: { properties: { title: string } }[] }>(
      `${base(id)}?fields=sheets.properties.title`,
    );
    return m.sheets.map((s) => s.properties.title);
  },
};
