import { Injectable, inject } from '@angular/core';
import { HasMemberBookingsQuery } from '@/features/bookings/public-api';
import { HasMemberFinanceReferencesQuery } from '@/features/finance/public-api';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { MemberReferences } from '../../application/member-references';

/**
 * Adaptador ACL de MemberReferences (D-16) sobre bookings (S05) y finance (S06):
 * ¿es pagador o participante de alguna partida, o participa en algún pago o aporte?
 */
@Injectable()
export class BookingsMemberReferences extends MemberReferences {
  private readonly bookings = inject(HasMemberBookingsQuery);
  private readonly finance = inject(HasMemberFinanceReferencesQuery);

  async hasReferences(tripId: TripId, memberId: MemberId): Promise<boolean> {
    const [inBookings, inFinance] = await Promise.all([
      this.bookings.execute(tripId, memberId),
      this.finance.execute(tripId, memberId),
    ]);
    return inBookings || inFinance;
  }
}
