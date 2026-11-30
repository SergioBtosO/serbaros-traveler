import {
  FILE_STORAGE_ERROR_CODES,
  fileStorageErrorCode,
  type FileStorageErrorCode,
} from '@/shared/kernel/application/file-storage-errors';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';

/**
 * Códigos de los adaptadores de adjuntos (`FileStorageError.code`, ADR-017) que puede devolver
 * `SetExperiencePhoto`. Son los del kernel (`file-storage-errors.ts`), que comparten la portada de
 * trips y los recibos de finance; el texto que ve el usuario sale de allí (`agenda-labels.ts`).
 */
export const PHOTO_FILE_ERROR_CODES = FILE_STORAGE_ERROR_CODES;
export type PhotoFileErrorCode = FileStorageErrorCode;

/** El error de adjuntos que corresponde al fallo, o `null` si no es uno de ellos. */
export function photoFileError(cause: unknown): DomainError | null {
  const code = fileStorageErrorCode(cause);
  return code ? domainError(code, code) : null;
}
