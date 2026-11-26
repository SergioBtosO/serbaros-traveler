import type { Table } from 'dexie';
import type { RootRecordMeta } from './record-meta';

export type { RootRecordMeta };

/**
 * Registro persistido de la raíz TripPlan (uno por viaje, clave `tripId`). `data` lleva rutas,
 * paradas, países pintados y ajustes de presupuesto; su forma la fija el mapper de
 * `features/planning/infrastructure/dexie` con `schemaVersion`.
 */
export interface TripPlanRecord extends RootRecordMeta {
  readonly tripId: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Tablas de Dexie accesibles desde `planning` (DR-13c, m11). */
export abstract class PlanningDbTables {
  abstract readonly tripPlans: Table<TripPlanRecord, string>;
}
