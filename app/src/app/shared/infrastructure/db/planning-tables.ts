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

/**
 * Entrada en caché persistente (TTL 30 días) de resultados de Nominatim (ADR-015, TV1-038b).
 * No contiene PII ni entra en los respaldos de viaje.
 */
export interface GeocodeCacheRecord {
  readonly queryKey: string;
  readonly results: readonly {
    readonly name: string;
    readonly countryNameEs: string;
    readonly countryNameEn: string;
    readonly point: { readonly lat: number; readonly lon: number };
  }[];
  readonly expiresAt: number;
}

/** Tablas de Dexie accesibles desde `planning` (DR-13c, m11). */
export abstract class PlanningDbTables {
  abstract readonly tripPlans: Table<TripPlanRecord, string>;
  abstract readonly geocodeCache: Table<GeocodeCacheRecord, string>;
}
