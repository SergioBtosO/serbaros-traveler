import { Injectable, inject } from '@angular/core';
import { GetPlanSummariesQuery } from '@/features/planning/public-api';
import { ListTripSummariesQuery } from '@/features/trips/public-api';
import { TripMetricsSource } from '../application/trip-metrics-source';
import type { TripMetrics } from '../domain/dashboard-summary';

/**
 * Adaptador ACL de reporting sobre las public-api de trips y planning (DR-07, m10). Sustituye a
 * NoTripsYetMetricsSource (S02). El estimado por persona llega de planning en EUR (ruta de agenda,
 * TV1-030) y el del grupo lo multiplica por las personas efectivas de trips (D-01), como
 * `computeTripMetricsEur` del legacy (l. 8646). El gasto real llegará con finance (S06).
 */
@Injectable()
export class TripsMetricsSource extends TripMetricsSource {
  private readonly listSummaries = inject(ListTripSummariesQuery);
  private readonly planSummaries = inject(GetPlanSummariesQuery);

  async list(): Promise<readonly TripMetrics[]> {
    const trips = await this.listSummaries.execute();
    const summaries = new Map(
      (await this.planSummaries.execute(trips.map((t) => t.id))).map((s) => [s.tripId, s]),
    );
    return trips.map((trip) => {
      const plan = summaries.get(trip.id);
      const perPersonEurCents = plan?.perPersonEstimateEur.amountMinor ?? 0;
      return {
        id: trip.id,
        title: trip.title,
        startDate: trip.startDate,
        endDate: trip.endDate,
        updatedAt: trip.updatedAt,
        countryIds: plan?.countryKeys ?? [],
        stops: plan?.stops ?? 0,
        nights: plan?.nights ?? 0,
        distanceKm: plan?.distanceKm ?? 0,
        travelers: trip.activeMembers,
        membersMin: trip.membersMin,
        membersMax: trip.membersMax,
        effectivePeople: trip.effectivePeople,
        currency: trip.baseCurrency,
        perPersonEurCents,
        groupTotalEurCents: perPersonEurCents * trip.effectivePeople,
      };
    });
  }
}
