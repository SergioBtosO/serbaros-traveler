import {
  fileStorageError,
  fileStorageErrorMessage,
} from '@/shared/kernel/application/file-storage-errors';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';

const causeName = (cause: unknown) => (cause instanceof Error ? cause.name : 'error');

/** Errores de aplicación de bookings (códigos estables, hexagonal-architecture §11). */
export const BOOKING_ERRORS = {
  tripNotFound: () => domainError('TRIP_NOT_FOUND', 'El viaje no existe o ya se eliminó'),
  itemNotFound: () => domainError('BOOKING_ITEM_NOT_FOUND', 'La reserva ya no existe'),
  amountNotPositive: () =>
    domainError('BOOKING_AMOUNT_NOT_POSITIVE', 'El importe del gasto debe ser mayor que 0'),
  payerRequired: () =>
    domainError('BOOKING_PAYER_REQUIRED', 'Indica quién pagó este gasto o elige Fondo común'),
  participantsRequired: () =>
    domainError(
      'BOOKING_PARTICIPANTS_REQUIRED',
      'Selecciona al menos un integrante para repartir el gasto',
    ),
  payerInactive: () =>
    domainError('BOOKING_PAYER_INACTIVE', 'Un integrante de baja no puede ser el nuevo pagador'),
  participantInactive: () =>
    domainError(
      'BOOKING_PARTICIPANT_INACTIVE',
      'Un integrante de baja no puede entrar en un reparto nuevo',
    ),
  receiptTooLarge: () =>
    domainError('FILE_TOO_LARGE', fileStorageErrorMessage('FILE_TOO_LARGE', 'receipt')),
  receiptType: () =>
    domainError(
      'FILE_MIME_NOT_ALLOWED',
      fileStorageErrorMessage('FILE_MIME_NOT_ALLOWED', 'receipt'),
    ),
  receiptNotStored: () =>
    domainError(
      'BOOKING_RECEIPT_NOT_STORED',
      fileStorageErrorMessage('FILE_STORAGE_UNAVAILABLE', 'receipt'),
    ),
  noRoute: () =>
    domainError('BOOKING_NO_ROUTE', 'El viaje no tiene ruta de agenda: añade paradas primero'),
  datesRequired: () =>
    domainError(
      'BOOKING_DATES_REQUIRED',
      'Indica las fechas del viaje antes de aprobar para reservas',
    ),
  notPersisted: (cause: unknown) =>
    domainError(
      'BOOKINGS_NOT_PERSISTED',
      `No se pudieron guardar las reservas: ${causeName(cause)}`,
    ),
  conflict: () =>
    domainError(
      'BOOKINGS_CHANGED_ELSEWHERE',
      'Las reservas cambiaron en otra pestaña mientras las editabas',
    ),
};

/** Traduce errores del almacén de archivos para comprobantes de gasto/reserva (ADR-017). */
export const bookingReceiptFileError = (cause: unknown): DomainError | null =>
  fileStorageError(cause, 'receipt');
