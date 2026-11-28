import type { PendingTripPayload } from '../domain/pending-trip-payload';
import type { PendingTripPayloadStore } from './pending-trip-payload-store';

/**
 * Consulta GetPendingTripPayloadQuery (B1, ADR-005): el payload legacy pendiente de un viaje, para que
 * bookings y agenda (S05) y finance (S06) lo consuman con su propio `MigrationRecord`. Solo lectura:
 * el payload no se borra ni se reescribe al consumirlo (lo sigue usando el export, `mergePendingPayload`).
 */
export class GetPendingTripPayloadQuery {
  constructor(private readonly store: PendingTripPayloadStore) {}

  execute(tripId: string): Promise<PendingTripPayload | null> {
    return this.store.get(tripId);
  }
}
