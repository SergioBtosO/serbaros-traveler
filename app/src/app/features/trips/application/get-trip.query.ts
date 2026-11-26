import type { TripId } from '@/shared/kernel/domain/ids';
import type { Trip } from '../domain/trip';
import type { TripRepository } from './trip-repository';

/** Consulta GetTripQuery: un viaje por id, o `null` si no existe. */
export class GetTripQuery {
  constructor(private readonly trips: TripRepository) {}

  execute(tripId: TripId): Promise<Trip | null> {
    return this.trips.get(tripId);
  }
}
