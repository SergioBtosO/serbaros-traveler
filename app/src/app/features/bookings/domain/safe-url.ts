import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';

/**
 * Enlace de una reserva validado (ADR-016): solo `http:` y `https:` absolutos. Evita que un
 * `javascript:` o un `data:` llegue a un `href`.
 */
export type SafeUrl = string & { readonly __brand: 'SafeUrl' };

/** Vacío → `null` (sin enlace). Cualquier otro esquema o una URL relativa → `BOOKING_URL_UNSAFE`. */
export function parseSafeUrl(value: string): Result<SafeUrl | null, DomainError> {
  const trimmed = value.trim();
  if (!trimmed) return ok(null);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return ok(trimmed as SafeUrl);
    }
  } catch {
    // URL relativa o mal formada.
  }
  return err(domainError('BOOKING_URL_UNSAFE', 'El enlace debe empezar por http:// o https://'));
}
