import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';

export const AGENDA_ENTRY_NOT_FOUND = domainError(
  'AGENDA_ENTRY_NOT_FOUND',
  'La entrada ya no existe',
);
export const AGENDA_CHANGED_ELSEWHERE = domainError(
  'AGENDA_CHANGED_ELSEWHERE',
  'La agenda cambió en otra pestaña',
);
export const AGENDA_NOT_PERSISTED = domainError(
  'AGENDA_NOT_PERSISTED',
  'No se pudo guardar en el dispositivo',
);

/** Traduce un fallo de escritura a un error estable (nunca last-write-wins, O2). */
export function persistenceError(error: unknown): DomainError {
  return error instanceof ConcurrencyConflictError
    ? AGENDA_CHANGED_ELSEWHERE
    : AGENDA_NOT_PERSISTED;
}
