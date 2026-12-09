import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';

/** Comprueba si el viaje tiene la ruta aprobada en Reservas y permite aprobarla desde Agenda. */
export abstract class AgendaApprovalReader {
  abstract isApproved(tripId: TripId): Promise<boolean>;

  approve?(tripId: TripId): Promise<Result<number, DomainError>>;
}
