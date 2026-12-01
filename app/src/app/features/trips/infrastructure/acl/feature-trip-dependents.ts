import { Injectable, inject } from '@angular/core';
import { CopyTripAgenda, RemoveTripAgenda } from '@/features/agenda/public-api';
import { CopyTripBookings, RemoveTripBookings } from '@/features/bookings/public-api';
import { CopyTripFinance } from '@/features/finance/public-api';
import { CopyTripPlan, RemoveTripPlan } from '@/features/planning/public-api';
import type { MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { TripDependents } from '../../application/trip-dependents';

/**
 * Adaptador ACL de TripDependents sobre las public-api de planning (S03), bookings y agenda (S05)
 * y finance (S06), siempre dentro de la transacción de DuplicateTrip o DeleteTrip.
 * Copia en orden de dependencia: plan → reservas → agenda → finanzas. El borrado de finanzas lo hace
 * `DexieTripScopedDataEraser`.
 */
@Injectable()
export class FeatureTripDependents extends TripDependents {
  private readonly removePlan = inject(RemoveTripPlan);
  private readonly copyPlan = inject(CopyTripPlan);
  private readonly copyBookings = inject(CopyTripBookings);
  private readonly removeBookings = inject(RemoveTripBookings);
  private readonly copyAgenda = inject(CopyTripAgenda);
  private readonly removeAgenda = inject(RemoveTripAgenda);
  private readonly copyFinance = inject(CopyTripFinance);

  async copy(
    from: TripId,
    to: TripId,
    at: Instant,
    memberIds: ReadonlyMap<MemberId, MemberId>,
  ): Promise<ReadonlyMap<StopId, StopId>> {
    const stops = await this.copyPlan.execute(from, to, at);
    const bookingItems = await this.copyBookings.execute(from, to, stops, memberIds, at);
    await this.copyAgenda.execute(from, to, { stops, bookingItems }, at);
    await this.copyFinance.execute(from, to, memberIds, at);
    return stops;
  }

  async remove(tripId: TripId): Promise<void> {
    await this.removeAgenda.execute(tripId);
    await this.removeBookings.execute(tripId);
    await this.removePlan.execute(tripId);
  }
}
