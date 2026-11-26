import type { PortableProfile } from '../domain/portable-trip';

/**
 * Puerto de lectura del perfil del Viajero (ACL sobre `profile`). Las escrituras van en
 * `TripChanges.profile`, dentro de la misma transacción que los viajes (m9). Migrar el perfil legacy
 * solo lo crea si no existe ninguno: un perfil V1 existente **nunca** se sobrescribe (D-24).
 *
 * `legacyId` del perfil (m9): `ProfileRecord` no tiene campo para él y no se añade (C1: el perfil solo
 * guarda id, nombre, alta y notificaciones vistas). La traza `UUID → vjr_…` queda en `MigrationRecord.idMap`.
 */
export abstract class ProfileGateway {
  abstract current(): Promise<PortableProfile | null>;
}
