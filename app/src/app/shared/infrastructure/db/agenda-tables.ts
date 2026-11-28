import type { Table } from 'dexie';
import type { MigrationRecord } from './data-portability-tables';
import type { RootRecordMeta } from './record-meta';

export type { MigrationRecord, RootRecordMeta };

/** Entrada propia de la agenda (`AgendaEntry`, RN-48). Índices: `tripId` y `[tripId+date]` (vista por día). */
export interface AgendaEntryRecord extends RootRecordMeta {
  readonly id: string;
  readonly tripId: string;
  /** `LocalDate` `YYYY-MM-DD`. */
  readonly date: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Experiencia de un elemento del calendario (`Experience`: hecho, nota, reseña y foto). Clave
 * compuesta `[tripId+itemKey]`, donde `itemKey` es la `ScheduleItemKey` serializada
 * (`features/agenda/domain/schedule-item-key.ts`). La foto va en `data` como `FileRef` (ADR-017).
 */
export interface ExperienceRecord extends RootRecordMeta {
  readonly tripId: string;
  readonly itemKey: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Tablas de Dexie accesibles desde `agenda` (DR-13c, m11). `migrations` es compartida: agenda solo
 * escribe y lee sus propios `MigrationRecord` (`sourceKey: 'localStorage#agenda-v1'`, B1), uno por viaje.
 */
export abstract class AgendaDbTables {
  abstract readonly agendaEntries: Table<AgendaEntryRecord, string>;
  abstract readonly experiences: Table<ExperienceRecord, [string, string]>;
  abstract readonly migrations: Table<MigrationRecord, string>;
}
