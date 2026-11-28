import type { BookingItemId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';

/**
 * Cascadas por viaje de agenda (hexagonal §5), dentro de la transacción de DuplicateTrip o
 * DeleteTrip. Contratos fijados en el arranque de S05; hasta la fase 2 los implementan adaptadores
 * nulos.
 */

/** Correspondencias de ids que agenda necesita para remapear sus `ScheduleItemKey` al copiar. */
export interface TripCopyMaps {
  readonly stops: ReadonlyMap<StopId, StopId>;
  readonly bookingItems: ReadonlyMap<BookingItemId, BookingItemId>;
}

/** Copia entradas y experiencias con ids nuevos, remapeando las claves con `maps`. */
export abstract class CopyTripAgenda {
  abstract execute(from: TripId, to: TripId, maps: TripCopyMaps, at: Instant): Promise<void>;
}

/** Borra entradas y experiencias del viaje (las fotos las borra `TripScopedDataEraser`). Idempotente. */
export abstract class RemoveTripAgenda {
  abstract execute(tripId: TripId): Promise<void>;
}
