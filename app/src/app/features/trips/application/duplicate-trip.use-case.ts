import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { copyTrip, type Trip } from '../domain/trip';
import { writeError } from './save-guard';
import type { TripDependents } from './trip-dependents';
import { TRIP_ERRORS } from './trip-errors';
import type { TripRepository } from './trip-repository';

/** Sufijo del título de la copia, como el legacy (`data-trip-dup`). */
export const COPY_SUFFIX = ' (Copia)';

/** Error interno para deshacer la transacción si el dominio rechaza la copia. */
class CopyRejected extends Error {
  constructor(readonly error: DomainError) {
    super(error.code);
  }
}

/**
 * Comando DuplicateTrip: copia completa del viaje y de su plan (paridad con el legacy, que copia todo
 * con JSON). A diferencia del legacy, todos los IDs son nuevos (ADR-019, C7): integrantes, orígenes,
 * grupos, rutas y paradas. Viaje y plan se escriben en una sola transacción.
 */
export class DuplicateTrip {
  constructor(
    private readonly trips: TripRepository,
    private readonly dependents: TripDependents,
    private readonly tx: TransactionRunner,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(tripId: TripId): Promise<Result<Trip, DomainError>> {
    const at = this.clock.now();
    const newId = this.ids.next() as TripId;
    try {
      const copy = await this.tx.run(async () => {
        const original = await this.trips.get(tripId);
        if (!original) return null;
        const stopIdMap = await this.dependents.copy(tripId, newId, at);
        const copied = copyTrip(original, {
          id: newId,
          title: `${original.definition.title || 'Viaje'}${COPY_SUFFIX}`,
          meta: newMetadata(at),
          newId: () => this.ids.next(),
          stopIdMap,
        });
        if (!copied.ok) throw new CopyRejected(copied.error);
        await this.trips.save(copied.value);
        return copied.value;
      });
      return copy ? ok(copy) : err(TRIP_ERRORS.notFound());
    } catch (cause) {
      if (cause instanceof CopyRejected) return err(cause.error);
      return err(writeError(cause));
    }
  }
}
