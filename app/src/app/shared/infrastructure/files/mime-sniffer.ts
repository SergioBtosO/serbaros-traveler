import type { FileMimeType } from '../../kernel/domain/file-ref';

/** Bytes de cabecera que hacen falta para reconocer cualquiera de los tipos admitidos. */
export const SNIFF_BYTES = 12;

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + signature.length &&
  signature.every((byte, index) => bytes[offset + index] === byte);

const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0));

/**
 * Tipo real de un archivo por sus *magic bytes* (ADR-017, D-27). No se fía del `type` del `Blob` ni de
 * la extensión, que los pone quien sube el archivo. Devuelve `null` si no es uno de los admitidos.
 */
export function sniffMimeType(bytes: Uint8Array): FileMimeType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(bytes, ascii('%PDF-'))) return 'application/pdf';
  return null;
}

/** Lee la cabecera de un `Blob` y devuelve su tipo real. */
export async function sniffBlob(blob: Blob): Promise<FileMimeType | null> {
  return sniffMimeType(await readBytes(blob, SNIFF_BYTES));
}

/**
 * Lee los primeros `count` bytes. `Blob.slice().arrayBuffer()` es lo normal; `FileReader` cubre los entornos
 * (WebView antiguos, jsdom) que no tienen `Blob.arrayBuffer`.
 */
export async function readBytes(blob: Blob, count: number): Promise<Uint8Array> {
  const head = blob.slice(0, count);
  if (typeof head.arrayBuffer === 'function') return new Uint8Array(await head.arrayBuffer());
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('FILE_READ_FAILED'));
    reader.readAsArrayBuffer(head);
  });
}
