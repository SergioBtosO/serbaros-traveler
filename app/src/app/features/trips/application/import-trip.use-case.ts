import { validateTrip, type Trip } from '../domain/trip';
import type { TripRepository } from './trip-repository';

/** Error de ImportTrip cuando el viaje no cumple las invariantes. */
export class InvalidTripError extends Error {
  override readonly name = 'InvalidTripError';
  constructor(readonly code: string) {
    super(code);
  }
}

/**
 * Comando interno ImportTrip (migración e importación, TV1-022/024): valida el viaje rehidratado con
 * `validateTrip` y lo guarda. Se llama dentro de la transacción del importador (TransactionRunner):
 * lanza si no es válido o si ya existe (control optimista), para deshacerla. Para reemplazar un viaje,
 * el importador llama antes a DeleteTrip en la misma transacción.
 */
export class ImportTrip {
  constructor(private readonly trips: TripRepository) {}

  async execute(trip: Trip): Promise<void> {
    const valid = validateTrip(trip);
    if (!valid.ok) throw new InvalidTripError(valid.error.code);
    await this.trips.save(valid.value);
  }
}
