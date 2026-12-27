import { domainError } from '@/shared/kernel/domain/domain-error';

const causeName = (cause: unknown) => (cause instanceof Error ? cause.name : 'error');

/** Errores de aplicación de trips (códigos estables, hexagonal-architecture §11). */
export const TRIP_ERRORS = {
  notFound: () => domainError('TRIP_NOT_FOUND', 'El viaje no existe o ya se eliminó'),
  /** No se pudo leer el almacenamiento (IndexedDB bloqueado, modo privado, esquema más nuevo). */
  unavailable: (cause: unknown) =>
    domainError('TRIPS_UNAVAILABLE', `No se pudieron leer los viajes: ${causeName(cause)}`),
  notPersisted: (cause: unknown) =>
    domainError('TRIP_NOT_PERSISTED', `No se pudo guardar el viaje: ${causeName(cause)}`),
  /** Otra pestaña guardó antes una versión más nueva (O2). No se pisa. */
  noAccount: () =>
    domainError('ACCOUNT_SIGN_IN_TO_SAVE', 'Entra en tu cuenta para guardar el viaje en ella.'),
  conflict: () =>
    domainError('TRIP_CHANGED_ELSEWHERE', 'El viaje cambió en otra pestaña mientras lo editabas'),
};
