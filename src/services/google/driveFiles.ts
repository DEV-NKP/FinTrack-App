import { CONFIG } from '@/config';
import { gfetch } from './sheetsApi';

export interface DriveSheet {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
  appProperties?: Record<string, string>;
}

/**
 * Spreadsheets this app can see in the user's Drive. With the drive.file scope that is exactly the Sheets the app
 * created (or the user opened with it), so a returning user finds their existing FinTrack Sheet instead of making a new one.
 */
export async function listVisibleSheets(): Promise<DriveSheet[]> {
  const q = encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
  const url = `${CONFIG.api.drive}/files?q=${q}&fields=${encodeURIComponent('files(id,name,modifiedTime,webViewLink,appProperties)')}&orderBy=modifiedTime%20desc&pageSize=25&spaces=drive`;
  const r = await gfetch<{ files?: (DriveSheet & { appProperties?: Record<string, string> })[] }>(url);
  const files = r.files ?? [];
  // Prefer files we tagged; keep untagged ones as candidates (older sheets) - they are validated before use.
  return files.sort(
    (a, b) => Number(b.appProperties?.fintrack === '1') - Number(a.appProperties?.fintrack === '1'),
  );
}

/**
 * Google's change counter for a file. It goes up every time anything in the Sheet changes, so comparing it with the number saved
 * on the phone tells us - with one tiny request - whether the big download is needed at all.
 */
export async function getFileVersion(fileId: string): Promise<string> {
  const r = await gfetch<{ version?: string; modifiedTime?: string }>(
    `${CONFIG.api.drive}/files/${fileId}?fields=${encodeURIComponent('version,modifiedTime')}`,
  );
  return r.version ?? r.modifiedTime ?? '';
}
