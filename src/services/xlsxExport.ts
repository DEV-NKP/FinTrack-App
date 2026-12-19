import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { docToBase64 } from '@/domain/xlsxBook';
import { saveToDevice } from './reportExport';
import { Doc } from '@/domain/statements';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function makeXlsx(doc: Doc, fileName: string): File {
  const file = new File(Paths.cache, `${fileName.replace(/[^\w-]+/g, '_')}.xlsx`);
  file.create({ overwrite: true });
  file.write(docToBase64(doc), { encoding: 'base64' });
  return file;
}

/** Saves the workbook into a folder the person chooses. Returns false if the picker was closed. */
export async function downloadXlsx(doc: Doc, fileName: string): Promise<boolean> {
  return saveToDevice(makeXlsx(doc, fileName), `${fileName.replace(/[^\w-]+/g, '_')}.xlsx`, XLSX_MIME);
}

/** Saves the workbook in the cache folder and opens the share sheet. */
export async function shareXlsx(doc: Doc, fileName: string): Promise<void> {
  const file = makeXlsx(doc, fileName);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      dialogTitle: 'Share Excel file',
      UTI: 'org.openxmlformats.spreadsheetml.sheet',
    });
  }
}
