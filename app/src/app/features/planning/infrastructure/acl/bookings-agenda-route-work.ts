import { Injectable, inject } from '@angular/core';
import { GetAgendaSummariesQuery } from '@/features/agenda/public-api';
import { GetBookingSummariesQuery } from '@/features/bookings/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { AgendaRouteWork } from '../../application/agenda-route-work';

/**
 * Adaptador ACL de AgendaRouteWork sobre las public-api de bookings y agenda (D-43): hay trabajo si la
 * puerta está aprobada o hay partidas o entradas de agenda.
 */
@Injectable()
export class BookingsAgendaRouteWork extends AgendaRouteWork {
  private readonly bookings = inject(GetBookingSummariesQuery);
  private readonly agenda = inject(GetAgendaSummariesQuery);

  async hasWork(tripId: TripId): Promise<boolean> {
    const [[booking], [agenda]] = await Promise.all([
      this.bookings.execute([tripId]),
      this.agenda.execute([tripId]),
    ]);
    return Boolean(booking?.approved || (booking?.items ?? 0) > 0 || (agenda?.entries ?? 0) > 0);
  }

  override async isApproved(tripId: TripId): Promise<boolean> {
    const [booking] = await this.bookings.execute([tripId]);
    return Boolean(booking?.approved || booking?.routeApproved);
  }
}
