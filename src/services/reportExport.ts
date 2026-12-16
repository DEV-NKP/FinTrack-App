import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/** Turns the report page into a PDF file and opens the share sheet (save to Files, WhatsApp, email...). */
export async function sharePdf(html: string, fileName: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  // Give the PDF a readable name instead of the random one made by the print library.
  const named = new File(Paths.cache, `${fileName.replace(/[^\w-]+/g, '_')}.pdf`);
  try {
    if (named.exists) named.delete();
    new File(uri).copy(named);
  } catch {
    /* keep the original file if copying fails */
  }
  const target = named.exists ? named.uri : uri;
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(target, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share report',
      UTI: 'com.adobe.pdf',
    });
}

/** Opens the system print dialog for the report. */
export const printReport = (html: string): Promise<void> => Print.printAsync({ html });

/** Share any ready-made HTML page as a PDF (tax report, Zakat report...). */
export { sharePdf as shareHtmlPdf };
