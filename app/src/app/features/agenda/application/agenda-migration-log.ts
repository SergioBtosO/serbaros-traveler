import type { TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';

/** Origen del `MigrationRecord` de la agenda (hexagonal §5.1, B1). */
export const AGENDA_MIGRATION_SOURCE = 'localStorage#agenda-v1';

/**
 * Consumo del payload legacy de la agenda de un viaje (`MigrationRecord` de la tabla `migrations`).
 * Uno por viaje: lo hace idempotente. `idMap` es `id nuevo → id legacy` de las entradas creadas.
 */
export interface AgendaMigration {
  readonly id: string;
  readonly tripId: TripId;
  readonly appliedAt: Instant;
  readonly checksum: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly idMap: Readonly<Record<string, string>>;
}

/** Puerto de salida: los `MigrationRecord` de la agenda. Adaptador: `DexieAgendaMigrationLog`. */
export abstract class AgendaMigrationLog {
  abstract find(tripId: TripId): Promise<AgendaMigration | null>;
  abstract record(migration: AgendaMigration): Promise<void>;
  /** Con el viaje (RemoveTripAgenda). Idempotente. */
  abstract removeForTrip(tripId: TripId): Promise<void>;
}
