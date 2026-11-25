import Dexie, { type DexieOptions, type Table } from 'dexie';

/**
 * Registro persistido del perfil del Viajero (C1: id, nombre, fecha de alta y notificaciones vistas).
 * Solo hay un perfil por dispositivo, guardado con la clave fija `current`.
 */
export interface ProfileRecord {
  readonly key: 'current';
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly seenNotifications: readonly string[];
}

/** Nombre de la base IndexedDB de Traveler V1 (ADR-009). */
export const TRAVELER_DB_NAME = 'serbaros-traveler';

/**
 * Esquema Dexie de Traveler V1 (ADR-009, DR-13). Es el único sitio donde se declaran tablas e
 * índices. Cada feature accede a sus tablas desde `features/<x>/infrastructure/dexie/`.
 * Versiones: v1 (S02) perfil. S03 añade viajes y la migración del legacy en una versión nueva.
 */
export class TravelerDb extends Dexie {
  // `declare`: Dexie crea las tablas en el constructor; un campo inicializado las pisaría.
  declare readonly profile: Table<ProfileRecord, 'current'>;

  /** `options` permite inyectar `fake-indexeddb` en los tests de contrato sin tocar el global. */
  constructor(name: string = TRAVELER_DB_NAME, options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({ profile: 'key' });
  }
}
