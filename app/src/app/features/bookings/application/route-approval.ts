import {
  RouteApprovalCommands,
  RouteApprovalReader,
  type ApprovalGateCheckKey,
  type ApprovalGateSnapshot,
} from '@/shared/kernel/application/approval-gate';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { Result } from '@/shared/kernel/domain/result';
import type { ApproveBookingGate, SetGateCheck } from './booking.use-cases';
import type { GetBookingsOverviewQuery } from './bookings.queries';

/**
 * **D-70**: lectura de la puerta de Reservas para Agenda y Balance. Una sola regla en los tres
 * contextos: aprobada si la puerta se aprobó o si sus tres comprobaciones están hechas.
 */
export class BookingsRouteApprovalReader extends RouteApprovalReader {
  constructor(private readonly overview: GetBookingsOverviewQuery) {
    super();
  }

  async isApproved(tripId: TripId): Promise<boolean> {
    const { gate } = (await this.overview.execute(tripId)).state;
    return Boolean(
      gate.approved || (gate.routeApproved && gate.budgetApproved && gate.membersConfirmed),
    );
  }

  async gateSnapshot(tripId: TripId): Promise<ApprovalGateSnapshot | null> {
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
}

/** **D-70**: las mismas acciones que la puerta de Reservas, con sus mismos casos de uso. */
export class BookingsRouteApprovalCommands extends RouteApprovalCommands {
  constructor(
    private readonly setCheck: SetGateCheck,
    private readonly approveGate: ApproveBookingGate,
  ) {
    super();
  }

  async toggleGateCheck(
    tripId: TripId,
    check: ApprovalGateCheckKey,
    value: boolean,
  ): Promise<void> {
    await this.setCheck.execute({ tripId, check, value });
  }

  approve(tripId: TripId): Promise<Result<number, DomainError>> {
    return this.approveGate.execute({ tripId });
  }
}
