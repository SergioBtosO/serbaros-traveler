import { Injectable, inject } from '@angular/core';
import { GetBookingSummariesQuery } from '@/features/bookings/public-api';
import { ListTripSummariesQuery } from '@/features/trips/public-api';
import { TripAlertSource } from '../application/notification-ports';
import type { TripAlertInput } from '../domain/notification-policy';

/**
 * Adaptador ACL de notifications sobre la public-api de trips (DR-07, TV1-019, m10). Sustituye a
 * NoTripsYetAlertSource (S02). Consume `TripSummary` en lugar de leer el agregado completo.
 * Reservas pendientes: `GetBookingSummariesQuery` de bookings (S05). La bitácora aún va vacía.
 */
@Injectable()
export class TripsAlertSource extends TripAlertSource {
  private readonly listSummaries = inject(ListTripSummariesQuery);
  private readonly bookingSummaries = inject(GetBookingSummariesQuery);

  async list(): Promise<readonly TripAlertInput[]> {
    const trips = await this.listSummaries.execute();
    const pending = new Map(
      (await this.bookingSummaries.execute(trips.map((t) => t.id))).map((b) => [
        b.tripId,
        b.pendingItems,
      ]),
    );
    return trips.map((trip) => ({
      tripId: trip.id,
      title: trip.title,
      startDate: trip.startDate,
      pendingBookings: pending.get(trip.id) ?? 0,
      hasOrigins: trip.hasOrigins,
      membersWithoutOrigin: trip.membersWithoutOrigin,
      unconfirmedMembers: trip.unconfirmedMembers,
      history: [],
    }));
  }
}
