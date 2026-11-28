import { Injectable, inject } from '@angular/core';
import { GetTripPresenceQuery } from '@/features/trips/public-api';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import { BookingTripReader, type BookingTripContext } from '../../application/booking-ports';

/** Adaptador ACL de BookingTripReader sobre `GetTripPresenceQuery` de trips (D-01, D-18). */
@Injectable()
export class TripsBookingTripReader extends BookingTripReader {
  private readonly presence = inject(GetTripPresenceQuery);

  async read(
    tripId: TripId,
    stops: readonly { readonly id: StopId; readonly name: string }[],
  ): Promise<BookingTripContext | null> {
    const trip = await this.presence.execute(tripId, stops);
    if (!trip) return null;
    return {
      members: trip.members.map((m) => ({
        id: m.id,
        name: m.name,
        status: m.status,
        color: m.color,
      })),
      membersMin: trip.membersMin,
      startDate: trip.startDate,
      endDate: trip.endDate,
      presence: trip.presence,
    };
  }
}
