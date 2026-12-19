import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const safeName = (n: string): string => n.replace(/[^\w-]+/g, '_');

/** Turns the report page into a PDF file in the cache folder (readable name instead of the random one). */
export async function makePdf(html: string, fileName: string): Promise<File> {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  const named = new File(Paths.cache, `${safeName(fileName)}.pdf`);
  try {
    if (named.exists) named.delete();
    new File(uri).copy(named);
  } catch {
    /* keep the original file if copying fails */
  }
  return named.exists ? named : new File(uri);
}

/** Turns the report page into a PDF file and opens the share sheet (WhatsApp, email, Drive...). */
export async function sharePdf(html: string, fileName: string): Promise<void> {
  const file = await makePdf(html, fileName);
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share report',
      UTI: 'com.adobe.pdf',
    });
}

/**
 * Saves a file where the person chooses (Downloads, Documents, a memory card...). The phone shows its own folder picker; the
 * file is written there as a normal file. Returns false when the picker was closed without choosing.
 */
export async function saveToDevice(source: File, fileName: string, mimeType: string): Promise<boolean> {
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync();
  } catch {
    return false; // cancelled
  }
  const out = dir.createFile(fileName, mimeType);
  out.write(new Uint8Array(await source.arrayBuffer()));
  return true;
}

/** Makes the PDF and saves it into a folder of the person's choice. */
export async function downloadPdf(html: string, fileName: string): Promise<boolean> {
  const file = await makePdf(html, fileName);
  return saveToDevice(file, `${safeName(fileName)}.pdf`, 'application/pdf');
}

/** Opens the system print dialog for the report. */
export const printReport = (html: string): Promise<void> => Print.printAsync({ html });

/** Share any ready-made HTML page as a PDF (tax report, Zakat report...). */
export { sharePdf as shareHtmlPdf };
