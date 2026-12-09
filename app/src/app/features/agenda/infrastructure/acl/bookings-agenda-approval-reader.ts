import { inject, Injectable } from '@angular/core';
import {
  ApproveBookingGate,
  GetBookingsOverviewQuery,
  GetBookingSummariesQuery,
  SetGateCheck,
} from '@/features/bookings/public-api';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { Result } from '@/shared/kernel/domain/result';
import type {
  ApprovalGateCheckKey,
  ApprovalGateSnapshot,
} from '@/shared/kernel/application/approval-gate';
import { AgendaApprovalReader } from '../../application/agenda-approval-reader';

@Injectable()
export class BookingsAgendaApprovalReader extends AgendaApprovalReader {
  private readonly summaries = inject(GetBookingSummariesQuery);
  private readonly overview = inject(GetBookingsOverviewQuery);
  private readonly setCheck = inject(SetGateCheck);
  private readonly approveGate = inject(ApproveBookingGate);

  async isApproved(tripId: TripId): Promise<boolean> {
    const [summary] = await this.summaries.execute([tripId]);
    return Boolean(summary?.approved || summary?.routeApproved);
  }

  override async gateSnapshot(tripId: TripId): Promise<ApprovalGateSnapshot | null> {
    const data = await this.overview.execute(tripId);
    const stops = data.plan?.stops ?? [];
    const estimateMinor = stops.reduce(
      (acc, s) =>
        acc +
        s.lodgingPerPerson.amountMinor +
        s.foodPerPerson.amountMinor +
        (s.legPerPerson?.amountMinor ?? 0),
      0,
    );
    return {
      routeApproved: data.state.gate.routeApproved,
      budgetApproved: data.state.gate.budgetApproved,
      membersConfirmed: data.state.gate.membersConfirmed,
      routeName: data.plan?.routeName ?? null,
      stopsCount: stops.length,
      legsCount: stops.filter((s, i) => i > 0 && s.connectedFromPrev).length,
      estimateLabel: `${formatAmount({ amountMinor: estimateMinor, currency: data.currency })} / pers`,
      confirmedCount: data.trip?.members.filter((m) => m.status === 'confirmed').length ?? 0,
      hasDates: Boolean(data.trip?.startDate && data.trip?.endDate),
    };
  }

  override async toggleGateCheck(
    tripId: TripId,
    check: ApprovalGateCheckKey,
    value: boolean,
  ): Promise<void> {
    await this.setCheck.execute({ tripId, check, value });
  }

  override approve(tripId: TripId): Promise<Result<number, DomainError>> {
    return this.approveGate.execute({ tripId });
  }
}
