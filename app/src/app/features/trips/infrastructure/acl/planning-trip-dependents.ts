import { Injectable, inject } from '@angular/core';
import { CopyTripPlan, RemoveTripPlan } from '@/features/planning/public-api';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { TripDependents } from '../../application/trip-dependents';

/**
 * Adaptador ACL de TripDependents sobre la public-api de planning (S03: el plan del viaje).
 * S05–S06 añadirán aquí reservas, agenda y finanzas, siempre dentro de la misma transacción.
 */
@Injectable()
export class PlanningTripDependents extends TripDependents {
  private readonly removePlan = inject(RemoveTripPlan);
  private readonly copyPlan = inject(CopyTripPlan);

  copy(from: TripId, to: TripId, at: Instant): Promise<ReadonlyMap<StopId, StopId>> {
    return this.copyPlan.execute(from, to, at);
  }

  remove(tripId: TripId): Promise<void> {
    return this.removePlan.execute(tripId);
  }
}
