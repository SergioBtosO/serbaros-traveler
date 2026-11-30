import type { PendingTripPayload } from '../domain/pending-trip-payload';

/**
 * Puerto del payload pendiente de cada viaje (B1, opción A). Importar y restaurar no escriben por
 * aquí: el adaptador de `TripDataGateway.apply` separa cada viaje con `splitPendingPayload` y guarda
 * `Trip`, `TripPlan`, este payload y el `MigrationRecord` en la misma transacción; `exportAll` los
 * vuelve a unir con `mergePendingPayload`, de modo que `verifyApplied` cuenta todo y no hay pérdida.
 *
 * Lo consumirán S05 (reservas y agenda) y S06 (finanzas), cada uno con su propio `MigrationRecord`.
 * Adaptador: `DexiePendingTripPayloadStore` sobre la tabla `legacyPayloads`
 * (clave `tripId`) de `TravelerDb` (v2).
 */
export abstract class PendingTripPayloadStore {
  abstract get(tripId: string): Promise<PendingTripPayload | null>;
  abstract list(): Promise<readonly PendingTripPayload[]>;
  /**
   * Guarda el payload de un viaje nuevo: solo lo usa `CopyPendingTripPayload` (`DuplicateTrip`), dentro
   * de la transacción del duplicado. Nunca reescribe el de un viaje que ya lo tiene.
   */
  abstract put(payload: PendingTripPayload): Promise<void>;
}
