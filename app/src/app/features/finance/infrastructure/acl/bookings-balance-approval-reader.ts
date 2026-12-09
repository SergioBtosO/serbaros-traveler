import { inject, Injectable } from '@angular/core';
import {
  ApproveBookingGate,
  GetBookingsOverviewQuery,
  SetGateCheck,
} from '@/features/bookings/public-api';
import { GetAgendaRoutePlanQuery } from '@/features/planning/public-api';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { Result } from '@/shared/kernel/domain/result';
import type {
  ApprovalGateCheckKey,
  ApprovalGateSnapshot,
} from '@/shared/kernel/application/approval-gate';
import {
  BalanceApprovalReader,
  type BalanceRouteSummary,
} from '../../application/balance-approval-reader';

@Injectable()
export class BookingsBalanceApprovalReader extends BalanceApprovalReader {
  private readonly overview = inject(GetBookingsOverviewQuery);
  private readonly setCheck = inject(SetGateCheck);
  private readonly approveGate = inject(ApproveBookingGate);
  private readonly routePlan = inject(GetAgendaRoutePlanQuery, { optional: true });

  async isApproved(tripId: TripId): Promise<boolean> {
    const data = await this.overview.execute(tripId);
    const gate = data.state.gate;
    return Boolean(
      gate.approved || (gate.routeApproved && gate.budgetApproved && gate.membersConfirmed),
    );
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
