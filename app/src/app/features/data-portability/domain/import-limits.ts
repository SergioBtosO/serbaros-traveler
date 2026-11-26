import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';

/**
 * Límites de importación y adjuntos aprobados por el PO (D-27, ADR-014 y ADR-017).
 * Los tamaños se miden en bytes **decodificados** (no en caracteres base64).
 */
const MB = 1024 * 1024;
export const MAX_IMPORT_BYTES = 50 * MB;
export const MAX_IMAGE_BYTES = 15 * MB;
export const MAX_RECEIPT_BYTES = 5 * MB;

export const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const RECEIPT_MIME = [...IMAGE_MIME, 'application/pdf'] as const;

export type AttachmentKind = 'image' | 'receipt';
export type AttachmentMime = (typeof RECEIPT_MIME)[number];

export type AttachmentProblem =
  | 'ATTACHMENT_NOT_DATA_URL'
  | 'ATTACHMENT_MIME_NOT_ALLOWED'
  | 'ATTACHMENT_MIME_MISMATCH'
  | 'ATTACHMENT_TOO_LARGE';

export interface AttachmentInfo {
  readonly mime: AttachmentMime;
  readonly bytes: number;
}

/** Comprueba el tamaño del archivo a importar antes de leerlo entero (50 MB, D-27). */
export function checkImportSize(bytes: number): Result<number, DomainError> {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return err(domainError('IMPORT_FILE_INVALID', 'Tamaño de archivo no válido'));
  }
  if (bytes > MAX_IMPORT_BYTES) {
    return err(
      domainError('IMPORT_FILE_TOO_LARGE', `El archivo supera ${MAX_IMPORT_BYTES / MB} MB`),
    );
  }
  return ok(bytes);
}

const DATA_URL = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(;[a-z0-9=.+-]+)*;base64,([a-z0-9+/]*={0,2})$/i;

/**
 * Valida un adjunto en data URL: MIME permitido, **MIME real por magic bytes** y tamaño
 * (D-27). Puro: decodifica solo la cabecera base64 necesaria.
 */
export function inspectDataUrl(
  dataUrl: string,
  kind: AttachmentKind,
): Result<AttachmentInfo, AttachmentProblem> {
  const match = DATA_URL.exec(dataUrl);
  if (!match) return err('ATTACHMENT_NOT_DATA_URL');
  const declared = match[1]!.toLowerCase();
  const payload = match[3]!;
  const allowed: readonly string[] = kind === 'image' ? IMAGE_MIME : RECEIPT_MIME;
  if (!allowed.includes(declared)) return err('ATTACHMENT_MIME_NOT_ALLOWED');
  const sniffed = sniffMime(decodeBase64Prefix(payload, 16));
  if (sniffed !== declared) return err('ATTACHMENT_MIME_MISMATCH');
  const bytes = base64DecodedLength(payload);
  const max = kind === 'image' ? MAX_IMAGE_BYTES : MAX_RECEIPT_BYTES;
  if (bytes > max) return err('ATTACHMENT_TOO_LARGE');
  return ok({ mime: sniffed as AttachmentMime, bytes });
}

/** MIME real según los primeros bytes (JPEG, PNG, WebP o PDF), o `null`. */
export function sniffMime(head: Uint8Array): AttachmentMime | null {
  const at = (i: number) => head[i] ?? -1;
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'image/jpeg';
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((b, i) => at(i) === b)) return 'image/png';
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...Array.from(head.subarray(from, to)));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

/** Bytes que ocupa un payload base64 una vez decodificado. */
export function base64DecodedLength(payload: string): number {
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return Math.floor((payload.length * 3) / 4) - padding;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Decodifica los primeros `bytes` de un payload base64 (sin `atob`: el dominio no usa globales). */
export function decodeBase64Prefix(payload: string, bytes: number): Uint8Array {
  const chars = payload.slice(0, Math.ceil(bytes / 3) * 4).replace(/=+$/, '');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of chars) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) break;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out.slice(0, bytes));
}
