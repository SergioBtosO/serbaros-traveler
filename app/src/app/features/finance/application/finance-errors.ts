import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import {
  fileStorageError,
  fileStorageErrorMessage,
} from '@/shared/kernel/application/file-storage-errors';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';

/** Errores de aplicación de finance. `code` es estable: lo leen la UI y los tests. */
export const FINANCE_ERRORS = {
  tripNotFound: () => domainError('FINANCE_TRIP_NOT_FOUND', 'El viaje no existe'),
  notEnoughMembers: () =>
    domainError(
      'PAYMENT_NEEDS_TWO_MEMBERS',
      'Necesitas al menos 2 integrantes para registrar pagos',
    ),
  unknownMember: () =>
    domainError('PAYMENT_UNKNOWN_MEMBER', 'Quien paga o quien recibe no es del viaje'),
  paymentNotFound: () => domainError('PAYMENT_NOT_FOUND', 'El pago ya no existe'),
  receiptTooLarge: () =>
    domainError('FILE_TOO_LARGE', fileStorageErrorMessage('FILE_TOO_LARGE', 'receipt')),
  receiptType: () =>
    domainError(
      'FILE_MIME_NOT_ALLOWED',
      fileStorageErrorMessage('FILE_MIME_NOT_ALLOWED', 'receipt'),
    ),
  receiptNotStored: () =>
    domainError(
      'RECEIPT_NOT_STORED',
      fileStorageErrorMessage('FILE_STORAGE_UNAVAILABLE', 'receipt'),
    ),
  ratesInvalid: () =>
    domainError('RATES_INVALID', 'Cada tasa debe ser un número mayor que 0 con hasta 6 decimales'),
  conflict: () =>
    domainError('FINANCE_CONFLICT', 'Otra pestaña cambió estos datos. Vuelve a cargar.'),
  persistence: () => domainError('FINANCE_NOT_SAVED', 'No se pudo guardar en el dispositivo'),
} as const;

/** Traduce un fallo al guardar: conflicto de versión (O2) o error genérico de persistencia. */
export const persistenceError = (cause: unknown): DomainError =>
  cause instanceof ConcurrencyConflictError
    ? FINANCE_ERRORS.conflict()
    : FINANCE_ERRORS.persistence();

/** El error de adjuntos de un recibo (módulo común del kernel, ADR-017), o `null` si no lo es. */
export const receiptFileError = (cause: unknown): DomainError | null =>
  fileStorageError(cause, 'receipt');
