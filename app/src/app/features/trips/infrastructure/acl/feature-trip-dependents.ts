import { Injectable, inject } from '@angular/core';
import { CopyTripAgenda, RemoveTripAgenda } from '@/features/agenda/public-api';
import { CopyTripBookings, RemoveTripBookings } from '@/features/bookings/public-api';
import { CopyTripPlan, RemoveTripPlan } from '@/features/planning/public-api';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { TripDependents } from '../../application/trip-dependents';

/**
 * Adaptador ACL de TripDependents sobre las public-api de planning (S03), bookings y agenda (S05),
 * siempre dentro de la transacción de DuplicateTrip o DeleteTrip. Finance se suma en S06.
 * Copia en orden de dependencia: plan → reservas (con el mapa de paradas) → agenda (con los mapas de
 * paradas y de partidas). Borra en orden inverso.
 */
@Injectable()
export class FeatureTripDependents extends TripDependents {
  private readonly removePlan = inject(RemoveTripPlan);
  private readonly copyPlan = inject(CopyTripPlan);
  private readonly copyBookings = inject(CopyTripBookings);
  private readonly removeBookings = inject(RemoveTripBookings);
  private readonly copyAgenda = inject(CopyTripAgenda);
  private readonly removeAgenda = inject(RemoveTripAgenda);

  async copy(from: TripId, to: TripId, at: Instant): Promise<ReadonlyMap<StopId, StopId>> {
    const stops = await this.copyPlan.execute(from, to, at);
    const bookingItems = await this.copyBookings.execute(from, to, stops, at);
    await this.copyAgenda.execute(from, to, { stops, bookingItems }, at);
    return stops;
  }

  async remove(tripId: TripId): Promise<void> {
    await this.removeAgenda.execute(tripId);
    await this.removeBookings.execute(tripId);
    await this.removePlan.execute(tripId);
  }
}
