import { Injectable, inject } from '@angular/core';
import { ListTripSummariesQuery } from '@/features/trips/public-api';
import { TripAlertSource } from '../application/notification-ports';
import type { TripAlertInput } from '../domain/notification-policy';

/**
 * Adaptador ACL de notifications sobre la public-api de trips (DR-07, TV1-019, m10). Sustituye a
 * NoTripsYetAlertSource (S02). Consume `TripSummary` en lugar de leer el agregado completo.
 * Reservas pendientes (bookings, S05) y bitácora (ActivityRecorder) llegan después: van a 0 y vacía.
 */
@Injectable()
export class TripsAlertSource extends TripAlertSource {
  private readonly listSummaries = inject(ListTripSummariesQuery);

  async list(): Promise<readonly TripAlertInput[]> {
    const trips = await this.listSummaries.execute();
    return trips.map((trip) => ({
      tripId: trip.id,
      title: trip.title,
      startDate: trip.startDate,
      pendingBookings: 0,
      hasOrigins: trip.hasOrigins,
      membersWithoutOrigin: trip.membersWithoutOrigin,
      unconfirmedMembers: trip.unconfirmedMembers,
      history: [],
    }));
  }
}
