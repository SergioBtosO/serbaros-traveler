import { Injectable } from '@angular/core';
import type { BookingItemId, TripId } from '@/shared/kernel/domain/ids';
import {
  GetBookingSummariesQuery,
  type BookingSummary,
} from '../../application/booking-summaries.query';
import { InvalidateRouteApproval } from '../../application/invalidate-route-approval.use-case';
import { HasMemberBookingsQuery } from '../../application/member-booking-references.query';
import {
  ListScheduleBookingItemsQuery,
  type ScheduleBookingItem,
} from '../../application/schedule-booking-items.query';
import { CopyTripBookings, RemoveTripBookings } from '../../application/trip-bookings.use-cases';

/*
 * Adaptadores nulos del arranque de S05: responden como un viaje sin puerta ni partidas, para que los
 * consumidores (trips, planning, notifications y agenda) ya estén conectados. La fase 2 de bookings los
 * sustituye en `bookings.providers.ts` por las implementaciones reales y borra este archivo.
 */

@Injectable()
export class NullGetBookingSummariesQuery extends GetBookingSummariesQuery {
  async execute(tripIds: readonly TripId[]): Promise<readonly BookingSummary[]> {
    return tripIds.map((tripId) => ({
      tripId,
      approved: false,
      routeApproved: false,
      items: 0,
      pendingItems: 0,
    }));
  }
}

@Injectable()
export class NullListScheduleBookingItemsQuery extends ListScheduleBookingItemsQuery {
  async execute(): Promise<readonly ScheduleBookingItem[]> {
    return [];
  }
}

@Injectable()
export class NullHasMemberBookingsQuery extends HasMemberBookingsQuery {
  async execute(): Promise<boolean> {
    return false;
  }
}

@Injectable()
export class NullCopyTripBookings extends CopyTripBookings {
  async execute(): Promise<ReadonlyMap<BookingItemId, BookingItemId>> {
    return new Map();
  }
}

@Injectable()
export class NullRemoveTripBookings extends RemoveTripBookings {
  async execute(): Promise<void> {
    // Sin puertas ni partidas guardadas todavía.
  }
}

@Injectable()
export class NullInvalidateRouteApproval extends InvalidateRouteApproval {
  async execute(): Promise<void> {
    // Sin BookingGate guardado todavía (D-43 llega en la fase 2).
  }
}
