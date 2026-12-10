import { domainError } from '@/shared/kernel/domain/domain-error';

const causeName = (cause: unknown) => (cause instanceof Error ? cause.name : 'error');

/** Errores de aplicación de bookings (códigos estables, hexagonal-architecture §11). */
export const BOOKING_ERRORS = {
  tripNotFound: () => domainError('TRIP_NOT_FOUND', 'El viaje no existe o ya se eliminó'),
  itemNotFound: () => domainError('BOOKING_ITEM_NOT_FOUND', 'La reserva ya no existe'),
  payerInactive: () =>
    domainError('BOOKING_PAYER_INACTIVE', 'Un integrante de baja no puede ser el nuevo pagador'),
  participantInactive: () =>
    domainError(
      'BOOKING_PARTICIPANT_INACTIVE',
      'Un integrante de baja no puede entrar en un reparto nuevo',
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
