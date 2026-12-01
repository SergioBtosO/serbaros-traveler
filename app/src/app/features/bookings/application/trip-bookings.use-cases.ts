import type { BookingItemId, MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';

/**
 * Cascadas por viaje (hexagonal §5): trips las llama a través de `TripDependents`, dentro de la
 * transacción de DuplicateTrip o DeleteTrip, sin IO externo. Contratos fijados en el arranque de S05;
 * los implementan `WorkspaceCopyTripBookings` y `RepositoryRemoveTripBookings` (`bookings.queries.ts`).
 */

/**
 * Copia la puerta y las partidas de `from` en `to` con ids nuevos (C7). `stops` remapea
 * `routeStopRef` y `sourceKey`; `memberIds` remapea `payer.memberId` y `participants.ids`. Devuelve
 * la correspondencia de partidas, que Agenda necesita para sus claves `booking:<id>`.
 */
export abstract class CopyTripBookings {
  abstract execute(
    from: TripId,
    to: TripId,
    stops: ReadonlyMap<StopId, StopId>,
    memberIds: ReadonlyMap<MemberId, MemberId>,
    at: Instant,
  ): Promise<ReadonlyMap<BookingItemId, BookingItemId>>;
}

/** Borra la puerta y las partidas del viaje. Idempotente. */
export abstract class RemoveTripBookings {
  abstract execute(tripId: TripId): Promise<void>;
}
