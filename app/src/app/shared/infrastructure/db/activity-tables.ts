import type { Table } from 'dexie';

/**
 * Entrada de la bitácora (tabla `activity`, v4, RN-10). Índices: `tripId` y `[tripId+at]` para leer
 * un viaje en orden y recortarlo a 50. `text` cita a los integrantes por id (ADR-007).
 */
export interface ActivityRecord {
  readonly id: string;
  readonly tripId: string;
  readonly at: string;
  readonly category: string;
  readonly text: string;
}

/** Tablas de Dexie de la bitácora (DR-13c, m11). Solo las usa `DexieActivityLog`. */
export abstract class ActivityDbTables {
  abstract readonly activity: Table<ActivityRecord, string>;
}
