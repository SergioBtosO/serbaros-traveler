import { Injectable, inject } from '@angular/core';
import { GetPendingTripPayloadQuery } from '@/features/data-portability/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  LegacyBookingPayloadReader,
  type LegacyBookingPayload,
} from '../../application/legacy-booking-payload-reader';

/** Adaptador ACL de LegacyBookingPayloadReader sobre la public-api de data-portability (B1). */
@Injectable()
export class PendingPayloadBookingReader extends LegacyBookingPayloadReader {
  private readonly pending = inject(GetPendingTripPayloadQuery);

  async read(tripId: TripId): Promise<LegacyBookingPayload | null> {
    const payload = await this.pending.execute(tripId);
    if (!payload) return null;
    const { booking } = payload;
    return {
      tripId,
      approved: booking.approved,
      routeApproved: booking.routeApproved,
      budgetApproved: booking.budgetApproved,
      membersConfirmed: booking.membersConfirmed,
      checklist: booking.checklist,
      items: booking.items,
      idMap: payload.legacy?.idMap ?? {},
    };
  }
}
