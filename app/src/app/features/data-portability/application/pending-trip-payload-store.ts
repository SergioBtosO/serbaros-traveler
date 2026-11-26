import type { PendingTripPayload } from '../domain/pending-trip-payload';

/**
 * Puerto de **lectura** del payload pendiente de cada viaje (B1, opción A). La escritura no va por
 * aquí: el adaptador de `TripDataGateway.apply` separa cada viaje con `splitPendingPayload` y guarda
 * `Trip`, `TripPlan`, este payload y el `MigrationRecord` en la misma transacción; `exportAll` los
 * vuelve a unir con `mergePendingPayload`, de modo que `verifyApplied` cuenta todo y no hay pérdida.
 *
 * Lo consumirán S05 (reservas y agenda) y S06 (finanzas), cada uno con su propio `MigrationRecord`.
 * Adaptador previsto (PR 2): `DexiePendingTripPayloadStore` sobre una tabla `legacyPayloads`
 * (clave `tripId`) que añade `shared/infrastructure/db` en la versión 3 del esquema.
 */
export abstract class PendingTripPayloadStore {
  abstract get(tripId: string): Promise<PendingTripPayload | null>;
  abstract list(): Promise<readonly PendingTripPayload[]>;
}
