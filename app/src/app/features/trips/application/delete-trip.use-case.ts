import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { TripScopedDataEraser } from '@/shared/kernel/application/trip-scoped-data-eraser';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { TripDependents } from './trip-dependents';
import { TRIP_ERRORS } from './trip-errors';
import type { TripRepository } from './trip-repository';

/**
 * Comando DeleteTrip. Borra el viaje y lo que cuelga de él (plan y, desde S05, reservas, agenda y
 * finanzas) y los datos legacy aún no modelados (`TripScopedDataEraser`, sin PII huérfana) en una sola
 * transacción: o se borra todo o nada. La confirmación (D-21) la pide la UI.
 * Borrado físico (ADR-019).
 */
export class DeleteTrip {
  constructor(
    private readonly trips: TripRepository,
    private readonly dependents: TripDependents,
    private readonly tx: TransactionRunner,
    private readonly eraser: TripScopedDataEraser,
  ) {}

  async execute(tripId: TripId): Promise<Result<void, DomainError>> {
    try {
      const found = await this.tx.run(async () => {
        if (!(await this.trips.get(tripId))) return false;
        await this.dependents.remove(tripId);
        await this.eraser.eraseTrip(tripId);
        await this.trips.delete(tripId);
        return true;
      });
      return found ? ok(undefined) : err(TRIP_ERRORS.notFound());
    } catch (cause) {
      return err(TRIP_ERRORS.notPersisted(cause));
    }
  }
}
