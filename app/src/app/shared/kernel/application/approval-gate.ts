import type { DomainError } from '../domain/domain-error';
import type { TripId } from '../domain/ids';
import type { Result } from '../domain/result';

export type ApprovalGateCheckKey = 'routeApproved' | 'budgetApproved' | 'membersConfirmed';

export interface ApprovalGateSnapshot {
  readonly routeApproved: boolean;
  readonly budgetApproved: boolean;
  readonly membersConfirmed: boolean;
  readonly routeName: string | null;
  readonly stopsCount: number;
  readonly legsCount: number;
  readonly estimateLabel: string;
  readonly confirmedCount: number;
  readonly hasDates: boolean;
}

/**
 * Lectura de la puerta de aprobación de Reservas (RN-24, RN-25, D-43, **D-70**) para Agenda y
 * Balance. Una sola regla para los tres contextos: la ruta está aprobada si la puerta se aprobó o si
 * sus tres comprobaciones (ruta, presupuesto e integrantes) están hechas. Si no, la pantalla está en
 * «Borrador provisional». La implementa `bookings`.
 */
export abstract class RouteApprovalReader {
  abstract isApproved(tripId: TripId): Promise<boolean>;
  abstract gateSnapshot(tripId: TripId): Promise<ApprovalGateSnapshot | null>;
}

/**
 * Acciones sobre la puerta de aprobación desde Agenda y Balance (**D-70**): marcan las mismas
 * comprobaciones y aprueban con el mismo caso de uso que Reservas (`ApproveBookingGate`), sin
 * atajos. La implementa `bookings`.
 */
export abstract class RouteApprovalCommands {
  abstract toggleGateCheck(
    tripId: TripId,
    check: ApprovalGateCheckKey,
    value: boolean,
  ): Promise<void>;
  abstract approve(tripId: TripId): Promise<Result<number, DomainError>>;
}
