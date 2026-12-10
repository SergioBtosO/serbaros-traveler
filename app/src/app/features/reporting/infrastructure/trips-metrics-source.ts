import { Injectable, inject } from '@angular/core';
import { GetBookingSummariesQuery } from '@/features/bookings/public-api';
import { GetFinanceSummariesQuery } from '@/features/finance/public-api';
import { GetPlanSummariesQuery } from '@/features/planning/public-api';
import { ListTripSummariesQuery } from '@/features/trips/public-api';
import { TripMetricsSource } from '../application/trip-metrics-source';
import type { TripMetrics } from '../domain/dashboard-summary';

/**
 * Adaptador ACL de reporting sobre las public-api de trips, planning, bookings y finance (DR-07, m10). Sustituye a
 * NoTripsYetMetricsSource (S02). El estimado por persona llega de planning en EUR (ruta de agenda,
 * TV1-030) y el del grupo lo multiplica por las personas efectivas de trips (D-01), como
 * `computeTripMetricsEur` del legacy (l. 8646). El gasto real llega de finance
 * (`GetFinanceSummariesQuery`, arranque de S06; 0 hasta la fase 2).
 */
@Injectable()
export class TripsMetricsSource extends TripMetricsSource {
  private readonly listSummaries = inject(ListTripSummariesQuery);
  private readonly planSummaries = inject(GetPlanSummariesQuery);
  private readonly financeSummaries = inject(GetFinanceSummariesQuery);
  private readonly bookingSummaries = inject(GetBookingSummariesQuery, { optional: true });

  async list(): Promise<readonly TripMetrics[]> {
    const trips = await this.listSummaries.execute();
    const ids = trips.map((t) => t.id);
    const [plans, finances, bookings] = await Promise.all([
      this.planSummaries.execute(ids),
      this.financeSummaries.execute(ids),
      this.bookingSummaries ? this.bookingSummaries.execute(ids) : Promise.resolve(null),
    ]);
    const summaries = new Map(plans.map((s) => [s.tripId, s]));
    const spent = new Map(finances.map((f) => [f.tripId, f.actualSpentEur.amountMinor]));
    const approvedMap = bookings
      ? new Map(bookings.map((b) => [b.tripId, Boolean(b.approved || b.routeApproved)]))
      : null;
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
        countries: plan?.countries ?? [],
        stops: plan?.stops ?? 0,
        nights: plan?.nights ?? 0,
        distanceKm: plan?.distanceKm ?? 0,
        travelers: trip.activeMembers,
        travelerAvatars: trip.travelerAvatars ?? [],
        membersMin: trip.membersMin,
        membersMax: trip.membersMax,
        effectivePeople: trip.effectivePeople,
        currency: trip.baseCurrency,
        perPersonEurCents,
        groupTotalEurCents: perPersonEurCents * trip.effectivePeople,
        actualSpentEurCents: spent.get(trip.id) ?? 0,
        ...(approvedMap ? { routeApproved: approvedMap.get(trip.id) ?? false } : {}),
      };
    });
  }
}
