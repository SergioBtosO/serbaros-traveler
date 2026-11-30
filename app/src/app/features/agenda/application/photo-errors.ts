import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';

/**
 * Códigos de los adaptadores de adjuntos (`FileStorageError.code`, ADR-017) que puede devolver
 * `SetExperiencePhoto`. Se leen por código para no importar infrastructure (DR-04), como hace
 * `SetTripCover` en trips. El texto que ve el usuario está en `agenda-labels.ts`.
 */
export const PHOTO_FILE_ERROR_CODES = [
  'FILE_MIME_NOT_ALLOWED',
  'FILE_MIME_MISMATCH',
  'FILE_TOO_LARGE',
  'FILE_QUOTA_EXCEEDED',
  'FILE_STORAGE_UNAVAILABLE',
  'IMAGE_DECODE_FAILED',
  'IMAGE_TOO_MANY_PIXELS',
] as const;
export type PhotoFileErrorCode = (typeof PHOTO_FILE_ERROR_CODES)[number];

const field = (value: unknown, key: string): unknown =>
  value && typeof value === 'object' && key in value
    ? (value as Record<string, unknown>)[key]
    : null;

/**
 * El navegador suele dar la falta de cuota al confirmar la transacción, no en `put`: llega como
 * `QuotaExceededError`, directo o dentro de `inner` (Dexie), sin pasar por el adaptador de adjuntos.
 */
const isQuota = (cause: unknown): boolean =>
  field(cause, 'name') === 'QuotaExceededError' ||
  field(field(cause, 'inner'), 'name') === 'QuotaExceededError';

/** El error de adjuntos que corresponde al fallo, o `null` si no es uno de ellos. */
export function photoFileError(cause: unknown): DomainError | null {
  const code = field(cause, 'code');
  if (typeof code === 'string' && (PHOTO_FILE_ERROR_CODES as readonly string[]).includes(code)) {
    return domainError(code, code);
  }
  return isQuota(cause) ? domainError('FILE_QUOTA_EXCEEDED', 'FILE_QUOTA_EXCEEDED') : null;
}
