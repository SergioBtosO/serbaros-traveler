import { ActivityLog, NoActivityLog } from '@/shared/kernel/application/activity-log';
import type { Clock } from '@/shared/kernel/application/clock';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { touch } from '@/shared/kernel/domain/entity-metadata';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { updateTripDefinition, type GoalConversion, type Trip } from '../domain/trip';
import type { TripDefinitionInput } from '../domain/trip-definition';
import { TRIP_ACTIVITY } from './activity-notes';
import { writeError } from './save-guard';
import { recordSafely } from './trip-editor';
import { TRIP_ERRORS } from './trip-errors';
import type { TripRepository } from './trip-repository';

export interface UpdateTripDefinitionInput {
  readonly tripId: TripId;
  /** Versión que el formulario cargó: si otra pestaña guardó después, no se pisa (O2). */
  readonly expectedVersion: number;
  readonly definition: TripDefinitionInput;
}

export interface UpdatedTripDefinition {
  readonly trip: Trip;
  /** D-25: la moneda base cambió; la UI avisa de que presupuesto e importes se recalculan. */
  readonly baseCurrencyChanged: boolean;
  /** D-33: la meta que estaba en la moneda base anterior, convertida; la UI avisa del nuevo importe. */
  readonly goalConversion: GoalConversion | null;
}

/** Comando UpdateTripDefinition (M02 «Editar tu viaje»). */
export class UpdateTripDefinition {
  constructor(
    private readonly trips: TripRepository,
    private readonly clock: Clock,
    private readonly activity: ActivityLog = new NoActivityLog(),
  ) {}

  async execute(
    input: UpdateTripDefinitionInput,
  ): Promise<Result<UpdatedTripDefinition, DomainError>> {
    let current: Trip | null;
    try {
      current = await this.trips.get(input.tripId);
    } catch (cause) {
      return err(TRIP_ERRORS.unavailable(cause));
    }
    if (!current) return err(TRIP_ERRORS.notFound());
    if (current.meta.version !== input.expectedVersion) return err(TRIP_ERRORS.conflict());

    const updated = updateTripDefinition(current, input.definition);
    if (!updated.ok) return updated;
    const trip: Trip = { ...updated.value.trip, meta: touch(current.meta, this.clock.now()) };
    try {
      await this.trips.save(trip);
    } catch (cause) {
      return err(writeError(cause));
    }
    await recordSafely(this.activity, trip.id, TRIP_ACTIVITY.definitionUpdated(trip));
    return ok({
      trip,
      baseCurrencyChanged: updated.value.baseCurrencyChanged,
      goalConversion: updated.value.goalConversion,
    });
  }
}
