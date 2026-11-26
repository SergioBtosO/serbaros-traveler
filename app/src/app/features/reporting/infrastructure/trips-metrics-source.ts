import { Injectable, inject } from '@angular/core';
import { GetPlanSummariesQuery } from '@/features/planning/public-api';
import { effectiveHeadcount, ListTripsQuery } from '@/features/trips/public-api';
import { TripMetricsSource } from '../application/trip-metrics-source';
import type { TripMetrics } from '../domain/dashboard-summary';

/**
 * Adaptador ACL de reporting sobre las public-api de trips y planning (DR-07). Sustituye a
 * NoTripsYetMetricsSource (S02). Los importes estimados siguen a 0 hasta el BudgetEstimator de
 * planning (S04) y el Balance de finance (S06).
 */
@Injectable()
export class TripsMetricsSource extends TripMetricsSource {
  private readonly listTrips = inject(ListTripsQuery);
  private readonly planSummaries = inject(GetPlanSummariesQuery);

  async list(): Promise<readonly TripMetrics[]> {
    const trips = await this.listTrips.execute();
    const summaries = new Map(
      (await this.planSummaries.execute(trips.map((t) => t.id))).map((s) => [s.tripId, s]),
    );
    return trips.map((trip) => {
      const plan = summaries.get(trip.id);
      const { definition } = trip;
      const registered = trip.members.filter((m) => m.status !== 'inactive');
      return {
        id: trip.id,
        title: definition.title,
        startDate: definition.dates.start,
        endDate: definition.dates.end,
        updatedAt: trip.meta.updatedAt,
        countryIds: plan?.countryKeys ?? [],
        stops: plan?.stops ?? 0,
        nights: plan?.nights ?? 0,
        distanceKm: plan?.distanceKm ?? 0,
        travelers: registered.length,
        membersMin: definition.membersMin,
        membersMax: definition.membersMax,
        effectivePeople: effectiveHeadcount(trip.members, definition.membersMin),
        currency: definition.baseCurrency,
        perPersonEurCents: 0,
        groupTotalEurCents: 0,
      };
    });
  }
}
