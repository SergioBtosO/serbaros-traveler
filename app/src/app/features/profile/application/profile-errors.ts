import { domainError } from '@/shared/kernel/domain/domain-error';

/** Errores de aplicación de profile (códigos estables, hexagonal-architecture §11). */
export const PROFILE_ERRORS = {
  alreadyStarted: () =>
    domainError('TRAVELER_ALREADY_STARTED', 'Ya hay un Viajero en este dispositivo'),
  notStarted: () =>
    domainError('TRAVELER_NOT_STARTED', 'No hay ningún Viajero en este dispositivo'),
  /** No se pudo leer el almacenamiento (IndexedDB bloqueado, modo privado, versión de esquema más nueva). */
  unavailable: (cause: unknown) =>
    domainError(
      'PROFILE_UNAVAILABLE',
      `No se pudo leer el perfil: ${cause instanceof Error ? cause.name : 'error'}`,
    ),
  notPersisted: (cause: unknown) =>
    domainError(
      'PROFILE_NOT_PERSISTED',
      `No se pudo guardar el perfil: ${cause instanceof Error ? cause.name : 'error'}`,
    ),
  conflict: () =>
    domainError(
      'TRIP_CHANGED_ELSEWHERE',
      'Un viaje cambió en otra pestaña mientras se actualizaba tu nombre',
    ),
};
