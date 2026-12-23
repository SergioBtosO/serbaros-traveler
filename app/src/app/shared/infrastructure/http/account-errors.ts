import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, type Result } from '@/shared/kernel/domain/result';
import type { ApiError } from './api-error';

/** Cómo llama cada contexto a los fallos comunes. */
export interface ErrorContext {
  /** Alguien lo cambió antes: mismo error que el de «otra pestaña» en el dispositivo. */
  readonly conflict: () => DomainError;
  /** El elemento ya no existe. */
  readonly missing: () => DomainError;
  /** Otros códigos de la API que el contexto ya tiene con otro nombre. */
  readonly codes?: Readonly<Record<string, () => DomainError>>;
}

const ACCOUNT_ERRORS: Readonly<Record<string, readonly [string, string]>> = {
  NETWORK_FAILED: [
    'ACCOUNT_OFFLINE',
    'Los viajes de tu cuenta necesitan conexión. Comprueba si el cambio aparece antes de repetirlo.',
  ],
  RESPONSE_INVALID: ['ACCOUNT_UNAVAILABLE', 'El servicio no responde. Inténtalo más tarde.'],
  SERVICE_UNAVAILABLE: ['ACCOUNT_UNAVAILABLE', 'El servicio no responde. Inténtalo más tarde.'],
  SESSION_EXPIRED: ['ACCOUNT_SESSION_ENDED', 'Tu sesión ha terminado. Vuelve a entrar.'],
  SESSION_REVOKED: ['ACCOUNT_SESSION_ENDED', 'Tu sesión ha terminado. Vuelve a entrar.'],
  PERMISSION_DENIED: ['ACCOUNT_PERMISSION_DENIED', 'No tienes permiso para hacer esto.'],
  RATE_LIMITED: ['ACCOUNT_RATE_LIMITED', 'Demasiadas peticiones. Espera un momento.'],
  REQUEST_INVALID: ['ACCOUNT_REQUEST_REJECTED', 'Algún dato no es válido o es demasiado largo.'],
};

const CONFLICTS = new Set(['VERSION_CONFLICT', 'ID_ALREADY_EXISTS', 'IDEMPOTENT_RESULT_GONE']);

/**
 * Traduce un error de la API. Los códigos de negocio son los mismos en la app y en la API, así que
 * pasan tal cual; un código desconocido se trata según su estado (09, §2).
 */
export function accountError(error: ApiError, context: ErrorContext): DomainError {
  const own = context.codes?.[error.code];
  if (own) return own();
  if (CONFLICTS.has(error.code)) return context.conflict();
  if (error.code === 'RESOURCE_NOT_FOUND') return context.missing();
  const known = ACCOUNT_ERRORS[error.code];
  if (known) return domainError(...known);
  if (error.status === 0 || error.status >= 500) {
    return domainError(...ACCOUNT_ERRORS['SERVICE_UNAVAILABLE']);
  }
  return domainError(error.code, error.details.title ?? 'No se pudo guardar el cambio.');
}

/** Lo que la API todavía no ofrece (archivos y duplicar) falla con un error propio, nunca en silencio. */
export const notInAccountYet = async <T>(): Promise<Result<T, DomainError>> =>
  err(
    domainError(
      'ACCOUNT_FEATURE_UNAVAILABLE',
      'Esto todavía no está disponible en los viajes de tu cuenta.',
    ),
  );
