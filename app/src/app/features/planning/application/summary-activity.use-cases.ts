import type { TripId } from '@/shared/kernel/domain/ids';
import type { PlanTripReader, TripActivityLine } from './plan-trip-reader';

/** Consulta de la bitácora del viaje para el Resumen (RN-10, P08), por el ACL de trips. */
export class GetSummaryActivityQuery {
  constructor(private readonly trips: PlanTripReader) {}

  execute(tripId: TripId): Promise<readonly TripActivityLine[]> {
    return this.trips.activity(tripId);
  }
}

/** «Borrar historial» desde el Resumen (D-21: la pantalla lo confirma antes). */
export class ClearSummaryActivity {
  constructor(private readonly trips: PlanTripReader) {}

  execute(tripId: TripId): Promise<void> {
    return this.trips.clearActivity(tripId);
  }
}
