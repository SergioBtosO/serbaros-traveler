import { domainError } from '@/shared/kernel/domain/domain-error';

const causeName = (cause: unknown) => (cause instanceof Error ? cause.name : 'error');

/** Errores de aplicación de planning (códigos estables, hexagonal-architecture §11). */
export const PLAN_ERRORS = {
  tripNotFound: () => domainError('TRIP_NOT_FOUND', 'El viaje no existe o ya se eliminó'),
  /** No se pudo leer el almacenamiento (IndexedDB bloqueado, modo privado, esquema más nuevo). */
  unavailable: (cause: unknown) =>
    domainError('PLAN_UNAVAILABLE', `No se pudo leer el plan del viaje: ${causeName(cause)}`),
  notPersisted: (cause: unknown) =>
    domainError('PLAN_NOT_PERSISTED', `No se pudo guardar el plan del viaje: ${causeName(cause)}`),
  /** Otra pestaña guardó antes una versión más nueva (O2). No se pisa. */
  conflict: () =>
    domainError('PLAN_CHANGED_ELSEWHERE', 'El plan cambió en otra pestaña mientras lo editabas'),
};
