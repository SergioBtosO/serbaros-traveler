/**
 * Puerto de salida: borra los datos de un viaje que no tienen dueño en trips ni en planning (hexagonal
 * §5, «DataEraser sobre el índice tripId»). Hoy es el `legacyPayloads` de data-portability: lo que V1
 * aún no modela de un viaje migrado (reservas, pagos, agenda, bitácora, portada), que puede llevar PII.
 * DeleteTrip lo llama dentro de su transacción, así trips no depende de data-portability.
 * Adaptador V1: DexieTripScopedDataEraser.
 */
export abstract class TripScopedDataEraser {
  /** Idempotente: un viaje sin datos de este tipo no hace nada. */
  abstract eraseTrip(tripId: string): Promise<void>;
}
