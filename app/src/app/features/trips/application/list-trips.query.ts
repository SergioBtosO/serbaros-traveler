import type { Trip } from '../domain/trip';
import type { TripRepository } from './trip-repository';

/** Consulta ListTripsQuery: los viajes del dispositivo, del modificado más recientemente al más antiguo. */
export class ListTripsQuery {
  constructor(private readonly trips: TripRepository) {}

  execute(): Promise<readonly Trip[]> {
    return this.trips.list();
  }
}
