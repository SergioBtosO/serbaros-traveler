import { FILE_MIME_TYPES, type FileMimeType } from '../domain/file-ref';

/** Tope de un comprobante/recibo (D-27, ADR-017): 5 MB, imagen o PDF, sin recomprimir. */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
export const RECEIPT_NAME_MAX = 200;

/** Lo que acepta el selector del comprobante (atributo `accept`). Decide `FileStorage` por *magic bytes*. */
export const RECEIPT_ACCEPT = FILE_MIME_TYPES.join(',');

export interface ReceiptAttachment {
  readonly file: Blob;
  readonly name: string;
}

const SNIFF_BYTES = 12;

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + signature.length &&
  signature.every((byte, index) => bytes[offset + index] === byte);

/**
 * Detecta el tipo real del comprobante por *magic bytes* (ADR-017) sin fiarse de `file.type`, que
 * puede llegar vacío o manipulado.
 */
export async function sniffReceiptMime(blob: Blob): Promise<FileMimeType | null> {
  const head = blob.slice(0, SNIFF_BYTES);
  const bytes = new Uint8Array(await head.arrayBuffer());
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // 'RIFF'....'WEBP'
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return 'image/webp';
  }
  // '%PDF'
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return 'application/pdf';
  return null;
}

export function cleanReceiptName(name: string): string {
  return name.trim().slice(0, RECEIPT_NAME_MAX);
}
