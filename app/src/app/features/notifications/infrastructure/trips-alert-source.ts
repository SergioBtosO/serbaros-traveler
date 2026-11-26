import { Injectable, inject } from '@angular/core';
import { ListTripsQuery } from '@/features/trips/public-api';
import { TripAlertSource } from '../application/notification-ports';
import type { TripAlertInput } from '../domain/notification-policy';

/**
 * Adaptador ACL de notifications sobre la public-api de trips (DR-07, TV1-019). Sustituye a
 * NoTripsYetAlertSource (S02). Como `buildNotifications` del legacy:
 * - «sin origen» cuenta los integrantes sin `livesIn` solo si el viaje tiene orígenes;
 * - «sin confirmar» cuenta los pendientes.
 * Los integrantes de baja (D-16, estado que el legacy no tenía) no cuentan en ninguno.
 * Reservas pendientes (bookings, S05) y bitácora (ActivityRecorder) llegan después: van a 0 y vacía.
 */
@Injectable()
export class TripsAlertSource extends TripAlertSource {
  private readonly listTrips = inject(ListTripsQuery);

  async list(): Promise<readonly TripAlertInput[]> {
    const trips = await this.listTrips.execute();
    return trips.map((trip) => {
      const active = trip.members.filter((m) => m.status !== 'inactive');
      const hasOrigins = trip.origins.length > 0;
      return {
        tripId: trip.id,
        title: trip.definition.title,
        startDate: trip.definition.dates.start,
        pendingBookings: 0,
        hasOrigins,
        membersWithoutOrigin: active.filter((m) => m.livesIn === null).length,
        unconfirmedMembers: active.filter((m) => m.status === 'pending').length,
        history: [],
      };
    });
  }
}
