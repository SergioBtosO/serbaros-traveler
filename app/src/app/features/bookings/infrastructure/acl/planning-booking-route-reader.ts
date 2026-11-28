import { Injectable, inject } from '@angular/core';
import { GetAgendaRoutePlanQuery } from '@/features/planning/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { BookingRouteReader } from '../../application/booking-ports';
import type { BookingRoutePlan } from '../../domain/route-to-booking-sync';

/** Adaptador ACL de BookingRouteReader sobre `GetAgendaRoutePlanQuery` de planning (C2). */
@Injectable()
export class PlanningBookingRouteReader extends BookingRouteReader {
  private readonly plans = inject(GetAgendaRoutePlanQuery);

  async read(tripId: TripId): Promise<BookingRoutePlan | null> {
    const plan = await this.plans.execute(tripId);
    if (!plan) return null;
    return {
      routeId: plan.routeId,
      routeName: plan.routeName,
      currency: plan.currency,
      stops: plan.stops.map((s) => ({
        id: s.id,
        name: s.name,
        nights: s.nights,
        transportFromPrev: s.transportFromPrev,
        connectedFromPrev: s.connectedFromPrev,
        lodgingPerPerson: s.lodgingPerPerson,
        foodPerPerson: s.foodPerPerson,
        legPerPerson: s.legPerPerson,
      })),
    };
  }
}
