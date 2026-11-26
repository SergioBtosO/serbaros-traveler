import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';

/**
 * Puerto ACL de trips hacia lo que cuelga de un viaje en otras features (hexagonal §5, cascadas por
 * viaje). S03: el plan de planning. S05–S06 añaden reservas, agenda y finanzas en el mismo adaptador.
 * Se llama siempre dentro de la transacción del caso de uso (TransactionRunner), sin IO externo.
 */
export abstract class TripDependents {
  /**
   * Copia lo que cuelga de `from` en el viaje nuevo `to`, con IDs nuevos (C7). Devuelve la
   * correspondencia de paradas para remapear el itinerario de los integrantes.
   */
  abstract copy(from: TripId, to: TripId, at: Instant): Promise<ReadonlyMap<StopId, StopId>>;
  /** Borra todo lo que cuelga del viaje. Idempotente. */
  abstract remove(tripId: TripId): Promise<void>;
}
