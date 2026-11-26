import { domainError, type DomainError } from './domain-error';
import type { FileId } from './ids';
import { err, ok, type Result } from './result';

/** Tipos de archivo admitidos en los adjuntos (ADR-017, D-27). */
export const FILE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
export type FileMimeType = (typeof FILE_MIME_TYPES)[number];

/**
 * Referencia a un binario del almacén de adjuntos (ADR-017). El dominio no guarda data URLs: guarda el
 * id, el MIME y el tamaño. Los topes por uso (portada 15 MB, recibo 5 MB; D-27) los aplica quien sube.
 */
export interface FileRef {
  readonly fileId: FileId;
  readonly mimeType: FileMimeType;
  readonly sizeBytes: number;
}

export function fileRef(
  fileId: FileId,
  mimeType: string,
  sizeBytes: number,
): Result<FileRef, DomainError> {
  if (!(FILE_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return err(domainError('FILE_MIME_NOT_ALLOWED', `Tipo de archivo no admitido: ${mimeType}`));
  }
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 0) {
    return err(
      domainError('FILE_SIZE_INVALID', 'El tamaño debe ser un número entero de bytes ≥ 0'),
    );
  }
  return ok({ fileId, mimeType: mimeType as FileMimeType, sizeBytes });
}
