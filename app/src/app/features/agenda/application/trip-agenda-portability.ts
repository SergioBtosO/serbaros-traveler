import type { TripId } from '@/shared/kernel/domain/ids';

/**
 * Respaldo y restauración de la agenda de un viaje (ADR-005, adenda S05). Lo usa data-portability
 * (`TripDataGateway`) para exportar lo que ya vive en las tablas de V1 y no volver a consumir el
 * payload legacy al importar: el `MigrationRecord` restaurado (`legacyImport`) es la marca de «consumido».
 *
 * El formato es el registro de cada raíz sin `tripId` ni `version`; `data` lo define y valida agenda
 * (mappers de registro, `schema`). La foto (`FileRef`) va aparte para que el export la pueda quitar o
 * resolver sin conocer `data`: los blobs nunca van aquí (D-27, D-46).
 */
export const PORTABLE_AGENDA_SCHEMA = 1;

export interface PortableAgendaEntryRecord {
  readonly id: string;
  readonly date: string;
  readonly legacyId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface PortableFileRef {
  readonly fileId: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export interface PortableExperienceRecord {
  /** `ScheduleItemKey` serializada (`booking:<id>`, `entry:<id>`, `leg:…`, `night:…`). */
  readonly itemKey: string;
  readonly photo: PortableFileRef | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** `MigrationRecord` de la agenda, con el checksum **sin** el prefijo `<tripId>:`. */
export interface PortableAgendaMigration {
  readonly id: string;
  readonly appliedAt: string;
  readonly checksum: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly idMap: Readonly<Record<string, string>>;
}

export interface PortableTripAgenda {
  readonly schema: number;
  readonly entries: readonly PortableAgendaEntryRecord[];
  readonly experiences: readonly PortableExperienceRecord[];
  readonly legacyImport: PortableAgendaMigration | null;
}

/** Entradas, experiencias y registro de consumo del viaje; `null` si no hay nada. */
export abstract class ExportTripAgenda {
  abstract execute(tripId: TripId): Promise<PortableTripAgenda | null>;
}

export class InvalidPortableAgendaError extends Error {
  override readonly name = 'InvalidPortableAgendaError';
}

export abstract class RestoreTripAgenda {
  /** Sin escribir: deja solo los registros legibles (normalizados) y cuenta los descartados. */
  abstract conform(
    tripId: TripId,
    data: PortableTripAgenda,
  ): { readonly data: PortableTripAgenda | null; readonly skipped: number };
  /**
   * Escribe entradas, experiencias y el registro con `version: 1` en un viaje sin agenda (dentro de la
   * transacción del llamador). Las fotos deben estar ya en `FileStorage`. Lanza
   * `InvalidPortableAgendaError` si algún registro no es válido.
   */
  abstract execute(tripId: TripId, data: PortableTripAgenda): Promise<void>;
}
