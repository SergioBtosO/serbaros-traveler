import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';

export interface BalanceRouteSummary {
  readonly routeName: string;
  readonly stops: number;
  readonly nights: number;
}

/** Comprueba si el viaje tiene la ruta aprobada en Reservas y permite aprobarla desde Balance. */
export abstract class BalanceApprovalReader {
  abstract isApproved(tripId: TripId): Promise<boolean>;

  routeSummary?(tripId: TripId): Promise<BalanceRouteSummary | null>;
  approve?(tripId: TripId): Promise<Result<number, DomainError>>;
}
