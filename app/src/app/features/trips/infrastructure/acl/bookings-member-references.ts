import { Injectable, inject } from '@angular/core';
import { HasMemberBookingsQuery } from '@/features/bookings/public-api';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { MemberReferences } from '../../application/member-references';

/**
 * Adaptador ACL de MemberReferences (D-16) sobre la public-api de bookings (S05): ¿es pagador o
 * participante de alguna partida? Sustituye a `NoMemberReferences` (S04). Finance (pagos y aportes)
 * se suma en S06.
 */
@Injectable()
export class BookingsMemberReferences extends MemberReferences {
  private readonly bookings = inject(HasMemberBookingsQuery);

  hasReferences(tripId: TripId, memberId: MemberId): Promise<boolean> {
    return this.bookings.execute(tripId, memberId);
  }
}
