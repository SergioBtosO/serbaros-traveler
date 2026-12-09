import { inject, Injectable } from '@angular/core';
import { ApproveBookingGate, GetBookingSummariesQuery } from '@/features/bookings/public-api';
import { GetAgendaRoutePlanQuery } from '@/features/planning/public-api';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import {
  BalanceApprovalReader,
  type BalanceRouteSummary,
} from '../../application/balance-approval-reader';

@Injectable()
export class BookingsBalanceApprovalReader extends BalanceApprovalReader {
  private readonly summaries = inject(GetBookingSummariesQuery);
  private readonly approveGate = inject(ApproveBookingGate);
  private readonly routePlan = inject(GetAgendaRoutePlanQuery, { optional: true });

  async isApproved(tripId: TripId): Promise<boolean> {
    const [summary] = await this.summaries.execute([tripId]);
    return Boolean(summary?.approved || summary?.routeApproved);
  }

  override async routeSummary(tripId: TripId): Promise<BalanceRouteSummary | null> {
    if (!this.routePlan) return null;
    const plan = await this.routePlan.execute(tripId);
    if (!plan) return null;
    const nights = plan.stops.reduce((acc, s) => acc + s.nights, 0);
    return {
      routeName: plan.routeName,
      stops: plan.stops.length,
      nights,
    };
  }

  override approve(tripId: TripId): Promise<Result<number, DomainError>> {
    return this.approveGate.execute({ tripId });
  }
}
