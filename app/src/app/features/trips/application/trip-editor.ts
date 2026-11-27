import type { Clock } from '@/shared/kernel/application/clock';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { touch } from '@/shared/kernel/domain/entity-metadata';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { Trip } from '../domain/trip';
import { writeError } from './save-guard';
import { TRIP_ERRORS } from './trip-errors';
import type { TripRepository } from './trip-repository';

/**
 * Servicio de aplicación de los comandos sobre un viaje ya creado (S04): lo lee, aplica el comando
 * del dominio, registra la escritura (`touch`) y guarda con control optimista (O2). Si el comando
 * falla, no se guarda nada. Mismo patrón que `PlanEditor` en planning.
 */
export class TripEditor {
  constructor(
    private readonly trips: TripRepository,
    private readonly clock: Clock,
  ) {}

  async edit(
    tripId: TripId,
    change: (trip: Trip) => Result<Trip, DomainError> | Promise<Result<Trip, DomainError>>,
  ): Promise<Result<Trip, DomainError>> {
    let current: Trip | null;
    try {
      current = await this.trips.get(tripId);
    } catch (cause) {
      return err(TRIP_ERRORS.unavailable(cause));
    }
    if (!current) return err(TRIP_ERRORS.notFound());
    const changed = await change(current);
    if (!changed.ok) return changed;
    if (changed.value === current) return ok(current);
    const trip: Trip = { ...changed.value, meta: touch(current.meta, this.clock.now()) };
    try {
      await this.trips.save(trip);
    } catch (cause) {
      return err(writeError(cause));
    }
    return ok(trip);
  }
}
