import type { MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';

/**
 * Puerto ACL de trips hacia lo que cuelga de un viaje en otras features (hexagonal §5, cascadas por
 * viaje). Adaptador: `FeatureTripDependents` (plan, reservas y agenda desde S05; finanzas en S06).
 * Se llama siempre dentro de la transacción del caso de uso (TransactionRunner), sin IO externo.
 */
export abstract class TripDependents {
  /**
   * Copia lo que cuelga de `from` en el viaje nuevo `to`, con IDs nuevos (C7) y remapeo de
   * integrantes (`memberIds`). Devuelve la correspondencia de paradas para el itinerario.
   */
  abstract copy(
    from: TripId,
    to: TripId,
    at: Instant,
    memberIds: ReadonlyMap<MemberId, MemberId>,
  ): Promise<ReadonlyMap<StopId, StopId>>;
  /** Borra todo lo que cuelga del viaje. Idempotente. */
  abstract remove(tripId: TripId): Promise<void>;
}
