import * as Print from 'expo-print';

/**
 * Opens the native print / Save-as-PDF sheet (Android/iOS) or browser print dialog (Web).
 */
export async function printHtmlDocument(html: string): Promise<void> {
  await Print.printAsync({ html });
}
