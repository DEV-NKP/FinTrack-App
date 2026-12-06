export class GoogleApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'GoogleApiError';
  }
}
export class ConflictError extends Error {
  constructor(message = 'This row was changed in the Sheet since you opened it.') {
    super(message);
    this.name = 'ConflictError';
  }
}
export class NetworkError extends Error {
  constructor(message = 'No connection to Google.') {
    super(message);
    this.name = 'NetworkError';
  }
}
export class AuthExpiredError extends Error {
  constructor() {
    super('Your Google session expired. Please sign in again.');
    this.name = 'AuthExpiredError';
  }
}
export class TableFullError extends Error {
  constructor(tab: string) {
    super(`No free rows left in ${tab}.`);
    this.name = 'TableFullError';
  }
}
export type Cell = string | number | boolean | null;
/** The subset of the Sheets API the repository needs (lets tests use an in-memory fake). */
export interface SheetsPort {
  batchGet(id: string, ranges: string[]): Promise<Cell[][][]>;
  batchUpdate(id: string, data: { range: string; values: Cell[][] }[]): Promise<void>;
  batchClear(id: string, ranges: string[]): Promise<void>;
}

export type ErrorAction = 'signin' | 'retry' | 'reconnect' | 'none';
export interface FriendlyError {
  title: string;
  message: string;
  action: ErrorAction;
}
/** Turns any thrown value into something a non-technical person can act on. Never exposes raw API payloads. */
export function friendlyError(e: unknown): FriendlyError {
  if (e instanceof AuthExpiredError)
    return {
      title: 'Please sign in again',
      message: 'Google asks you to sign in again from time to time. Your data is safe in your Sheet.',
      action: 'signin',
    };
  if (e instanceof NetworkError)
    return {
      title: 'You are offline',
      message:
        'We could not reach Google. Your changes are saved on this phone and will sync when you are back online.',
      action: 'retry',
    };
  if (e instanceof ConflictError) return { title: 'Changed elsewhere', message: e.message, action: 'none' };
  if (e instanceof TableFullError)
    return {
      title: 'This list is full',
      message: `${e.message} Remove an item you no longer need, or open Sheet Doctor for options.`,
      action: 'none',
    };
  if (e instanceof GoogleApiError) {
    const m = e.message.toLowerCase();
    if (e.status === 401)
      return {
        title: 'Please sign in again',
        message: 'Your Google session is no longer valid.',
        action: 'signin',
      };
    if (
      e.status === 403 &&
      (m.includes('has not been used') || m.includes('disabled') || m.includes('not enabled'))
    )
      return {
        title: 'Google API not enabled',
        message:
          'The Google Sheets or Drive API is not enabled for this app in Google Cloud. See the Setup guide.',
        action: 'none',
      };
    if (e.status === 403)
      return {
        title: 'No permission',
        message:
          'This Google account is not allowed to change that Sheet. Sign in with the account that owns it.',
        action: 'signin',
      };
    if (e.status === 404)
      return {
        title: 'Sheet not found',
        message:
          'The Sheet was deleted, moved to bin, or this account cannot open it. Reconnect to find or create it.',
        action: 'reconnect',
      };
    if (e.status === 429)
      return {
        title: 'Google is busy',
        message: 'Too many requests in a short time. Wait a minute and try again.',
        action: 'retry',
      };
    if (e.status >= 500)
      return {
        title: 'Google had a problem',
        message: 'Google is having trouble right now. Try again in a moment.',
        action: 'retry',
      };
    return { title: 'Request failed', message: e.message || 'Google rejected the request.', action: 'none' };
  }
  return {
    title: 'Something went wrong',
    message: e instanceof Error ? e.message : 'Unexpected error.',
    action: 'retry',
  };
}
