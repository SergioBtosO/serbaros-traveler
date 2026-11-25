import Dexie, { type DexieOptions, type Table } from 'dexie';
import { ProfileDbTables, type ProfileRecord } from './profile-tables';

export type { ProfileRecord };

/** Nombre de la base IndexedDB de Traveler V1 (ADR-009). */
export const TRAVELER_DB_NAME = 'serbaros-traveler';

/**
 * Esquema Dexie de Traveler V1 (ADR-009, DR-13). Es el único sitio donde se declaran tablas e
 * índices. Cada feature accede solo a sus tablas mediante su interfaz `*DbTables` (m11).
 * Versiones: v1 (S02) perfil. S03 añade viajes y la migración del legacy en una versión nueva.
 */
export class TravelerDb extends Dexie implements ProfileDbTables {
  // `declare`: Dexie crea las tablas en el constructor; un campo inicializado las pisaría.
  declare readonly profile: Table<ProfileRecord, 'current'>;

  /** `options` permite inyectar `fake-indexeddb` en los tests de contrato sin tocar el global. */
  constructor(name: string = TRAVELER_DB_NAME, options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({ profile: 'key' });
  }
}
