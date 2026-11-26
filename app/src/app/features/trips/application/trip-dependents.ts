import type { TripId } from '@/shared/kernel/domain/ids';

/**
 * Puerto ACL de trips hacia lo que cuelga de un viaje en otras features (hexagonal §5, cascadas por
 * viaje). S03: el plan de planning. S05–S06 añaden reservas, agenda y finanzas en el mismo adaptador.
 * Se llama siempre dentro de la transacción del caso de uso (TransactionRunner), sin IO externo.
 * DuplicateTrip añadirá `copy(from, to, at)` cuando el dominio publique copyTrip/copyTripPlan.
 */
export abstract class TripDependents {
  /** Borra todo lo que cuelga del viaje. Idempotente. */
  abstract remove(tripId: TripId): Promise<void>;
}
