import { inject, Injectable } from '@angular/core';
import { ApproveBookingGate, GetBookingSummariesQuery } from '@/features/bookings/public-api';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import { AgendaApprovalReader } from '../../application/agenda-approval-reader';

@Injectable()
export class BookingsAgendaApprovalReader extends AgendaApprovalReader {
  private readonly summaries = inject(GetBookingSummariesQuery);
  private readonly approveGate = inject(ApproveBookingGate);

  async isApproved(tripId: TripId): Promise<boolean> {
    const [summary] = await this.summaries.execute([tripId]);
    return Boolean(summary?.approved || summary?.routeApproved);
  }

  override approve(tripId: TripId): Promise<Result<number, DomainError>> {
    return this.approveGate.execute({ tripId });
  }
}
