import { Asset } from 'expo-asset';
import { CONFIG } from '@/config';
import { gfetch } from './sheetsApi';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SHEETS_MIME = 'application/vnd.google-apps.spreadsheet';

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(fr.error);
    fr.onload = () => resolve(String(fr.result).split(',')[1] ?? '');
    fr.readAsDataURL(blob);
  });

async function templateBase64(): Promise<string> {
  const asset = Asset.fromModule(require('../../../assets/template/Finance_Tracker_Template.xlsx'));
  await asset.downloadAsync();
  const res = await fetch(asset.localUri ?? asset.uri);
  return blobToBase64(await res.blob());
}

/**
 * Creates a NEW Google Sheet in the user's Drive from the bundled template.
 * Drive converts the .xlsx to a native Google Sheet, so formulas, dropdowns, conditional
 * formats and charts are identical to the template the app expects.
 * NOTE: verify conversion on a real device (docs/QA_CHECKLIST.md, "Connect & Sheet").
 */
export async function createSheetFromTemplate(
  title = 'Finance Tracker Pro',
  profileName?: string,
): Promise<{ id: string; url: string }> {
  const boundary = 'fintrack_' + Math.random().toString(36).slice(2);
  const b64 = await templateBase64();
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({
      name: title,
      mimeType: SHEETS_MIME,
      appProperties: {
        fintrack: '1',
        templateVersion: CONFIG.template.version,
        ...(profileName ? { profile: profileName.slice(0, 60) } : null),
      },
    }) +
    `\r\n--${boundary}\r\nContent-Type: ${XLSX_MIME}\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64}\r\n--${boundary}--`;

  const file = await gfetch<{ id: string; webViewLink?: string }>(
    `${CONFIG.api.upload}?uploadType=multipart&fields=id,webViewLink`,
    { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body },
  );
  return { id: file.id, url: file.webViewLink ?? `https://docs.google.com/spreadsheets/d/${file.id}/edit` };
}
