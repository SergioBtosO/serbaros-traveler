import type { Table } from 'dexie';
import type { RootRecordMeta } from './record-meta';

export type { RootRecordMeta };

/**
 * Registro persistido de la raíz Trip (TV1-021). Los campos de índice van arriba: `id` (clave),
 * `updatedAt` (orden de Mis viajes) y `legacyId` (detección de conflictos al importar, ADR-014).
 * `data` es la definición y el contenido del agregado en forma JSON; su forma la fija el mapper de
 * `features/trips/infrastructure/dexie` con `schemaVersion`.
 */
export interface TripRecord extends RootRecordMeta {
  readonly id: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Tablas de Dexie accesibles desde `trips` (DR-13c, m11). */
export abstract class TripsDbTables {
  abstract readonly trips: Table<TripRecord, string>;
}
