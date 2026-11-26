import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { LegacyId, RouteId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import type { Instant } from '@/shared/kernel/domain/time';
import type { Stop } from './stop';

/** Máximo de rutas alternativas por viaje (RN-22, `MAX_TRIP_ROUTES`). */
export const MAX_ROUTES = 3;
/** Longitud máxima del nombre de ruta (RN-23, `maxlength=40`). */
export const ROUTE_NAME_MAX = 40;

/** Ruta alternativa: secuencia de paradas. Una ciudad puede repetirse (RN-26). */
export interface Route {
  readonly id: RouteId;
  readonly legacyId?: LegacyId;
  readonly name: string;
  readonly createdAt: Instant;
  readonly stops: readonly Stop[];
}

/**
 * Nombre de ruta (RN-23): se limpia y se recorta a 40 caracteres, como el legacy. Si queda vacío,
 * error `ROUTE_NAME_REQUIRED`: la UI revierte al nombre anterior.
 */
export function parseRouteName(raw: string): Result<string, DomainError> {
  const name = cleanText(raw).slice(0, ROUTE_NAME_MAX).trim();
  return name ? ok(name) : err(domainError('ROUTE_NAME_REQUIRED', 'La ruta necesita un nombre'));
}

/** Primer «Ruta N» libre (legacy `nextRouteName`, l. 13400). */
export function nextRouteName(routes: readonly Route[]): string {
  const used = new Set(routes.map((r) => r.name));
  for (let i = 1; i <= MAX_ROUTES + 1; i += 1) {
    if (!used.has(`Ruta ${i}`)) return `Ruta ${i}`;
  }
  return `Ruta ${routes.length + 1}`;
}

/** Nombre de la copia (legacy: `«nombre» (copia)` recortado a 40). */
export const copyRouteName = (name: string): string =>
  `${name} (copia)`.slice(0, ROUTE_NAME_MAX).trim();
