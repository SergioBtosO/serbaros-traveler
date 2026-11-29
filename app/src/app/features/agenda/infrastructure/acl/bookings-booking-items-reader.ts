import { Injectable, inject } from '@angular/core';
import { ListScheduleBookingItemsQuery } from '@/features/bookings/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { BookingItemsReader, type AgendaBookingItem } from '../../application/booking-items-reader';

/**
 * Adaptador ACL de BookingItemsReader sobre la public-api de bookings (DR-07). `legacyId` (`bki_…`)
 * traduce las valoraciones legacy `bk_<id>` a `booking:<id>` al consumir el payload de agenda.
 */
@Injectable()
export class BookingsBookingItemsReader extends BookingItemsReader {
  private readonly items = inject(ListScheduleBookingItemsQuery);

  async list(tripId: TripId): Promise<readonly AgendaBookingItem[]> {
    return (await this.items.execute(tripId)).map((item) => ({
      id: item.id,
      category: item.category,
      title: item.title,
      status: item.status,
      location: item.location,
      routeStopRef: item.routeStopRef,
      startDate: item.startDate,
      endDate: item.endDate,
      legacyId: item.legacyId ?? null,
    }));
  }
}
