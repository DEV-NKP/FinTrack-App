import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { docToBase64 } from '@/domain/xlsxBook';
import { Doc } from '@/domain/statements';

/** Saves the workbook in the cache folder and opens the share sheet. */
export async function shareXlsx(doc: Doc, fileName: string): Promise<void> {
  const file = new File(Paths.cache, `${fileName.replace(/[^\w-]+/g, '_')}.xlsx`);
  file.create({ overwrite: true });
  file.write(docToBase64(doc), { encoding: 'base64' });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      dialogTitle: 'Share Excel file',
      UTI: 'org.openxmlformats.spreadsheetml.sheet',
    });
  }
}
