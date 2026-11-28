import { Injectable, inject } from '@angular/core';
import { GetAgendaRoutePlanQuery } from '@/features/planning/public-api';
import { GetTripQuery } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  AgendaRouteReader,
  AgendaTripReader,
  type AgendaRoute,
  type AgendaTrip,
} from '../../application/agenda-readers';

/** Adaptador ACL de AgendaTripReader sobre `GetTripQuery` de trips (DR-07). Sin integrantes ni PII. */
@Injectable()
export class TripsAgendaTripReader extends AgendaTripReader {
  private readonly trips = inject(GetTripQuery);

  async get(tripId: TripId): Promise<AgendaTrip | null> {
    const trip = await this.trips.execute(tripId);
    if (!trip) return null;
    return {
      tripId,
      title: trip.definition.title,
      startDate: trip.definition.dates.start,
      endDate: trip.definition.dates.end,
    };
  }
}

/** Adaptador ACL de AgendaRouteReader sobre `GetAgendaRoutePlanQuery` de planning (C2, RN-47). */
@Injectable()
export class PlanningAgendaRouteReader extends AgendaRouteReader {
  private readonly plans = inject(GetAgendaRoutePlanQuery);

  async get(tripId: TripId): Promise<AgendaRoute | null> {
    const plan = await this.plans.execute(tripId);
    if (!plan) return null;
    return {
      routeId: plan.routeId,
      routeName: plan.routeName,
      stops: plan.stops.map((stop) => ({
        id: stop.id,
        name: stop.name,
        nights: stop.nights,
        connectedFromPrev: stop.connectedFromPrev,
        transportFromPrev: stop.transportFromPrev,
      })),
    };
  }
}
