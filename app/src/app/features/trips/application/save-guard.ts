import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { TRIP_ERRORS } from './trip-errors';

/** Traduce un fallo al escribir en el error de aplicación que corresponde. */
export const writeError = (cause: unknown): DomainError =>
  cause instanceof ConcurrencyConflictError
    ? TRIP_ERRORS.conflict()
    : TRIP_ERRORS.notPersisted(cause);
