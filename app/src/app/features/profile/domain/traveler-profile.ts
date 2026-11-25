import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { Id } from '@/shared/kernel/domain/id';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { Instant } from '@/shared/kernel/domain/time';

/** Identificador del Viajero (perfil local del dispositivo). */
export type TravelerId = Id<'Traveler'>;

/** Longitud máxima del nombre (RN-65, `maxlength` del legacy). */
export const TRAVELER_NAME_MAX = 60;

/**
 * Perfil local del Viajero (C1). Solo guarda identidad, nombre, fecha de alta y las claves de las
 * notificaciones vistas (RN-67). La PII de los integrantes vive en los viajes, no aquí.
 */
export interface TravelerProfile {
  readonly id: TravelerId;
  readonly name: string;
  readonly createdAt: Instant;
  readonly seenNotifications: readonly string[];
}

/** Valida el nombre: obligatorio y de 60 caracteres como máximo, sin espacios sobrantes (RN-65). */
export function parseTravelerName(raw: string): Result<string, DomainError> {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length === 0)
    return err(domainError('TRAVELER_NAME_REQUIRED', 'El nombre es obligatorio'));
  if (name.length > TRAVELER_NAME_MAX) {
    return err(
      domainError(
        'TRAVELER_NAME_TOO_LONG',
        `El nombre admite ${TRAVELER_NAME_MAX} caracteres como máximo`,
      ),
    );
  }
  return ok(name);
}

/** Crea el perfil al empezar (J01). */
export function createTravelerProfile(
  id: TravelerId,
  rawName: string,
  createdAt: Instant,
): Result<TravelerProfile, DomainError> {
  const name = parseTravelerName(rawName);
  if (!name.ok) return name;
  return ok({ id, name: name.value, createdAt, seenNotifications: [] });
}

/** Renombra el perfil (RN-65). La propagación a las fichas de integrante llega con trips (S03). */
export function renameTraveler(
  profile: TravelerProfile,
  rawName: string,
): Result<TravelerProfile, DomainError> {
  const name = parseTravelerName(rawName);
  if (!name.ok) return name;
  return ok({ ...profile, name: name.value });
}

/**
 * Registra como vistas las notificaciones pendientes actuales (RN-67). Igual que el legacy, la lista
 * se sustituye por las claves pendientes de ahora: las que ya no están pendientes se olvidan.
 */
export function markNotificationsSeen(
  profile: TravelerProfile,
  pendingKeys: readonly string[],
): TravelerProfile {
  return { ...profile, seenNotifications: [...new Set(pendingKeys)] };
}

/**
 * Iniciales para el avatar del Viajero (legacy `getInitials` / `viajeroInitials`, manual §10):
 * dos iniciales si hay al menos dos palabras, o los dos primeros caracteres; «V» si está vacío.
 */
export function getInitials(name: string | null | undefined): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return 'V';
  const parts = trimmed.split(/\s+/);
  return parts.length >= 2
    ? (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}
