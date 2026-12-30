import { File as ExpoFile, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import {
  type A2PdfDocumentSpec,
  type PdfOrientation,
  type PdfPageSize,
  buildA2PdfBytes,
} from './a2PdfGenerator';

const A2_PRINT_DIMENSIONS = {
  portrait: { width: 1191, height: 1684 },
  landscape: { width: 1684, height: 1191 },
} as const;

const A5_PRINT_DIMENSIONS = {
  portrait: { width: 420, height: 595 },
  landscape: { width: 595, height: 420 },
} as const;

export function sanitizePdfFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9._-]/g, '');
  const base = cleaned.length > 0 ? cleaned : 'Akhata-Document';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

export interface SharePdfOptions {
  html: string;
  filename: string;
  orientation?: PdfOrientation;
  /** Defaults to 'a2' so ESTIMATE & Balances remain unchanged; Account Statement passes 'a5'. */
  pageSize?: PdfPageSize;
  pdfSpec: A2PdfDocumentSpec;
}

/**
 * Generates an A2 PDF (420 × 594 mm portrait, 594 × 420 mm landscape)
 * and opens the native Sharesheet on Android/iOS or file-share / PDF download on Web.
 * Cancelling share resolves cleanly without mutating any app state.
 */
export async function sharePdfDocument(options: SharePdfOptions): Promise<void> {
  const safeFilename = sanitizePdfFilename(options.filename);
  const orientation: PdfOrientation = options.orientation ?? 'portrait';

  if (Platform.OS === 'web') {
    const pdfBytes = buildA2PdfBytes({
      ...options.pdfSpec,
      orientation,
    });
    const pdfBuffer = pdfBytes.buffer.slice(
      pdfBytes.byteOffset,
      pdfBytes.byteOffset + pdfBytes.byteLength,
    ) as ArrayBuffer;
    const blob = new Blob([pdfBuffer], { type: 'application/pdf' });

    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav && typeof nav.share === 'function' && typeof File !== 'undefined') {
      const shareFile = new File([blob], safeFilename, {
        type: 'application/pdf',
      });
      const canShareFiles =
        typeof nav.canShare === 'function' &&
        nav.canShare({ files: [shareFile] });
      if (canShareFiles) {
        try {
          await nav.share({
            files: [shareFile],
            title: safeFilename,
          });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return;
          }
        }
      }
    }

    if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = safeFilename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      return;
    }

    throw new Error('PDF download is not supported in this environment.');
  }

  const dims =
    options.pageSize === 'a5'
      ? A5_PRINT_DIMENSIONS[orientation]
      : A2_PRINT_DIMENSIONS[orientation];
  const { uri } = await Print.printToFileAsync({
    html: options.html,
    width: dims.width,
    height: dims.height,
  });

  const targetFile = new ExpoFile(Paths.cache, safeFilename);
  if (targetFile.exists) {
    targetFile.delete();
  }
  const sourceFile = new ExpoFile(uri);
  sourceFile.copy(targetFile);

  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('Sharing is not available on this device.');
  }

  await Sharing.shareAsync(targetFile.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: `Share ${safeFilename}`,
  });
}
