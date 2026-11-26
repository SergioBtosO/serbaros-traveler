import type { Table } from 'dexie';

/** Motivo de un respaldo local (ADR-005, ADR-014). */
export type BackupReason = 'pre-migration' | 'pre-import' | 'pre-restore' | 'manual';

/**
 * Snapshot local previo a migrar, importar o restaurar (`BackupStore`, hexagonal §4). `payload` es el
 * respaldo serializado en `format`; `checksum` es su SHA-256.
 */
export interface BackupRecord {
  readonly id: string;
  readonly createdAt: string;
  readonly reason: BackupReason;
  readonly format: string;
  readonly checksum: string;
  readonly sizeBytes: number;
  readonly payload: string;
  readonly label: string;
}

/** Migración aplicada (`MigrationRecord`, hexagonal §8.1): la clave `[sourceKey+checksum]` la hace idempotente. */
export interface MigrationRecord {
  readonly id: string;
  readonly sourceKey: string;
  readonly checksum: string;
  readonly appliedAt: string;
  readonly backupId: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly idMap: Readonly<Record<string, string>>;
}

/**
 * Lo que V1 aún no modela de un viaje migrado (reservas, pagos, aportes, subgrupos, checklist, agenda,
 * bitácora y portada), guardado por viaje (decisión B1, opción A). `payload` es el JSON de
 * `PendingTripPayload` de data-portability. Se borra en cascada con DeleteTrip (TripScopedDataEraser).
 */
export interface LegacyPayloadRecord {
  readonly tripId: string;
  readonly payloadVersion: 1;
  readonly payload: string;
  readonly createdAt: string;
}

/**
 * Estado local de la app (tabla `meta`, hexagonal §7), clave → valor. data-portability guarda aquí que
 * el aviso de datos de la versión anterior se cerró con «Empezar de cero» (D-30).
 */
export interface MetaRecord {
  readonly key: string;
  readonly value: string;
  readonly updatedAt: string;
}

/** Tablas de Dexie accesibles desde `data-portability` (DR-13c, m11). */
export abstract class DataPortabilityDbTables {
  abstract readonly backups: Table<BackupRecord, string>;
  abstract readonly migrations: Table<MigrationRecord, string>;
  abstract readonly legacyPayloads: Table<LegacyPayloadRecord, string>;
  abstract readonly meta: Table<MetaRecord, string>;
}
